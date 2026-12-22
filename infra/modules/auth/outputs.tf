output "user_pool_id" {
  value = aws_cognito_user_pool.this.id
}

output "user_pool_arn" {
  value = aws_cognito_user_pool.this.arn
}

output "client_id" {
  value = aws_cognito_user_pool_client.web.id
}

# Known without waiting for the user pool, so the web module can use it.
output "auth_origin" {
  value = local.auth_origin
}

# Who issued a token. The API accepts tokens from this issuer only.
output "issuer" {
  value = "https://${aws_cognito_user_pool.this.endpoint}"
}

output "post_confirmation_function_name" {
  value = module.post_confirmation.name
}

# What this module was set to, for the offline checks ("tofu test"), which cannot read a
# module's resources.
output "settings" {
  value = {
    deletion_protection    = aws_cognito_user_pool.this.deletion_protection
    admin_create_user_only = aws_cognito_user_pool.this.admin_create_user_config[0].allow_admin_create_user_only
    sign_up                = nonsensitive(module.post_confirmation.environment["SIGN_UP"])
    amazon_providers       = length(aws_cognito_identity_provider.amazon)
    amazon_entries_read = (
      length(data.aws_ssm_parameter.amazon_client_id) + length(data.aws_ssm_parameter.amazon_client_secret)
    )
    identity_providers = toset(aws_cognito_user_pool_client.web.supported_identity_providers)
    callback_urls      = toset(aws_cognito_user_pool_client.web.callback_urls)
    logout_urls        = toset(aws_cognito_user_pool_client.web.logout_urls)
  }
}
