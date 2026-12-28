# Remote state storage (constitution II.3). "State" is OpenTofu's record of what it
# manages. It can hold sensitive values, so the bucket is private.
#
# Layout:
#   bootstrap/terraform.tfstate
#   bootstrap-prod/terraform.tfstate  production's roles; no CI role can read it
#   envs/<env>/terraform.tfstate     (plus a .tflock object while a run holds the lock)
#   plans/<env>/...                  saved release plans, deleted after 7 days
#   builds/tested/<commit>/...       bundles that dev's tests passed on, kept 180 days
#   builds/prod/...                  what production released, and live.json; no expiry

# Bucket names are global. A random suffix avoids putting the account ID in the name.
resource "random_id" "state" {
  byte_length = 5

  depends_on = [aws_budgets_budget.monthly]
}

locals {
  state_bucket_name = "${local.project}-tfstate-${random_id.state.hex}"
  state_bucket_arn  = "arn:aws:s3:::${local.state_bucket_name}"
}

# Access logging and replication are left out: both add storage cost, and replication
# would need a second Region, which this AWS project does not allow.
#trivy:ignore:AVD-AWS-0089
resource "aws_s3_bucket" "state" {
  bucket = local.state_bucket_name

  # Teardown keeps the state storage (I.5).
  lifecycle {
    prevent_destroy = true
  }

  depends_on = [aws_budgets_budget.monthly]
}

resource "aws_s3_bucket_public_access_block" "state" {
  bucket                  = aws_s3_bucket.state.id
  block_public_acls       = true
  block_public_policy     = true
  ignore_public_acls      = true
  restrict_public_buckets = true

  depends_on = [aws_budgets_budget.monthly]
}

resource "aws_s3_bucket_ownership_controls" "state" {
  bucket = aws_s3_bucket.state.id

  rule {
    object_ownership = "BucketOwnerEnforced"
  }

  depends_on = [aws_budgets_budget.monthly]
}

# S3-managed keys (AES256) cost nothing. A customer-managed KMS key has a monthly charge.
#trivy:ignore:AVD-AWS-0132
resource "aws_s3_bucket_server_side_encryption_configuration" "state" {
  bucket = aws_s3_bucket.state.id

  rule {
    apply_server_side_encryption_by_default {
      sse_algorithm = "AES256"
    }
  }

  depends_on = [aws_budgets_budget.monthly]
}

resource "aws_s3_bucket_versioning" "state" {
  bucket = aws_s3_bucket.state.id

  versioning_configuration {
    status = "Enabled"
  }

  depends_on = [aws_budgets_budget.monthly]
}

resource "aws_s3_bucket_lifecycle_configuration" "state" {
  bucket = aws_s3_bucket.state.id

  # Old state versions, including the versions that lock files leave behind. The ten
  # newest old versions of each object are always kept.
  rule {
    id     = "expire-old-versions"
    status = "Enabled"

    filter {}

    noncurrent_version_expiration {
      noncurrent_days           = 90
      newer_noncurrent_versions = 10
    }

    abort_incomplete_multipart_upload {
      days_after_initiation = 7
    }
  }

  # Saved plans can contain sensitive values.
  rule {
    id     = "expire-saved-plans"
    status = "Enabled"

    filter {
      prefix = "plans/"
    }

    expiration {
      days = 7
    }

    noncurrent_version_expiration {
      noncurrent_days = 1
    }
  }

  # Bundles that dev tested and production has not released (docs/specs/014-production, R6).
  # Nothing expires "builds/prod/".
  rule {
    id     = "expire-tested-bundles"
    status = "Enabled"

    filter {
      prefix = "builds/tested/"
    }

    expiration {
      days = 180
    }

    noncurrent_version_expiration {
      noncurrent_days = 1
    }
  }

  depends_on = [aws_budgets_budget.monthly, aws_s3_bucket_versioning.state]
}

resource "aws_s3_bucket_policy" "state" {
  bucket = aws_s3_bucket.state.id
  policy = jsonencode({
    Version = "2012-10-17"
    Statement = [{
      # "s3:*" in a denial: every action is refused over plain HTTP.
      Sid       = "HttpsOnly"
      Effect    = "Deny"
      Principal = "*"
      Action    = "s3:*"
      Resource  = [local.state_bucket_arn, "${local.state_bucket_arn}/*"]
      Condition = { Bool = { "aws:SecureTransport" = "false" } }
    }]
  })

  depends_on = [aws_budgets_budget.monthly, aws_s3_bucket_public_access_block.state]
}

output "state_bucket" {
  description = "Bucket for OpenTofu state. Pass it to each environment's backend."
  value       = local.state_bucket_name
}
