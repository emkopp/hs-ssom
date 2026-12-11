# The job that makes the copies (contracts/analytics.md), its two daily schedules, and the
# alarm that emails the owner when a day's copy is missing.

data "aws_caller_identity" "current" {}
data "aws_region" "current" {}

locals {
  account_id = data.aws_caller_identity.current.account_id
  arn_region = "${data.aws_region.current.region}:${local.account_id}"

  copied_table_arns = { for name, table in var.copied_tables : name => table.arn }

  # Glue checks each action against the catalog, the database, and the table.
  catalog_arns = [
    "arn:aws:glue:${local.arn_region}:catalog",
    "arn:aws:glue:${local.arn_region}:database/${local.database_name}",
    "arn:aws:glue:${local.arn_region}:table/${local.database_name}/*",
  ]
}

# 128 MB and 30 seconds: a run makes a few dozen small AWS calls and holds no data, so the
# smallest memory is enough, and 30 seconds covers slow calls and retries (IX.4).
module "job" {
  source = "../function"

  name        = "${var.name_prefix}-analytics"
  zip_path    = var.zip_path
  timeout     = 30
  memory_size = 128

  environment = {
    BUCKET_NAME       = aws_s3_bucket.this.bucket
    PEOPLE_TABLE_ARN  = var.copied_tables.people.arn
    COURSES_TABLE_ARN = var.copied_tables.courses.arn
    DATABASE_NAME     = aws_glue_catalog_database.this.name
    ENVIRONMENT       = var.environment
  }

  # It starts exports and registers them. It can read neither table items nor the copies.
  # The function module takes one resource per statement.
  statements = concat(
    [
      for name, arn in local.copied_table_arns : {
        Sid      = "Export${title(name)}"
        Effect   = "Allow"
        Action   = ["dynamodb:ExportTableToPointInTime"]
        Resource = arn
      }
    ],
    [
      for name, arn in local.copied_table_arns : {
        Sid      = "Read${title(name)}Exports"
        Effect   = "Allow"
        Action   = ["dynamodb:DescribeExport"]
        Resource = "${arn}/export/*"
      }
    ],
    [
      {
        Sid    = "ListExports"
        Effect = "Allow"
        Action = ["dynamodb:ListExports"]
        # "*": a list call, which takes no resource. It returns export names and states.
        Resource = "*"
      },
      {
        # What DynamoDB needs from the caller to write an export into the bucket.
        Sid      = "WriteExports"
        Effect   = "Allow"
        Action   = ["s3:AbortMultipartUpload", "s3:PutObject", "s3:PutObjectAcl"]
        Resource = "${aws_s3_bucket.this.arn}/exports/*"
      },
    ],
    [
      for index, arn in local.catalog_arns : {
        Sid    = "RegisterAndRemoveCopies${index}"
        Effect = "Allow"
        Action = [
          "glue:BatchDeletePartition", "glue:CreatePartition", "glue:GetPartitions",
          "glue:GetTable", "glue:UpdatePartition",
        ]
        Resource = arn
      }
    ],
  )
  permissions_boundary_arn = var.permissions_boundary_arn
}

# "EventBridge Scheduler" is AWS's managed timer; it needs its own role to call the job.
resource "aws_iam_role" "schedule" {
  name                 = "${var.name_prefix}-analytics-schedule"
  permissions_boundary = var.permissions_boundary_arn
  assume_role_policy = jsonencode({
    Version = "2012-10-17"
    Statement = [{
      Effect    = "Allow"
      Principal = { Service = "scheduler.amazonaws.com" }
      Action    = "sts:AssumeRole"
      # So that no one else's schedule can use this role.
      Condition = { StringEquals = { "aws:SourceAccount" = local.account_id } }
    }]
  })
}

resource "aws_iam_role_policy" "schedule" {
  name = "invoke-analytics"
  role = aws_iam_role.schedule.id
  policy = jsonencode({
    Version = "2012-10-17"
    Statement = [{
      Sid      = "InvokeTheJobOnly"
      Effect   = "Allow"
      Action   = "lambda:InvokeFunction"
      Resource = module.job.arn
    }]
  })
}

# Times are UTC. "Start" may be retried: the same token gives the same export. "Finish"
# is not: a late retry would report twice, and tomorrow's run is independent.
resource "aws_scheduler_schedule" "job" {
  for_each = {
    start  = { expression = "cron(0 8 * * ? *)", retries = 2 }
    finish = { expression = "cron(0 10 * * ? *)", retries = 0 }
  }

  name                         = "${var.name_prefix}-analytics-${each.key}"
  group_name                   = "default"
  schedule_expression          = each.value.expression
  schedule_expression_timezone = "UTC"

  flexible_time_window {
    mode = "OFF"
  }

  target {
    arn      = module.job.arn
    role_arn = aws_iam_role.schedule.arn
    input    = jsonencode({ step = each.key })

    retry_policy {
      maximum_retry_attempts = each.value.retries
    }
  }

  depends_on = [aws_iam_role_policy.schedule]
}

# Each finish run reports 1 when a day's copy is missing and 0 when both tables were
# copied. The free ten alarm metrics are already in use, so this one is charged.
#
# A one-hour period, and no data counts as no problem: a one-day period would line up with
# calendar days, and the hours before the 10:00 run would look like a missing copy. So a
# job that stops running altogether sends no email; the copies' dates show it.
resource "aws_cloudwatch_metric_alarm" "copy" {
  alarm_name        = "${var.name_prefix}-analytics-copy"
  alarm_description = "A day's analytics copy is missing. The day before can still be queried."

  namespace   = "HsSsom"
  metric_name = "AnalyticsCopyFailure"
  dimensions  = { Environment = var.environment }
  statistic   = "Maximum"

  period              = 3600
  evaluation_periods  = 1
  threshold           = 1
  comparison_operator = "GreaterThanOrEqualToThreshold"
  treat_missing_data  = "notBreaching"
  alarm_actions       = [var.alert_topic_arn]
}
