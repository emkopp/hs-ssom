# Text only. The caller makes the policies and roles, with these names, so that the list of
# names a pull request may read and the names that exist cannot differ.

output "boundary_name" {
  value = local.boundary_name
}

output "boundary_statements" {
  value = local.boundary_statements
}

output "boundary_document" {
  value = jsonencode({ Version = "2012-10-17", Statement = local.boundary_statements })
}

# Policy name in AWS, by short name.
output "policy_names" {
  value = { for key in keys(local.ci_policies) : key => "${var.project}-${key}" }
}

output "role_names" {
  value = { for key in keys(local.ci_roles) : key => "${var.project}-${key}" }
}

# Statements, by short name of the policy.
output "ci_policies" {
  value = local.ci_policies
}

# For each role, who may use it and which policies it gets.
output "ci_roles" {
  value = local.ci_roles
}

output "ci_policy_documents" {
  value = local.ci_policy_documents
}

output "ci_trust_documents" {
  value = local.ci_trust_documents
}

# The name patterns that the statements use, for the tests.
output "arns" {
  value = {
    roles            = local.role_arns
    boundary         = local.boundary_arn
    web_buckets      = local.web_bucket_arns
    files_buckets    = local.files_bucket_arns
    shared_buckets   = local.shared_bucket_arns
    analytics_bucket = local.analytics_bucket_arns
    edge_functions   = local.cf_function_arns
    user_pools       = local.user_pool_arns
  }
}

# GitHub's token service, which the caller registers once.
output "oidc_url" {
  value = local.oidc_url
}
