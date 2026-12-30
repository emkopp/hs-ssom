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

output "shared_bucket_name" {
  value = aws_s3_bucket.shared.bucket
}

output "shared_bucket_arn" {
  value = aws_s3_bucket.shared.arn
}

# Where the browser fetches pictures: the address that the signed links use.
output "shared_origin" {
  value = "https://${aws_s3_bucket.shared.bucket_regional_domain_name}"
}

# Null where there is no recovery bucket.
output "recovery_bucket_name" {
  value = one(aws_s3_bucket.recovery[*].bucket)
}

output "recovery_bucket_arn" {
  value = one(aws_s3_bucket.recovery[*].arn)
}

# What this module was set to, for the offline checks ("tofu test"), which cannot read a
# module's resources.
output "settings" {
  value = {
    deletion_protection = {
      notes           = aws_dynamodb_table.notes.deletion_protection_enabled
      approved_emails = aws_dynamodb_table.approved_emails.deletion_protection_enabled
      people          = aws_dynamodb_table.people.deletion_protection_enabled
      courses         = aws_dynamodb_table.courses.deletion_protection_enabled
    }
    backup = {
      for name, table in { people = aws_dynamodb_table.people, courses = aws_dynamodb_table.courses } : name => {
        enabled                   = table.point_in_time_recovery[0].enabled
        days                      = table.point_in_time_recovery[0].recovery_period_in_days
      }
    }
    shared = {
      force_destroy = aws_s3_bucket.shared.force_destroy
      versioning    = one(aws_s3_bucket_versioning.shared[*].versioning_configuration[0].status)
      rules = {
        for rule in flatten(aws_s3_bucket_lifecycle_configuration.shared[*].rule) : rule.id => {
          prefix                 = rule.filter[0].prefix
          old_version_days       = try(rule.noncurrent_version_expiration[0].noncurrent_days, null)
          removes_delete_markers = coalesce(try(rule.expiration[0].expired_object_delete_marker, null), false)
        }
      }
      private = alltrue([
        aws_s3_bucket_public_access_block.shared.block_public_acls,
        aws_s3_bucket_public_access_block.shared.block_public_policy,
        aws_s3_bucket_public_access_block.shared.ignore_public_acls,
        aws_s3_bucket_public_access_block.shared.restrict_public_buckets,
      ])
      owner_enforced = one(aws_s3_bucket_ownership_controls.shared.rule).object_ownership == "BucketOwnerEnforced"
      encryption     = one(aws_s3_bucket_server_side_encryption_configuration.shared.rule).apply_server_side_encryption_by_default[0].sse_algorithm
      # Read from the local, as for the recovery bucket.
      https_only = aws_s3_bucket_policy.shared.bucket != "" && anytrue([
        for statement in local.shared_statements :
        statement.Effect == "Deny" && statement.Action == "s3:*" && statement.Condition.Bool["aws:SecureTransport"] == "false"
      ])
    }
    files_force_destroy = aws_s3_bucket.files.force_destroy
    files_versioning    = one(aws_s3_bucket_versioning.files[*].versioning_configuration[0].status)
    files_rules = {
      for rule in aws_s3_bucket_lifecycle_configuration.files.rule : rule.id => {
        prefix = rule.filter[0].prefix
        # The provider reports 0 where a rule expires nothing by age.
        expire_days            = try(one([for expiry in rule.expiration : expiry.days if expiry.days > 0]), null)
        old_version_days       = try(rule.noncurrent_version_expiration[0].noncurrent_days, null)
        removes_delete_markers = coalesce(try(rule.expiration[0].expired_object_delete_marker, null), false)
      }
    }
    recovery = local.recovery == 0 ? null : {
      force_destroy = aws_s3_bucket.recovery[0].force_destroy
      rules = {
        for rule in aws_s3_bucket_lifecycle_configuration.recovery[0].rule :
        rule.filter[0].prefix => rule.expiration[0].days
      }
      private = alltrue([
        aws_s3_bucket_public_access_block.recovery[0].block_public_acls,
        aws_s3_bucket_public_access_block.recovery[0].block_public_policy,
        aws_s3_bucket_public_access_block.recovery[0].ignore_public_acls,
        aws_s3_bucket_public_access_block.recovery[0].restrict_public_buckets,
      ])
      encryption = one(aws_s3_bucket_server_side_encryption_configuration.recovery[0].rule).apply_server_side_encryption_by_default[0].sse_algorithm
      # The statements are read from the local, because the policy's text is unknown until
      # apply. So that they count, the policy that carries them must be there too.
      https_only = length(aws_s3_bucket_policy.recovery) == 1 && anytrue([
        for statement in local.recovery_statements :
        statement.Effect == "Deny" && statement.Action == "s3:*" && statement.Condition.Bool["aws:SecureTransport"] == "false"
      ])
    }
    test_users   = length(aws_ssm_parameter.test_user)
    cors_origins = toset(one(aws_s3_bucket_cors_configuration.files.cors_rule).allowed_origins)
  }
}
