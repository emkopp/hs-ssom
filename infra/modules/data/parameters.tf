# Where the owner stores the two test users' sign-in details for the end-to-end and load
# tests. OpenTofu creates the entries; the owner sets their values by hand (VI.2).
#
# "SecureString" values are encrypted with the free AWS-managed key. "value_wo" is
# write-only: OpenTofu sends it to AWS but never keeps it in its state or plan. It is sent
# again only when "value_wo_version" changes, so the owner's value is left alone.
#
# Do not change the version, which would put the placeholder back. Changing anything else
# here except tags makes the provider try to rewrite the entry without a value.
#
# The provider decrypts these entries whenever it reads them, so the CI plan roles may
# decrypt exactly these two names (ADR 0014; infra/modules/ci-access must match).
resource "aws_ssm_parameter" "test_user" {
  for_each = toset(var.test_users ? ["1", "2"] : [])

  name             = "${var.parameter_path}/test-users/${each.key}"
  description      = "Sign-in details of test user ${each.key}, set by the owner"
  type             = "SecureString"
  tier             = "Standard"
  value_wo         = "not-set"
  value_wo_version = 1
}

# The ID and secret that Amazon gives this site for "Continue with Amazon" (ADR 0021). Made
# and read like the entries above: OpenTofu creates them as "not-set", and the owner stores
# the real values with "npm run amazon:credentials".
resource "aws_ssm_parameter" "amazon" {
  for_each = toset(["client-id", "client-secret"])

  name             = "${var.parameter_path}/amazon/${each.key}"
  description      = "Amazon sign-in ${each.key}, set by the owner"
  type             = "SecureString"
  tier             = "Standard"
  value_wo         = "not-set"
  value_wo_version = 1
}
