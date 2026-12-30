output "arn" {
  value = aws_lambda_function.this.arn
}

output "name" {
  value = aws_lambda_function.this.function_name
}

output "invoke_arn" {
  value = aws_lambda_function.this.invoke_arn
}

# Sensitive for the same reason as the input.
output "environment" {
  value     = var.environment
  sensitive = true
}

# The rights passed in, so that the offline checks can see which function reaches what.
output "statements" {
  value = var.statements
}
