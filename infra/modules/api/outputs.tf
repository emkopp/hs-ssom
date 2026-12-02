output "api_id" {
  value = aws_apigatewayv2_api.this.id
}

# The host name only, for CloudFront.
output "domain_name" {
  value = replace(aws_apigatewayv2_api.this.api_endpoint, "https://", "")
}

output "notes_function_name" {
  value = module.notes.name
}
