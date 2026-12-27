# The names that everything here is built from, and the most that any function of
# production's can ever do (its "permissions boundary"). CI can create production's roles
# only with this boundary attached.

data "aws_caller_identity" "current" {}

locals {
  project    = "hs-ssom"
  region     = "us-east-2"
  account_id = data.aws_caller_identity.current.account_id

  state_bucket_arn = "arn:aws:s3:::${var.state_bucket}"
}

resource "aws_iam_policy" "boundary" {
  name        = module.ci_access.boundary_name
  description = "The most that any role created by CI for prod can do"
  policy      = module.ci_access.boundary_document
}
