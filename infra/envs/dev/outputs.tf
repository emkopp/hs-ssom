# The web publishing script reads these. Sign-in outputs are added with the sign-in
# service; until then, no config.json is published.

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
