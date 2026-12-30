# The CDN in front of the whole site: <domain>, and every subdomain of the tenant zone when one is set, resolves to the distribution, and the distribution's only origin is the load balancer at origin.<domain>, reached over HTTPS with the origin secret.

locals {
  tenant_wildcards = [for zone in [var.tenant_zone] : "*.${zone}" if zone != null]

  # Every name the distribution answers to, the domain first.
  viewer_names = concat([var.domain], local.tenant_wildcards)

  # ACM validates a domain and its own wildcard with one and the same record, so a tenant zone at the domain itself adds none.
  viewer_validation_names = [for name in local.viewer_names : name if name != "*.${var.domain}"]
}

# CloudFront reads its viewer certificate from us-east-1 only, so this certificate and its validation are made through the us-east-1 provider. Everything else in the module is in the root's region.
resource "aws_acm_certificate" "viewer" {
  provider = aws.us_east_1

  domain_name = var.domain
  # Always given: Terraform keeps the names of an earlier apply when the argument is null, so unsetting tenant_zone would leave the wildcard on the certificate and its validation would fail. ACM lists the domain among the names itself, so naming it changes nothing for a deployment without a zone.
  subject_alternative_names = local.viewer_names
  validation_method         = "DNS"

  lifecycle {
    create_before_destroy = true
  }
}

locals {
  viewer_validation_options = {
    for o in aws_acm_certificate.viewer.domain_validation_options : o.domain_name => o
  }
}

resource "aws_route53_record" "viewer_validation" {
  for_each = toset(local.viewer_validation_names)

  zone_id         = data.aws_route53_zone.this.zone_id
  name            = local.viewer_validation_options[each.key].resource_record_name
  type            = local.viewer_validation_options[each.key].resource_record_type
  records         = [local.viewer_validation_options[each.key].resource_record_value]
  ttl             = 60
  allow_overwrite = true
}

resource "aws_acm_certificate_validation" "viewer" {
  provider = aws.us_east_1

  certificate_arn         = aws_acm_certificate.viewer.arn
  validation_record_fqdns = [for r in aws_route53_record.viewer_validation : r.fqdn]
}

# The managed policies, read by name. Their documented ids are the fallback should a name not match: CachingOptimized 658327ea-f89d-4fab-a63d-7e88639e58f6, CachingDisabled 4135ea2d-6df8-44a3-9df3-4b5a84be39ad, AllViewerExceptHostHeader b689b0a8-53d0-40ab-baf2-68738e2966ac.
data "aws_cloudfront_cache_policy" "optimized" {
  name = "Managed-CachingOptimized"
}

data "aws_cloudfront_cache_policy" "disabled" {
  name = "Managed-CachingDisabled"
}

data "aws_cloudfront_origin_request_policy" "all_viewer_except_host" {
  name = "Managed-AllViewerExceptHostHeader"
}

locals {
  cdn_origin_id = "load-balancer"

  # Every status CloudFront lets a custom error response name. CloudFront holds an error response for ten seconds unless told otherwise; with a minimum of 0 no rendered error page is held.
  uncached_error_codes = [400, 403, 404, 405, 414, 416, 500, 501, 502, 503, 504]
}

# Runs on every request of the default behaviour of a deployment with a tenant zone. Its code is the file the module's Node test runs.
# CloudFront refuses to delete a function a distribution still uses. create_before_destroy also puts the function's deletion after the distribution's update, so unsetting tenant_zone detaches it first.
resource "aws_cloudfront_function" "viewer_host" {
  count = var.tenant_zone == null ? 0 : 1

  name    = "${local.name}-viewer-host"
  runtime = "cloudfront-js-2.0"
  publish = true
  code    = file("${path.module}/viewer-host.js")

  lifecycle {
    create_before_destroy = true
  }
}

# The headers the edge adds to every response, the cached assets included, which never pass through the application's own hook. The application sets the same three on what it renders, and its Content-Security-Policy; override makes the edge's value the one a viewer gets.
resource "aws_cloudfront_response_headers_policy" "security" {
  name = "${local.name}-security-headers"

  security_headers_config {
    strict_transport_security {
      access_control_max_age_sec = 31536000
      include_subdomains         = var.hsts_include_subdomains
      preload                    = false
      override                   = true
    }

    content_type_options {
      override = true
    }

    referrer_policy {
      referrer_policy = "strict-origin-when-cross-origin"
      override        = true
    }
  }
}

