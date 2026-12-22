# The web publishing script reads these. From the sign-in ones it writes config.json,
# which holds only values that are public anyway.

output "region" {
  value = "us-east-2"
}

output "web_bucket" {
  value = module.web.bucket_name
}

output "distribution_id" {
  value = module.web.distribution_id
}

output "site_url" {
  value = module.web.site_url
}

output "assigned_url" {
  value = module.web.assigned_url
}

# Empty while dev uses no domain.
output "domain_url" {
  value = module.web.domain_url
}

output "domain_target" {
  value = module.web.domain_target
}

output "user_pool_id" {
  value = module.auth.user_pool_id
}

output "client_id" {
  value = module.auth.client_id
}

output "auth_domain" {
  value = module.auth.auth_origin
}

# Whether people may make their own accounts: config.json's "signUp".
output "sign_up" {
  value = local.sign_up
}
