# The certificate for production's own name, app.hs-ssom.org, and for no other (research
# R1). It works as dev's does (infra/bootstrap/certificate.tf): CloudFront accepts it only
# from us-east-1, and Amazon issues it once the owner has added the validation record at
# Squarespace. Nothing here waits for that, so applying never hangs.
resource "aws_acm_certificate" "prod" {
  region            = "us-east-1"
  domain_name       = "app.hs-ssom.org"
  validation_method = "DNS"

  # Production's CI roles may read only certificates with these two tags, and not by the
  # certificate's ID, which would hide the text of their policies from the owner before the
  # first apply. "project" is also a default tag; it is written here because the roles
  # depend on it.
  tags = {
    project     = local.project
    environment = "prod"
  }

  # A replacement exists before the old one is removed.
  lifecycle {
    create_before_destroy = true
  }
}
