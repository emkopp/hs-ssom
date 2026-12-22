# One Lambda function with its own role and log group. The role may write the function's
# own logs and traces, plus exactly the statements passed in (VI.1).

# Declared here, rather than left for Lambda to create, so that logs expire and teardown
# removes them. Logs use the default encryption: a customer-managed key has a monthly
# charge.
#trivy:ignore:AVD-AWS-0017
resource "aws_cloudwatch_log_group" "this" {
  name              = "/aws/lambda/${var.name}"
  retention_in_days = 14
}

locals {
  # Without the conditions that were not given, which a policy may not hold as "null".
  statements = [
    for s in var.statements : { for name, value in s : name => value if value != null }
  ]
}

resource "aws_iam_role" "this" {
  name                 = var.name
  permissions_boundary = var.permissions_boundary_arn
  assume_role_policy = jsonencode({
    Version = "2012-10-17"
    Statement = [{
      Effect    = "Allow"
      Principal = { Service = "lambda.amazonaws.com" }
      Action    = "sts:AssumeRole"
    }]
  })
}

resource "aws_iam_role_policy" "this" {
  name = "access"
  role = aws_iam_role.this.id
  policy = jsonencode({
    Version = "2012-10-17"
    Statement = concat(
      [
        {
          Sid    = "OwnLogs"
          Effect = "Allow"
          Action = ["logs:CreateLogStream", "logs:PutLogEvents"]
          # ":*" covers the log streams inside this one log group.
          Resource = "${aws_cloudwatch_log_group.this.arn}:*"
        },
        {
          Sid    = "Tracing"
          Effect = "Allow"
          Action = ["xray:PutTraceSegments", "xray:PutTelemetryRecords"]
          # "*": X-Ray does not support limiting these actions to resources.
          Resource = "*"
        },
      ],
      local.statements,
    )
  })
}

resource "aws_lambda_function" "this" {
  function_name = var.name
  role          = aws_iam_role.this.arn

  filename = var.zip_path
  # Changes when the code changes, which is how OpenTofu knows to upload it.
  source_code_hash = filebase64sha256(var.zip_path)

  runtime = "nodejs24.x"
  handler = "index.handler"
  # AWS's Arm processor (Graviton) costs less per unit of time than x86.
  architectures = ["arm64"]
  memory_size   = var.memory_size
  timeout       = var.timeout

  reserved_concurrent_executions = var.reserved_concurrency

  environment {
    variables = var.environment
  }

  # "Active" tracing records each run in AWS X-Ray.
  tracing_config {
    mode = "Active"
  }

  # Must stay "Text": the JSON format would wrap the metric lines the code writes, and
  # CloudWatch would not read them.
  logging_config {
    log_format = "Text"
    log_group  = aws_cloudwatch_log_group.this.name
  }

  # So the first run can already write its logs.
  depends_on = [aws_iam_role_policy.this]
}
