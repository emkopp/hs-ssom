# Static web hosting: a private S3 bucket served only through CloudFront (III.1, VI.3).
#
# "Origin Access Control" lets CloudFront sign its requests to S3, so the bucket needs no
# public access. When an API is given, CloudFront also forwards /api/* to it, which puts
# the app and the API on one HTTPS address and avoids CORS.

locals {
  s3_origin_id  = "web-files"
  api_origin_id = "api"

  # The address CloudFront assigns, and the project's own name when one is attached.
  assigned_url = "https://${aws_cloudfront_distribution.web.domain_name}"
  domain_url   = var.domain == null ? "" : "https://${var.domain.name}"

  # The app loads only its own files. Connections may also go to the sign-in service, and
  # to the bucket of course files, which the browser sends to and fetches from with signed
  # links. Pictures may come from that bucket too. Workers (the PDF reader's) come from the
  # app's own files. The only other site that may appear in a page is YouTube's
  # privacy-enhanced player, in a frame (ADR 0025).
  content_security_policy = join("; ", [
    "default-src 'none'",
    "script-src 'self'",
    "style-src 'self'",
    "img-src ${join(" ", concat(["'self'"], var.files_origins, var.shared_origins))}",
    "font-src 'self'",
    "manifest-src 'self'",
    "connect-src ${join(" ", concat(["'self'"], var.auth_origins, var.files_origins))}",
    "worker-src 'self'",
    "frame-src https://www.youtube-nocookie.com",
    "form-action ${join(" ", concat(["'self'"], var.auth_origins))}",
    "base-uri 'self'",
    "frame-ancestors 'none'",
  ])
}

# Access logs and object versioning are left out to avoid storage cost: the files are
# rebuilt from source on every release.
#trivy:ignore:AVD-AWS-0089
#trivy:ignore:AVD-AWS-0090
resource "aws_s3_bucket" "web" {
  bucket_prefix = "${var.name_prefix}-web-"
  force_destroy = var.force_destroy
}

resource "aws_s3_bucket_public_access_block" "web" {
  bucket                  = aws_s3_bucket.web.id
  block_public_acls       = true
  block_public_policy     = true
  ignore_public_acls      = true
  restrict_public_buckets = true
}

resource "aws_s3_bucket_ownership_controls" "web" {
  bucket = aws_s3_bucket.web.id

  rule {
    object_ownership = "BucketOwnerEnforced"
  }
}

# S3-managed keys (AES256) cost nothing. A customer-managed KMS key has a monthly charge.
#trivy:ignore:AVD-AWS-0132
resource "aws_s3_bucket_server_side_encryption_configuration" "web" {
  bucket = aws_s3_bucket.web.id

  rule {
    apply_server_side_encryption_by_default {
      sse_algorithm = "AES256"
    }
  }
}

resource "aws_cloudfront_origin_access_control" "web" {
  name                              = "${var.name_prefix}-web"
  description                       = "Signed requests from CloudFront to the web bucket"
  origin_access_control_origin_type = "s3"
  signing_behavior                  = "always"
  signing_protocol                  = "sigv4"
}

resource "aws_cloudfront_function" "path_rewrite" {
  name    = "${var.name_prefix}-path-rewrite"
  comment = "Redirect to the main address, and serve index.html for app paths"
  runtime = "cloudfront-js-2.0"
  publish = true
  # The file cannot read settings, so the main host is set in a line ahead of it. Empty
  # means that no address redirects.
  code = "var MAIN_HOST = ${jsonencode(var.domain_is_main ? var.domain.name : "")};\n${file("${path.module}/path-rewrite.js")}"
}

resource "aws_cloudfront_response_headers_policy" "security" {
  name = "${var.name_prefix}-security-headers"

  security_headers_config {
    strict_transport_security {
      access_control_max_age_sec = 31536000
      # The rule is for this site only: names below its own are left alone (FR-008).
      include_subdomains = false
      override           = true
    }

    content_security_policy {
      content_security_policy = local.content_security_policy
      override                = true
    }

    content_type_options {
      override = true
    }

    frame_options {
      frame_option = "DENY"
      override     = true
    }

    referrer_policy {
      referrer_policy = "no-referrer"
      override        = true
    }
  }
}

# Policies that AWS manages and keeps up to date.
data "aws_cloudfront_cache_policy" "optimized" {
  name = "Managed-CachingOptimized"
}

data "aws_cloudfront_cache_policy" "disabled" {
  name = "Managed-CachingDisabled"
}

# Forwards everything, including Authorization and the query string, except the Host
# header, which API Gateway needs to be its own.
data "aws_cloudfront_origin_request_policy" "all_viewer_except_host" {
  name = "Managed-AllViewerExceptHostHeader"
}

