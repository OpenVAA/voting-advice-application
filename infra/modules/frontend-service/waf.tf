# The optional web ACL in front of the distribution. It exists only when relay_rate_limit or managed_rules is set: then every request to the distribution passes through it. With relay_rate_limit it refuses a viewer address that sends more than the limit to /api/usage within the window, and answers that address 429 until its count falls back under the limit. With managed_rules it counts or refuses what AWS's common and known-bad-inputs rule groups match. The common group's body-size rule only counts in both modes. Everything else is allowed.

locals {
  web_acl_wanted = var.relay_rate_limit != null || var.managed_rules != null

  managed_rule_groups = var.managed_rules == null ? {} : {
    AWSManagedRulesCommonRuleSet         = 10
    AWSManagedRulesKnownBadInputsRuleSet = 11
  }

  # The relay's path after decoding and normalisation, behind at most one leading segment.
  relay_path_pattern = "^/([^/]+/)?api/usage(/|$)"
}

# A web ACL for CloudFront is made in us-east-1 only, like the viewer certificate.
resource "aws_wafv2_web_acl" "relay" {
  count    = local.web_acl_wanted ? 1 : 0
  provider = aws.us_east_1

  name  = "${local.name}-relay"
  scope = "CLOUDFRONT"

  default_action {
    allow {}
  }

  dynamic "rule" {
    for_each = var.relay_rate_limit[*]

    content {
      name     = "relay-rate"
      priority = 0

      action {
        block {
          custom_response {
            response_code = 429
          }
        }
      }

      statement {
        rate_based_statement {
          limit                 = rule.value.limit
          evaluation_window_sec = rule.value.window_seconds
          aggregate_key_type    = "IP"

          # Only requests to the relay are counted, and only they are blocked; the rest of the site never meets the rule. The application serves the relay at /api/usage and, because its reroute hook strips one leading locale segment, at /<locale>/api/usage too, and it percent-decodes the path before it matches a route. So the path is decoded and normalised first, and then matched as /api/usage, behind at most one segment of any name, ending there or at a slash.
          scope_down_statement {
            regex_match_statement {
              regex_string = local.relay_path_pattern

              field_to_match {
                uri_path {}
              }

              text_transformation {
                priority = 0
                type     = "URL_DECODE"
              }

              text_transformation {
                priority = 1
                type     = "NORMALIZE_PATH"
              }
            }
          }
        }
      }

      visibility_config {
        cloudwatch_metrics_enabled = true
        metric_name                = "relay-rate"
        sampled_requests_enabled   = false
      }
    }
  }

  dynamic "rule" {
    for_each = local.managed_rule_groups

    content {
      name     = rule.key
      priority = rule.value

      override_action {
        dynamic "count" {
          for_each = var.managed_rules == "count" ? [true] : []
          content {}
        }

        dynamic "none" {
          for_each = var.managed_rules == "block" ? [true] : []
          content {}
        }
      }

      statement {
        managed_rule_group_statement {
          vendor_name = "AWS"
          name        = rule.key

          # The common group's body-size rule matches every body over 8 KB, which the Admin App's imports and uploads exceed. It only counts in both modes, so the server's BODY_SIZE_LIMIT stays the one limit on a body's size.
          dynamic "rule_action_override" {
            for_each = rule.key == "AWSManagedRulesCommonRuleSet" ? [true] : []

            content {
              name = "SizeRestrictions_BODY"

              action_to_use {
                count {}
              }
            }
          }
        }
      }

      visibility_config {
        cloudwatch_metrics_enabled = true
        metric_name                = rule.key
        sampled_requests_enabled   = false
      }
    }
  }

  visibility_config {
    cloudwatch_metrics_enabled = true
    metric_name                = "${local.name}-relay"
    sampled_requests_enabled   = false
  }
}
