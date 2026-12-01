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

output "user_pool_id" {
  value = module.auth.user_pool_id
}

output "client_id" {
  value = module.auth.client_id
}

output "auth_domain" {
  value = module.auth.auth_origin
}
