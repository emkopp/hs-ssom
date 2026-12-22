output "alerts_topic_arn" {
  value = aws_sns_topic.alerts.arn
}

# What this module was set to, for the offline checks ("tofu test"), which cannot read a
# module's resources. For each alarm, the number of metrics it uses.
output "settings" {
  value = {
    alarms = {
      for alarm in concat(
        values(aws_cloudwatch_metric_alarm.note_failures),
        aws_cloudwatch_metric_alarm.sign_up_record_errors,
        [
          aws_cloudwatch_metric_alarm.api_5xx,
          aws_cloudwatch_metric_alarm.landing,
          aws_cloudwatch_metric_alarm.auth_pages,
          aws_cloudwatch_metric_alarm.sign_in_failures,
          aws_cloudwatch_metric_alarm.people_failures,
        ],
      ) : alarm.alarm_name => max(1, length([for query in alarm.metric_query : query if length(query.metric) > 0]))
    }
  }
}