# No AWS WAF (monthly charge) and no access logs (storage cost). Without a name of its
# own, CloudFront uses its default certificate, whose minimum TLS version cannot be raised.
#trivy:ignore:AVD-AWS-0010
#trivy:ignore:AVD-AWS-0011
resource "aws_cloudfront_distribution" "web" {
  enabled             = true
  comment             = var.name_prefix
  default_root_object = "index.html"
  http_version        = "http2and3"
  is_ipv6_enabled     = true
  # The cheapest set of edge locations: North America and Europe.
  price_class = "PriceClass_100"
  # "Alternate domain names": other names this distribution answers to.
  aliases = var.domain == null ? [] : [var.domain.name]

  origin {
    origin_id                = local.s3_origin_id
    domain_name              = aws_s3_bucket.web.bucket_regional_domain_name
    origin_access_control_id = aws_cloudfront_origin_access_control.web.id
  }

  dynamic "origin" {
    for_each = var.api_origin == null ? [] : [var.api_origin]

    content {
      origin_id   = local.api_origin_id
      domain_name = origin.value.domain_name

      custom_origin_config {
        http_port              = 80
        https_port             = 443
        origin_protocol_policy = "https-only"
        origin_ssl_protocols   = ["TLSv1.2"]
      }
    }
  }

  default_cache_behavior {
    target_origin_id           = local.s3_origin_id
    viewer_protocol_policy     = "redirect-to-https"
    allowed_methods            = ["GET", "HEAD"]
    cached_methods             = ["GET", "HEAD"]
    compress                   = true
    cache_policy_id            = data.aws_cloudfront_cache_policy.optimized.id
    response_headers_policy_id = aws_cloudfront_response_headers_policy.security.id

    function_association {
      event_type   = "viewer-request"
      function_arn = aws_cloudfront_function.path_rewrite.arn
    }
  }

  # No custom error pages: they would also replace the API's own 403 and 404 answers.
  dynamic "ordered_cache_behavior" {
    for_each = var.api_origin == null ? [] : [var.api_origin]

    content {
      path_pattern     = "/api/*"
      target_origin_id = local.api_origin_id
      # Plain HTTP is refused, not redirected: a request may already carry a token.
      viewer_protocol_policy     = "https-only"
      allowed_methods            = ["GET", "HEAD", "OPTIONS", "PUT", "POST", "PATCH", "DELETE"]
      cached_methods             = ["GET", "HEAD"]
      compress                   = true
      cache_policy_id            = data.aws_cloudfront_cache_policy.disabled.id
      origin_request_policy_id   = data.aws_cloudfront_origin_request_policy.all_viewer_except_host.id
      response_headers_policy_id = aws_cloudfront_response_headers_policy.security.id
    }
  }

  restrictions {
    geo_restriction {
      restriction_type = "none"
    }
  }

  # With a name of its own, the matching certificate is needed. "SNI" lets browsers say
  # which name they want, which every current browser does; the alternative, dedicated IP
  # addresses, has a monthly charge.
  viewer_certificate {
    cloudfront_default_certificate = var.domain == null
    acm_certificate_arn            = var.domain == null ? null : var.domain.certificate_arn
    ssl_support_method             = var.domain == null ? null : "sni-only"
    minimum_protocol_version       = var.domain == null ? null : "TLSv1.2_2021"
  }

  lifecycle {
    precondition {
      condition     = !var.domain_is_main || var.domain != null
      error_message = "A domain can be the main address only when one is given."
    }
  }
}

resource "aws_s3_bucket_policy" "web" {
  bucket = aws_s3_bucket.web.id
  policy = jsonencode({
    Version = "2012-10-17"
    Statement = [
      {
        Sid       = "ReadByThisDistributionOnly"
        Effect    = "Allow"
        Principal = { Service = "cloudfront.amazonaws.com" }
        Action    = "s3:GetObject"
        Resource  = "${aws_s3_bucket.web.arn}/*"
        Condition = { StringEquals = { "AWS:SourceArn" = aws_cloudfront_distribution.web.arn } }
      },
      {
        # "s3:*" in a denial: every action is refused over plain HTTP.
        Sid       = "HttpsOnly"
        Effect    = "Deny"
        Principal = "*"
        Action    = "s3:*"
        Resource  = [aws_s3_bucket.web.arn, "${aws_s3_bucket.web.arn}/*"]
        Condition = { Bool = { "aws:SecureTransport" = "false" } }
      },
    ]
  })

  depends_on = [aws_s3_bucket_public_access_block.web]
}
