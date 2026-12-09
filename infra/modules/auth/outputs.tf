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
