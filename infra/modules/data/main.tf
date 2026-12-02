# DynamoDB tables (specs/001-walking-skeleton/data-model.md). Only key attributes are
# declared: DynamoDB stores any other attributes without listing them here.
#
# "On-demand" bills per request, with nothing to pay for idle capacity.

# Both tables use DynamoDB's default encryption at rest, with a key AWS owns. A
# customer-managed KMS key has a monthly charge (ADR 0011). Point-in-time recovery
# (continuous backup) has a storage charge, and this data needs no recovery.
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
