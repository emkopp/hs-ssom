# Needed in GitHub settings. Sensitive, so that they are not printed in public logs.
output "ci_role_arns" {
  value     = { for name, role in aws_iam_role.ci : name => role.arn }
  sensitive = true
}

# What to add at Squarespace. It will be public in DNS, but it belongs to this account, so
# it is not copied into the repository (FR-014).
output "prod_certificate_validation" {
  value = [
    for option in aws_acm_certificate.prod.domain_validation_options : {
      name  = option.resource_record_name
      type  = option.resource_record_type
      value = option.resource_record_value
    }
  ]
}
