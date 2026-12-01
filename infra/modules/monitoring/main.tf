# Alarm notifications (ADR 0001). The alarms are in alarms.tf, the page checker in probe.tf.
#
# "SNS" is AWS's notification service: alarms publish to a topic, and the topic emails
# its subscribers.

data "aws_caller_identity" "current" {}
data "aws_region" "current" {}

locals {
  account_id = data.aws_caller_identity.current.account_id
  alarm_arns = "arn:aws:cloudwatch:${data.aws_region.current.region}:${local.account_id}:alarm:${var.name_prefix}-*"
}

# Not encrypted on purpose: CloudWatch alarms cannot publish to a topic encrypted with
# the free AWS-managed SNS key, and a customer-managed key has a monthly charge. The
# messages hold alarm names and metric values, no user data.
#trivy:ignore:AVD-AWS-0095
resource "aws_sns_topic" "alerts" {
  name = "${var.name_prefix}-alerts"
}

# AWS sends a confirmation message. No alarm email arrives until its link is opened.
resource "aws_sns_topic_subscription" "email" {
  topic_arn = aws_sns_topic.alerts.arn
  protocol  = "email"
  endpoint  = var.alert_email
}

resource "aws_sns_topic_policy" "alerts" {
  arn = aws_sns_topic.alerts.arn
  policy = jsonencode({
    Version = "2012-10-17"
    Statement = [{
      Sid       = "PublishFromThisProjectsAlarms"
      Effect    = "Allow"
      Principal = { Service = "cloudwatch.amazonaws.com" }
      Action    = "sns:Publish"
      Resource  = aws_sns_topic.alerts.arn
      Condition = {
        StringEquals = { "AWS:SourceAccount" = local.account_id }
        ArnLike      = { "AWS:SourceArn" = local.alarm_arns }
      }
    }]
  })
}
