# DynamoDB tables (docs/specs/001-walking-skeleton/data-model.md). Only key attributes are
# declared: DynamoDB stores any other attributes without listing them here.
#
# "On-demand" bills per request, with nothing to pay for idle capacity.

# Every table uses DynamoDB's default encryption at rest, with a key AWS owns. A
# customer-managed KMS key has a monthly charge (ADR 0011).
#
# Point-in-time recovery ("continuous backup") has a storage charge. Only the people and
# courses tables have it, because the daily analytics export (ADR 0023) and production's
# restore (ADR 0028) need it. The notes and approved-emails data needs no recovery.
#trivy:ignore:AVD-AWS-0024
#trivy:ignore:AVD-AWS-0025
resource "aws_dynamodb_table" "notes" {
  name         = "${var.name_prefix}-notes"
  billing_mode = "PAY_PER_REQUEST"

  # sk is "NOTE#<noteId>" or "IDEM#<idempotencyKey>". The hash key keeps each user's items
  # together, and the range key sorts them.
  hash_key  = "userId"
  range_key = "sk"

  attribute {
    name = "userId"
    type = "S"
  }

  attribute {
    name = "sk"
    type = "S"
  }

  # "TTL" deletes an item some time after the moment in this attribute, at no cost. Only
  # idempotency records have it.
  ttl {
    attribute_name = "expiresAt"
    enabled        = true
  }

  deletion_protection_enabled = var.deletion_protection
}

#trivy:ignore:AVD-AWS-0024
#trivy:ignore:AVD-AWS-0025
resource "aws_dynamodb_table" "approved_emails" {
  name         = "${var.name_prefix}-approved-emails"
  billing_mode = "PAY_PER_REQUEST"
  hash_key     = "email"

  attribute {
    name = "email"
    type = "S"
  }

  deletion_protection_enabled = var.deletion_protection
}

# Who each person is: status, roles, and placements (docs/specs/004-roles-and-admin/data-model.md).
# pk and sk are general names because the table holds several kinds of item.
#trivy:ignore:AVD-AWS-0025
resource "aws_dynamodb_table" "people" {
  name         = "${var.name_prefix}-people"
  billing_mode = "PAY_PER_REQUEST"
  hash_key     = "pk"
  range_key    = "sk"

  dynamic "attribute" {
    for_each = toset(["pk", "sk", "queue", "queuedAt", "status", "nameKey", "email"])
    content {
      name = attribute.value
      type = "S"
    }
  }

  # A "global secondary index" is a second way to query the same items. An item appears in
  # one only when it has that index's attributes, so only waiting people are in byQueue.
  global_secondary_index {
    name            = "byQueue"
    hash_key        = "queue"
    range_key       = "queuedAt"
    projection_type = "ALL"
  }

  global_secondary_index {
    name            = "byStatus"
    hash_key        = "status"
    range_key       = "nameKey"
    projection_type = "ALL"
  }

  global_secondary_index {
    name            = "byEmail"
    hash_key        = "email"
    projection_type = "ALL"
  }

  ttl {
    attribute_name = "expiresAt"
    enabled        = true
  }

  # Continuous backup, which the daily analytics export reads (ADR 0023).
  point_in_time_recovery {
    enabled                 = true
    recovery_period_in_days = var.backup_days
  }

  deletion_protection_enabled = var.deletion_protection
}

# Courses (docs/specs/005-course-management/data-model.md). One item holds a course's outline.
#trivy:ignore:AVD-AWS-0025
resource "aws_dynamodb_table" "courses" {
  name         = "${var.name_prefix}-courses"
  billing_mode = "PAY_PER_REQUEST"
  hash_key     = "pk"
  range_key    = "sk"

  attribute {
    name = "pk"
    type = "S"
  }

  attribute {
    name = "sk"
    type = "S"
  }

  ttl {
    attribute_name = "expiresAt"
    enabled        = true
  }

  # Continuous backup, which the daily analytics export reads (ADR 0023).
  point_in_time_recovery {
    enabled                 = true
    recovery_period_in_days = var.backup_days
  }

  deletion_protection_enabled = var.deletion_protection
}

