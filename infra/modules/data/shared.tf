# Content that people of the site see of each other, apart from the course files (ADR 0032,
# docs/specs/023-account-and-navigation/contracts/pictures.md "The Bucket"). Each kind has its
# own folder and its own rights. The first is "people/": one small picture for each person who
# has one, under a one-way code of their ID. Nothing here is public: the API writes each
# picture and makes short-lived signed links to show it. The browser writes nothing, so there
# are no CORS rules.
#
# The history period and teardown are the settings of the course files bucket.

locals {
  shared_statements = [{
    Sid       = "HttpsOnly"
    Effect    = "Deny"
    Principal = "*"
    Action    = "s3:*"
    Resource  = [aws_s3_bucket.shared.arn, "${aws_s3_bucket.shared.arn}/*"]
    Condition = { Bool = { "aws:SecureTransport" = "false" } }
  }]
}

# Access logs and versioning are left out where no history is asked for, to avoid storage
# cost. S3-managed keys (AES256) cost nothing, and a customer-managed KMS key has a monthly
# charge.
#trivy:ignore:AVD-AWS-0089
#trivy:ignore:AVD-AWS-0090
resource "aws_s3_bucket" "shared" {
  bucket_prefix = "${var.name_prefix}-shared-"
  force_destroy = var.files_force_destroy
}

resource "aws_s3_bucket_public_access_block" "shared" {
  bucket                  = aws_s3_bucket.shared.id
  block_public_acls       = true
  block_public_policy     = true
  ignore_public_acls      = true
  restrict_public_buckets = true
}

resource "aws_s3_bucket_ownership_controls" "shared" {
  bucket = aws_s3_bucket.shared.id

  rule {
    object_ownership = "BucketOwnerEnforced"
  }
}

#trivy:ignore:AVD-AWS-0132
resource "aws_s3_bucket_server_side_encryption_configuration" "shared" {
  bucket = aws_s3_bucket.shared.id

  rule {
    apply_server_side_encryption_by_default {
      sse_algorithm = "AES256"
    }
  }
}

# Only encrypted connections.
resource "aws_s3_bucket_policy" "shared" {
  bucket = aws_s3_bucket.shared.id
  policy = jsonencode({
    Version   = "2012-10-17"
    Statement = local.shared_statements
  })

  depends_on = [aws_s3_bucket_public_access_block.shared]
}

# With history, a replaced or removed picture is kept as an old version, for a restore.
resource "aws_s3_bucket_versioning" "shared" {
  count = var.file_history_days > 0 ? 1 : 0

  bucket = aws_s3_bucket.shared.id

  versioning_configuration {
    status = "Enabled"
  }
}

# Old pictures expire after the history period, and then the mark of a removal. Without
# history there is no rule.
resource "aws_s3_bucket_lifecycle_configuration" "shared" {
  count = var.file_history_days > 0 ? 1 : 0

  bucket = aws_s3_bucket.shared.id

  rule {
    id     = "expire-old-pictures"
    status = "Enabled"

    filter {
      prefix = "people/"
    }

    noncurrent_version_expiration {
      noncurrent_days = var.file_history_days
    }

    expiration {
      expired_object_delete_marker = true
    }
  }

  depends_on = [aws_s3_bucket_versioning.shared]
}