resource "aws_cloudfront_distribution" "this" {
  enabled             = true
  is_ipv6_enabled     = true
  http_version        = "http2and3"
  aliases             = local.viewer_names
  price_class         = var.price_class
  wait_for_deployment = true
  web_acl_id          = one(aws_wafv2_web_acl.relay[*].arn)

  # CloudFront replaces a header of the same name sent by the viewer with this value, so a viewer cannot supply the secret itself.
  origin {
    origin_id   = local.cdn_origin_id
    domain_name = local.origin_domain

    custom_origin_config {
      http_port              = 80
      https_port             = 443
      origin_protocol_policy = "https-only"
      origin_ssl_protocols   = ["TLSv1.2"]
      # The largest import of the Admin App takes longer than the default 30 seconds. The load balancer's idle timeout is the same.
      origin_read_timeout = 60
    }

    custom_header {
      name  = local.origin_header_name
      value = random_password.origin_verify.result
    }
  }

  # The build's hashed assets never change under a name, and the server marks them immutable for a year, so they are the only responses the edge keeps.
  ordered_cache_behavior {
    path_pattern           = "/_app/immutable/*"
    target_origin_id       = local.cdn_origin_id
    viewer_protocol_policy = "redirect-to-https"
    allowed_methods        = ["GET", "HEAD"]
    cached_methods         = ["GET", "HEAD"]
    compress               = true
    cache_policy_id        = data.aws_cloudfront_cache_policy.optimized.id

    response_headers_policy_id = aws_cloudfront_response_headers_policy.security.id
  }

  # The API is the default behaviour over HTTPS only: a plain-HTTP request is refused, not redirected, so a client that sends a token in clear gets no working answer.
  ordered_cache_behavior {
    path_pattern             = "/api/*"
    target_origin_id         = local.cdn_origin_id
    viewer_protocol_policy   = "https-only"
    allowed_methods          = ["DELETE", "GET", "HEAD", "OPTIONS", "PATCH", "POST", "PUT"]
    cached_methods           = ["GET", "HEAD"]
    compress                 = true
    cache_policy_id          = data.aws_cloudfront_cache_policy.disabled.id
    origin_request_policy_id = data.aws_cloudfront_origin_request_policy.all_viewer_except_host.id

    response_headers_policy_id = aws_cloudfront_response_headers_policy.security.id

    dynamic "function_association" {
      for_each = aws_cloudfront_function.viewer_host

      content {
        event_type   = "viewer-request"
        function_arn = function_association.value.arn
      }
    }
  }

  # Pages, form posts, /api/* and /_app/version.json: nothing is cached, and the viewer's headers, cookies and query strings reach the origin. The viewer's Host is not forwarded, because the origin certificate names the origin host. A single-domain deployment's public origin is fixed by ORIGIN; with a tenant zone the viewer's host travels in x-forwarded-host, which the function writes at the edge.
  default_cache_behavior {
    target_origin_id         = local.cdn_origin_id
    viewer_protocol_policy   = "redirect-to-https"
    allowed_methods          = ["DELETE", "GET", "HEAD", "OPTIONS", "PATCH", "POST", "PUT"]
    cached_methods           = ["GET", "HEAD"]
    compress                 = true
    cache_policy_id          = data.aws_cloudfront_cache_policy.disabled.id
    origin_request_policy_id = data.aws_cloudfront_origin_request_policy.all_viewer_except_host.id

    response_headers_policy_id = aws_cloudfront_response_headers_policy.security.id

    dynamic "function_association" {
      for_each = aws_cloudfront_function.viewer_host

      content {
        event_type   = "viewer-request"
        function_arn = function_association.value.arn
      }
    }
  }

  dynamic "custom_error_response" {
    for_each = local.uncached_error_codes

    content {
      error_code            = custom_error_response.value
      error_caching_min_ttl = 0
    }
  }

  viewer_certificate {
    acm_certificate_arn      = aws_acm_certificate_validation.viewer.certificate_arn
    ssl_support_method       = "sni-only"
    minimum_protocol_version = "TLSv1.2_2021"
  }

  restrictions {
    geo_restriction {
      restriction_type = "none"
    }
  }
}

# The site's name, for IPv4 and IPv6 viewers alike.
resource "aws_route53_record" "apex" {
  for_each = toset(["A", "AAAA"])

  zone_id = data.aws_route53_zone.this.zone_id
  name    = var.domain
  type    = each.key

  alias {
    name                   = aws_cloudfront_distribution.this.domain_name
    zone_id                = aws_cloudfront_distribution.this.hosted_zone_id
    evaluate_target_health = false
  }
}

# Every subdomain of the tenant zone, for IPv4 and IPv6 viewers alike. The distribution is the only target of the wildcard. With the zone at the domain itself, origin.<domain> and the mail names keep their own records, which DNS answers before the wildcard, and no project may take the labels origin and mail.
resource "aws_route53_record" "tenant_wildcard" {
  for_each = var.tenant_zone == null ? toset([]) : toset(["A", "AAAA"])

  zone_id = data.aws_route53_zone.this.zone_id
  name    = "*.${var.tenant_zone}"
  type    = each.key

  alias {
    name                   = aws_cloudfront_distribution.this.domain_name
    zone_id                = aws_cloudfront_distribution.this.hosted_zone_id
    evaluate_target_health = false
  }
}
