# The page checker (research.md R9) and its timer. "EventBridge Scheduler" is AWS's
# managed timer; it needs its own role to call the function.

module "probe" {
  source = "../function"

  name     = "${var.name_prefix}-probe"
  zip_path = var.probe_zip_path
  # Requests run together, each limited to 5 seconds, which leaves time to report.
  timeout     = 10
  memory_size = 128

  environment = {
    SITE_URL     = var.site_url
    AUTH_DOMAIN  = var.auth_origin
    CLIENT_ID    = var.client_id
    REDIRECT_URI = "${var.site_url}/auth/callback"
    ENVIRONMENT  = var.environment
  }
  # It reads no data: it only asks for public pages.
  permissions_boundary_arn = var.permissions_boundary_arn
}

resource "aws_iam_role" "schedule" {
  name                 = "${var.name_prefix}-probe-schedule"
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
  name = "invoke-probe"
  role = aws_iam_role.schedule.id
  policy = jsonencode({
    Version = "2012-10-17"
    Statement = [{
      Sid      = "InvokeTheProbeOnly"
      Effect   = "Allow"
      Action   = "lambda:InvokeFunction"
      Resource = module.probe.arn
    }]
  })
}

resource "aws_scheduler_schedule" "probe" {
  name                = "${var.name_prefix}-probe"
  group_name          = "default"
  schedule_expression = "rate(5 minutes)"

  flexible_time_window {
    mode = "OFF"
  }

  target {
    arn      = module.probe.arn
    role_arn = aws_iam_role.schedule.arn

    # A late retry would report a second result. The next run is 5 minutes away.
    retry_policy {
      maximum_retry_attempts = 0
    }
  }

  depends_on = [aws_iam_role_policy.schedule]
}