# Course documents (docs/specs/005-course-management/data-model.md, ADR 0020). Nothing in this
# bucket is public: the API makes short-lived signed links, only after checking who may
# have the file. The browser sends and fetches files with those links, never through CloudFront.
#
# Access logs are left out to avoid storage cost, and so is versioning where no file history
# is asked for. S3-managed keys (AES256) cost nothing, and a customer-managed KMS key has a
# monthly charge.
#trivy:ignore:AVD-AWS-0089
#trivy:ignore:AVD-AWS-0090
resource "aws_s3_bucket" "files" {
  bucket_prefix = "${var.name_prefix}-files-"
  force_destroy = var.files_force_destroy
}

resource "aws_s3_bucket_public_access_block" "files" {
  bucket                  = aws_s3_bucket.files.id
  block_public_acls       = true
  block_public_policy     = true
  ignore_public_acls      = true
  restrict_public_buckets = true
}

resource "aws_s3_bucket_ownership_controls" "files" {
  bucket = aws_s3_bucket.files.id

  rule {
    object_ownership = "BucketOwnerEnforced"
  }
}

#trivy:ignore:AVD-AWS-0132
resource "aws_s3_bucket_server_side_encryption_configuration" "files" {
  bucket = aws_s3_bucket.files.id

  rule {
    apply_server_side_encryption_by_default {
      sse_algorithm = "AES256"
    }
  }
}

# Only encrypted connections.
resource "aws_s3_bucket_policy" "files" {
  bucket = aws_s3_bucket.files.id
  policy = jsonencode({
    Version = "2012-10-17"
    Statement = [{
      Sid       = "HttpsOnly"
      Effect    = "Deny"
      Principal = "*"
      Action    = "s3:*"
      Resource  = [aws_s3_bucket.files.arn, "${aws_s3_bucket.files.arn}/*"]
      Condition = { Bool = { "aws:SecureTransport" = "false" } }
    }]
  })

  depends_on = [aws_s3_bucket_public_access_block.files]
}

# With versioning, a changed or removed file is kept as an old version, which can be
# brought back (ADR 0028).
resource "aws_s3_bucket_versioning" "files" {
  count = var.file_history_days > 0 ? 1 : 0

  bucket = aws_s3_bucket.files.id

  versioning_configuration {
    status = "Enabled"
  }
}

# An upload that was never added to a course is removed after a day, along with any
# upload that was left half finished. Old versions of course files expire after the history
# period.
resource "aws_s3_bucket_lifecycle_configuration" "files" {
  bucket = aws_s3_bucket.files.id

  rule {
    id     = "remove-pending-uploads"
    status = "Enabled"

    filter {
      prefix = "pending/"
    }

    expiration {
      days = 1
    }

    abort_incomplete_multipart_upload {
      days_after_initiation = 1
    }

    dynamic "noncurrent_version_expiration" {
      for_each = var.file_history_days > 0 ? [1] : []

      content {
        noncurrent_days = noncurrent_version_expiration.value
      }
    }
  }

  dynamic "rule" {
    for_each = var.file_history_days > 0 ? [var.file_history_days] : []

    content {
      id     = "expire-old-file-versions"
      status = "Enabled"

      filter {
        prefix = "files/"
      }

      noncurrent_version_expiration {
        noncurrent_days = rule.value
      }

      # A removed file leaves a "delete marker", which goes once its last version has.
      expiration {
        expired_object_delete_marker = true
      }
    }
  }

  depends_on = [aws_s3_bucket_versioning.files]
}

# Lets the site's own pages send files to the bucket and fetch them from it. A request
# with its signed form or link is still needed.
resource "aws_s3_bucket_cors_configuration" "files" {
  bucket = aws_s3_bucket.files.id

  cors_rule {
    allowed_origins = var.files_cors_origins
    allowed_methods = ["GET", "POST"]
    allowed_headers = ["*"]
    max_age_seconds = 3000
  }
}
