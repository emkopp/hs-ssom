# The certificate for dev's own name (ADR 0017). It proves the site's identity for HTTPS.
# It lives here, not in dev, so that it survives a teardown (FR-015).
#
# CloudFront accepts a certificate only from us-east-1. "region" on one resource (AWS
# provider 6 and later) puts just that resource there; everything else stays in us-east-2.
#
# "DNS validation": Amazon issues the certificate once a record that it names is published
# for the domain, which proves who controls it. The owner adds that record at Squarespace
# within 72 hours and leaves it there, or renewal stops. Nothing here waits for it, so
# applying never hangs.
resource "aws_acm_certificate" "dev" {
  region            = "us-east-1"
  domain_name       = "dev.hs-ssom.org"
  validation_method = "DNS"

  # Dev's CI roles may read only certificates with dev's tags. "project" comes from the
  # provider's default tags.
  tags = {
    environment = "dev"
  }

  # A replacement exists before the old one is removed.
  lifecycle {
    create_before_destroy = true
  }

  depends_on = [aws_budgets_budget.monthly]
}

# What to add at Squarespace. It will be public in DNS, but it belongs to this account, so
# it is not copied into the repository (FR-014).
output "dev_certificate_validation" {
  value = [
    for option in aws_acm_certificate.dev.domain_validation_options : {
      name  = option.resource_record_name
      type  = option.resource_record_type
      value = option.resource_record_value
    }
  ]
}
