output "bucket_name" {
  value = aws_s3_bucket.web.bucket
}

output "distribution_id" {
  value = aws_cloudfront_distribution.web.id
}

# The main address: what sign-in, the page checker, and the release tests use.
output "site_url" {
  value = var.domain_is_main ? local.domain_url : local.assigned_url
}

output "assigned_url" {
  value = local.assigned_url
}

# Empty without a domain.
output "domain_url" {
  value = local.domain_url
}

# What the domain's CNAME record must point at.
output "domain_target" {
  value = aws_cloudfront_distribution.web.domain_name
}

# What this module was set to, for the offline checks ("tofu test"), which cannot read a
# module's resources.
output "settings" {
  value = {
    force_destroy           = aws_s3_bucket.web.force_destroy
    content_security_policy = local.content_security_policy
    aliases                 = var.domain == null ? toset([]) : toset(aws_cloudfront_distribution.web.aliases)
  }
}
