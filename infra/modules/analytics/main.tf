# Daily copies of the people and courses data, for the owner's SQL questions
# (docs/specs/009-daily-analytics-exports, ADR 0023).
#
# DynamoDB exports each table into the bucket every day. The "Glue Data Catalog" holds
# table definitions, so that "Athena", AWS's serverless SQL service, can read those files as
# tables. Nothing here is reachable through the site.

locals {
  # Glue names may not contain "-".
  database_name = "${replace(var.name_prefix, "-", "_")}_analytics"

  # The tables that are copied. Notes and approved emails are not (FR-002).
  copied_tables = ["people", "courses"]

  bucket_url = "s3://${aws_s3_bucket.this.bucket}"
}

# ---------------------------------------------------------------------------------------
# The bucket: exports under "exports/<table>/<day>/", query results under "results/".
# Access logs and versioning are left out to avoid storage cost, as for the files bucket.
# S3-managed keys (AES256) cost nothing; a customer-managed KMS key has a monthly charge.
# ---------------------------------------------------------------------------------------

#trivy:ignore:AVD-AWS-0089
#trivy:ignore:AVD-AWS-0090
resource "aws_s3_bucket" "this" {
  bucket_prefix = "${var.name_prefix}-analytics-"
  force_destroy = var.force_destroy
}

resource "aws_s3_bucket_public_access_block" "this" {
  bucket                  = aws_s3_bucket.this.id
  block_public_acls       = true
  block_public_policy     = true
  ignore_public_acls      = true
  restrict_public_buckets = true
}

resource "aws_s3_bucket_ownership_controls" "this" {
  bucket = aws_s3_bucket.this.id

  rule {
    object_ownership = "BucketOwnerEnforced"
  }
}

#trivy:ignore:AVD-AWS-0132
resource "aws_s3_bucket_server_side_encryption_configuration" "this" {
  bucket = aws_s3_bucket.this.id

  rule {
    apply_server_side_encryption_by_default {
      sse_algorithm = "AES256"
    }
  }
}

# Only encrypted connections.
resource "aws_s3_bucket_policy" "this" {
  bucket = aws_s3_bucket.this.id
  policy = jsonencode({
    Version = "2012-10-17"
    Statement = [{
      Sid       = "HttpsOnly"
      Effect    = "Deny"
      Principal = "*"
      Action    = "s3:*"
      Resource  = [aws_s3_bucket.this.arn, "${aws_s3_bucket.this.arn}/*"]
      Condition = { Bool = { "aws:SecureTransport" = "false" } }
    }]
  })

  depends_on = [aws_s3_bucket_public_access_block.this]
}

# Copies and results are kept 30 days (FR-012). The job removes a day's partition after 30
# days; its files go a day later, so a partition never points at deleted files.
resource "aws_s3_bucket_lifecycle_configuration" "this" {
  bucket = aws_s3_bucket.this.id

  rule {
    id     = "remove-old-copies"
    status = "Enabled"

    filter {
      prefix = "exports/"
    }

    expiration {
      days = 31
    }

    abort_incomplete_multipart_upload {
      days_after_initiation = 1
    }
  }

  rule {
    id     = "remove-old-results"
    status = "Enabled"

    filter {
      prefix = "results/"
    }

    expiration {
      days = 30
    }

    abort_incomplete_multipart_upload {
      days_after_initiation = 1
    }
  }
}

# ---------------------------------------------------------------------------------------
# The catalog. Each table has one text column, "line", holding one item as DynamoDB JSON,
# such as {"Item": {"status": {"S": "approved"}}}. Queries read fields with Athena's JSON
# functions, so an item kind or field added later never breaks a table (research.md R4).
#
# A "partition" is one day's folder. The job adds a day's partition only when that day's
# export is complete, and removes it after 30 days, so queries see only whole copies.
# ---------------------------------------------------------------------------------------

resource "aws_glue_catalog_database" "this" {
  name        = local.database_name
  description = "Daily copies of the people and courses data (ADR 0023)."
}

resource "aws_glue_catalog_table" "items" {
  for_each = toset(local.copied_tables)

  name          = "${each.key}_items"
  database_name = aws_glue_catalog_database.this.name
  description   = "Every ${each.key} item, one per row, by the day it was copied."
  table_type    = "EXTERNAL_TABLE"

  parameters = {
    EXTERNAL = "TRUE"
  }

  partition_keys {
    name    = "day"
    type    = "string"
    comment = "The day of the copy, YYYY-MM-DD, in UTC."
  }

  # Plain text, one line per item. Athena reads the export's gzip files as they are.
  storage_descriptor {
    location      = "${local.bucket_url}/exports/${each.key}/"
    input_format  = "org.apache.hadoop.mapred.TextInputFormat"
    output_format = "org.apache.hadoop.hive.ql.io.HiveIgnoreKeyTextOutputFormat"

    ser_de_info {
      serialization_library = "org.apache.hadoop.hive.serde2.lazy.LazySimpleSerDe"
      # The default column separator is the control character 0x01, which JSON text never
      # holds, so each line stays one value.
      parameters = {
        "serialization.format" = "1"
      }
    }

    columns {
      name    = "line"
      type    = "string"
      comment = "One item as DynamoDB JSON."
    }
  }
}

# ---------------------------------------------------------------------------------------
# The workgroup. Its settings apply to every query, and queries cannot change them: results
# go to "results/", encrypted, and a query that reads more than 100 MB is stopped (FR-009).
# ---------------------------------------------------------------------------------------

resource "aws_athena_workgroup" "this" {
  name          = "${var.name_prefix}-analytics"
  description   = "The owner's queries over the daily copies (ADR 0023)."
  force_destroy = var.force_destroy

  configuration {
    enforce_workgroup_configuration = true
    # Per-query metrics are not needed, and could add CloudWatch cost.
    publish_cloudwatch_metrics_enabled = false
    bytes_scanned_cutoff_per_query     = 100 * 1024 * 1024

    engine_version {
      selected_engine_version = "Athena engine version 3"
    }

    result_configuration {
      output_location = "${local.bucket_url}/results/"

      encryption_configuration {
        encryption_option = "SSE_S3"
      }
    }
  }
}

# The ready-made queries (contracts/analytics.md). The owner picks them under "Saved
# queries" in the Athena console. Each file explains its own reading of the items.
resource "aws_athena_named_query" "ready_made" {
  for_each = {
    students-per-class-and-year = "Approved students placed in each class and year, from the latest copy."
    approval-waits              = "How long each decided person waited between joining the queue and the first decision."
    recent-changes              = "Changes made to people in the last 30 days, newest first, from the latest copy."
    course-contents             = "Sections, texts, and documents in each course, from the latest copy."
    people-all-items            = "Every item in the people table, one row each, with its fields in columns, from the latest copy."
    courses-all-items           = "Everything in the courses table in reading order, with each text's words, from the latest copy."
  }

  name        = each.key
  description = each.value
  workgroup   = aws_athena_workgroup.this.id
  database    = aws_glue_catalog_database.this.name
  query       = file("${path.module}/queries/${each.key}.sql")
}
