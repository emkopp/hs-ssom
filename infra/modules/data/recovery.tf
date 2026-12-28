# The recovery bucket (docs/specs/014-production/data-model.md "Kept history", ADR 0028), made only
# where file history is kept. It holds the exports of a restore and the restore records. Only
# the owner reads, writes, or deletes what is in it: no function and no CI role may.

locals {
  recovery = var.file_history_days > 0 ? 1 : 0

  # Days until the objects under each prefix expire. An export holds details of people, so it
  # goes after a day. A record holds only times and counts.
  recovery_expiry = {
    "exports/" = 1
    "records/" = 35
  }

  # Only encrypted connections.
  recovery_statements = [
    for bucket in aws_s3_bucket.recovery : {
      Sid       = "HttpsOnly"
      Effect    = "Deny"
      Principal = "*"
      Action    = "s3:*"
      Resource  = [bucket.arn, "${bucket.arn}/*"]
      Condition = { Bool = { "aws:SecureTransport" = "false" } }
    }
  ]
}

# Never emptied by teardown. Access logs and versioning are left out to avoid storage cost,
# and versioning also because an expired export must be gone. S3-managed keys (AES256) cost
# nothing, and a customer-managed KMS key has a monthly charge.
#trivy:ignore:AVD-AWS-0089
#trivy:ignore:AVD-AWS-0090
resource "aws_s3_bucket" "recovery" {
  count = local.recovery

  bucket_prefix = "${var.name_prefix}-recovery-"
  force_destroy = false
}

resource "aws_s3_bucket_public_access_block" "recovery" {
  count = local.recovery

  bucket                  = aws_s3_bucket.recovery[0].id
  block_public_acls       = true
  block_public_policy     = true
  ignore_public_acls      = true
  restrict_public_buckets = true
}

resource "aws_s3_bucket_ownership_controls" "recovery" {
  count = local.recovery

  bucket = aws_s3_bucket.recovery[0].id

  rule {
    object_ownership = "BucketOwnerEnforced"
  }
}

#trivy:ignore:AVD-AWS-0132
resource "aws_s3_bucket_server_side_encryption_configuration" "recovery" {
  count = local.recovery

  bucket = aws_s3_bucket.recovery[0].id

  rule {
    apply_server_side_encryption_by_default {
      sse_algorithm = "AES256"
    }
  }
}

resource "aws_s3_bucket_policy" "recovery" {
  count = local.recovery

  bucket = aws_s3_bucket.recovery[0].id
  policy = jsonencode({
    Version   = "2012-10-17"
    Statement = local.recovery_statements
  })

  depends_on = [aws_s3_bucket_public_access_block.recovery]
}

resource "aws_s3_bucket_lifecycle_configuration" "recovery" {
  count = local.recovery

  bucket = aws_s3_bucket.recovery[0].id

  dynamic "rule" {
    for_each = local.recovery_expiry

    content {
      id     = "expire-${trimsuffix(rule.key, "/")}"
      status = "Enabled"

      filter {
        prefix = rule.key
      }

      expiration {
        days = rule.value
      }

      abort_incomplete_multipart_upload {
        days_after_initiation = 1
      }
    }
  }
}
