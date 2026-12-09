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
