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

# What each function may do to the bucket of shared content, for the offline checks.
output "shared_rights" {
  value = {
    for name, function in {
      notes        = module.notes
      people       = module.people
      admin        = module.admin
      courses      = module.courses
      class_delete = module.class_delete
      } : name => flatten([
        for statement in function.statements :
        [for action in statement.Action : "${action} ${statement.Resource}"]
        if startswith(statement.Resource, var.shared_bucket_arn) || statement.Resource == "*"
    ])
  }
}
