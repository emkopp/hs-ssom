output "notes_table_name" {
  value = aws_dynamodb_table.notes.name
}

output "notes_table_arn" {
  value = aws_dynamodb_table.notes.arn
}

output "people_table_name" {
  value = aws_dynamodb_table.people.name
}

output "people_table_arn" {
  value = aws_dynamodb_table.people.arn
}

output "courses_table_name" {
  value = aws_dynamodb_table.courses.name
}

output "courses_table_arn" {
  value = aws_dynamodb_table.courses.arn
}

output "approved_emails_table_name" {
  value = aws_dynamodb_table.approved_emails.name
}

output "approved_emails_table_arn" {
  value = aws_dynamodb_table.approved_emails.arn
}

# Names only, never values.
output "test_user_parameter_names" {
  value = [for parameter in aws_ssm_parameter.test_user : parameter.name]
}

# Names only, never values.
output "amazon_client_id_parameter_name" {
  value = aws_ssm_parameter.amazon["client-id"].name
}

output "amazon_client_secret_parameter_name" {
  value = aws_ssm_parameter.amazon["client-secret"].name
}

output "files_bucket_name" {
  value = aws_s3_bucket.files.bucket
}

output "files_bucket_arn" {
  value = aws_s3_bucket.files.arn
}

# Where the browser sends and fetches files: the bucket's own Regional address, which the
# signed links use.
output "files_origin" {
  value = "https://${aws_s3_bucket.files.bucket_regional_domain_name}"
}
