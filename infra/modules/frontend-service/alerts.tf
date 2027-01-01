# A rollout of this service that ECS marks as failed mails the operator.

# Not encrypted at rest: EventBridge cannot publish to a topic under the AWS-managed SNS key, and the topic carries only the deployment events, no secret.
resource "aws_sns_topic" "deployments" {
  name = "${local.name}-frontend-deployments"
}

# The rule names this service's ARN, so a failed rollout of another service does not mail.
resource "aws_cloudwatch_event_rule" "deployment_failed" {
  name        = "${local.name}-frontend-deployment-failed"
  description = "A failed rollout of the ${local.name} frontend service."

  event_pattern = jsonencode({
    source        = ["aws.ecs"]
    "detail-type" = ["ECS Deployment State Change"]
    resources     = [aws_ecs_service.app.id]
    detail = {
      eventName = ["SERVICE_DEPLOYMENT_FAILED"]
    }
  })
}

resource "aws_cloudwatch_event_target" "deployment_failed" {
  rule      = aws_cloudwatch_event_rule.deployment_failed.name
  target_id = "deployments-topic"
  arn       = aws_sns_topic.deployments.arn
}

# A resource policy on the topic: only the rule above and the security event alarm may publish to it.
resource "aws_sns_topic_policy" "deployments" {
  arn = aws_sns_topic.deployments.arn

  policy = jsonencode({
    Version = "2012-10-17"
    Statement = concat(
      [
        {
          Sid       = "DeploymentFailedRule"
          Effect    = "Allow"
          Principal = { Service = "events.amazonaws.com" }
          Action    = "sns:Publish"
          Resource  = aws_sns_topic.deployments.arn
          Condition = {
            ArnEquals = {
              "aws:SourceArn" = aws_cloudwatch_event_rule.deployment_failed.arn
            }
          }
        },
      ],
      [
        for alarm in aws_cloudwatch_metric_alarm.security_events : {
          Sid       = "SecurityEventAlarm"
          Effect    = "Allow"
          Principal = { Service = "cloudwatch.amazonaws.com" }
          Action    = "sns:Publish"
          Resource  = aws_sns_topic.deployments.arn
          Condition = {
            ArnEquals = {
              "aws:SourceArn" = alarm.arn
            }
          }
        }
      ],
    )
  })
}

# The subscription stays pending until the owner of the address confirms it from the mail AWS sends, and every re-creation of the topic or the subscription sends a new confirmation.
resource "aws_sns_topic_subscription" "operator" {
  topic_arn = aws_sns_topic.deployments.arn
  protocol  = "email"
  endpoint  = var.alert_email
}

# The server writes one "security-event" line per security event: a failed, throttled or disallowed sign-in, or a failed or throttled second factor. With security_event_alarm_threshold set, more of them than that within five minutes mails the operator: password guessing looks like this.
resource "aws_cloudwatch_log_metric_filter" "security_events" {
  count = var.security_event_alarm_threshold == null ? 0 : 1

  name           = "${local.name}-frontend-security-events"
  log_group_name = aws_cloudwatch_log_group.app.name
  pattern        = "{ $.msg = \"security-event\" }"

  metric_transformation {
    name      = "SecurityEvents"
    namespace = "OpenVAA/${local.name}"
    value     = "1"
  }
}

resource "aws_cloudwatch_metric_alarm" "security_events" {
  count = var.security_event_alarm_threshold == null ? 0 : 1

  alarm_name          = "${local.name}-frontend-security-events"
  alarm_description   = "More than ${var.security_event_alarm_threshold} security events (failed, throttled or disallowed sign-ins and failed or throttled second factors) in five minutes on the ${local.name} frontend."
  namespace           = one(aws_cloudwatch_log_metric_filter.security_events[0].metric_transformation).namespace
  metric_name         = one(aws_cloudwatch_log_metric_filter.security_events[0].metric_transformation).name
  statistic           = "Sum"
  period              = 300
  evaluation_periods  = 1
  threshold           = var.security_event_alarm_threshold
  comparison_operator = "GreaterThanThreshold"
  treat_missing_data  = "notBreaching"
  alarm_actions       = [aws_sns_topic.deployments.arn]
}
