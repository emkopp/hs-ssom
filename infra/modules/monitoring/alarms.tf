# Alarms that email the owner (docs/specs/001-walking-skeleton/plan.md "Observability").
#
# CloudWatch's free allowance is 10 "alarm metrics" in the whole account: an alarm that
# calculates with two metrics counts as two. Dev uses all 10 here, and the analytics alarm
# (modules/analytics) is the eleventh. Production has 6 more, without the alarms for notes and
# for sign-up records (docs/specs/014-production research R14). Those above 10 are charged.
#
# A "period" is the time one data point covers. Unless noted, no data means no problem:
# these metrics exist only when something happens.

locals {
  alarm_actions = [aws_sns_topic.alerts.arn]

  # The alarms that watch one of this project's own metrics for any failure.
  failure_alarms = {
    note-add-failures = {
      description = "Adding a note failed with a server error."
      dimensions  = { Environment = var.environment, Operation = "add" }
    }
    note-list-failures = {
      description = "Listing notes failed with a server error."
      dimensions  = { Environment = var.environment, Operation = "list" }
    }
    note-delete-failures = {
      description = "Deleting a note failed with a server error."
      dimensions  = { Environment = var.environment, Operation = "delete" }
    }
  }
}

resource "aws_cloudwatch_metric_alarm" "note_failures" {
  for_each = { for name, alarm in local.failure_alarms : name => alarm if var.note_alarms }

  alarm_name        = "${var.name_prefix}-${each.key}"
  alarm_description = each.value.description

  namespace   = "HsSsom"
  metric_name = "NoteOperationFailure"
  dimensions  = each.value.dimensions
  statistic   = "Sum"

  period              = 300
  evaluation_periods  = 1
  threshold           = 0
  comparison_operator = "GreaterThanThreshold"
  treat_missing_data  = "notBreaching"
  alarm_actions       = local.alarm_actions
}

# The gateway counts every server error, including a function that crashed or ran out of
# time and so reported nothing itself.
resource "aws_cloudwatch_metric_alarm" "api_5xx" {
  alarm_name        = "${var.name_prefix}-api-5xx"
  alarm_description = "The API answered with a server error. The logs show which action."

  namespace   = "AWS/ApiGateway"
  metric_name = "5xx"
  dimensions  = { ApiId = var.api_id }
  statistic   = "Sum"

  period              = 300
  evaluation_periods  = 1
  threshold           = 0
  comparison_operator = "GreaterThanThreshold"
  treat_missing_data  = "notBreaching"
  alarm_actions       = local.alarm_actions
}

# 2 failures in 3 runs, so that one slow response sends no email. Unlike the other alarms,
# no data counts as failure: a probe that stops running reports nothing, and this alarm is
# how the owner finds out. It can also fire once just after it is first created, until the
# probe has reported.
resource "aws_cloudwatch_metric_alarm" "landing" {
  alarm_name        = "${var.name_prefix}-landing"
  alarm_description = "The home page did not load, the API did not answer as expected, or the page checker stopped reporting."

  namespace   = "HsSsom"
  metric_name = "ProbeFailure"
  dimensions  = { Environment = var.environment, Check = "landing" }
  statistic   = "Maximum"

  period              = 300
  evaluation_periods  = 3
  datapoints_to_alarm = 2
  threshold           = 1
  comparison_operator = "GreaterThanOrEqualToThreshold"
  treat_missing_data  = "breaching"
  alarm_actions       = local.alarm_actions

  # So that on first creation the checker is already running its new code.
  depends_on = [aws_scheduler_schedule.probe]
}

# 2 failures in 3 runs, as above. Here no data means no problem: the landing page alarm
# already reports a checker that stopped.
resource "aws_cloudwatch_metric_alarm" "auth_pages" {
  alarm_name        = "${var.name_prefix}-auth-pages"
  alarm_description = "The sign-in or forgot-password page did not load. This does not check reset emails or codes."

  namespace   = "HsSsom"
  metric_name = "ProbeFailure"
  dimensions  = { Environment = var.environment, Check = "auth-pages" }
  statistic   = "Maximum"

  period              = 300
  evaluation_periods  = 3
  datapoints_to_alarm = 2
  threshold           = 1
  comparison_operator = "GreaterThanOrEqualToThreshold"
  treat_missing_data  = "notBreaching"
  alarm_actions       = local.alarm_actions
}

# Cognito records each sign-in as 1 for success or 0 for failure. So "Sum" is the number
# of successes and "SampleCount" the number of attempts.
resource "aws_cloudwatch_metric_alarm" "sign_in_failures" {
  alarm_name        = "${var.name_prefix}-sign-in-failures"
  alarm_description = "At least 5 sign-ins failed, and more than half of all attempts, in 15 minutes. Repeated wrong passwords can also cause this."

  evaluation_periods  = 1
  threshold           = 1
  comparison_operator = "GreaterThanOrEqualToThreshold"
  treat_missing_data  = "notBreaching"
  alarm_actions       = local.alarm_actions

  metric_query {
    id          = "failing"
    expression  = "IF((attempts - successes) >= 5 AND (attempts - successes) > attempts / 2, 1, 0)"
    label       = "Sign-in is failing"
    return_data = true
  }

  dynamic "metric_query" {
    for_each = { attempts = "SampleCount", successes = "Sum" }

    content {
      id = metric_query.key

      metric {
        namespace   = "AWS/Cognito"
        metric_name = "SignInSuccesses"
        dimensions  = { UserPool = var.user_pool_id, UserPoolClient = var.client_id }
        period      = 900
        stat        = metric_query.value
      }
    }
  }
}

# If this function fails, a new person has an account but no record, so they can use
# nothing. "npm run people -- dev import" repairs it, as an approved guest.
resource "aws_cloudwatch_metric_alarm" "sign_up_record_errors" {
  count = var.sign_up_alarm ? 1 : 0

  alarm_name        = "${var.name_prefix}-sign-up-record-errors"
  alarm_description = "Recording a new sign-up failed."

  namespace   = "AWS/Lambda"
  metric_name = "Errors"
  dimensions  = { FunctionName = var.post_confirmation_function_name }
  statistic   = "Sum"

  period              = 300
  evaluation_periods  = 1
  threshold           = 0
  comparison_operator = "GreaterThanThreshold"
  treat_missing_data  = "notBreaching"
  alarm_actions       = local.alarm_actions
}

resource "aws_cloudwatch_metric_alarm" "people_failures" {
  alarm_name        = "${var.name_prefix}-people-failures"
  alarm_description = "An account, admin, or course request failed with a server error."

  namespace   = "HsSsom"
  metric_name = "PeopleOperationFailure"
  dimensions  = { Environment = var.environment }
  statistic   = "Sum"

  period              = 300
  evaluation_periods  = 1
  threshold           = 0
  comparison_operator = "GreaterThanThreshold"
  treat_missing_data  = "notBreaching"
  alarm_actions       = local.alarm_actions
}
