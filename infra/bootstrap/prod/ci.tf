# Production's two CI roles (docs/specs/014-production, contracts/access.md):
#
#   hs-ssom-ci-prod-plan    the "prod-plan" GitHub environment   read, save plans, hold the lock
#   hs-ssom-ci-prod-deploy  the "prod" GitHub environment        create and change prod resources
#
# IMPORTANT: each role trusts any job that names its GitHub environment. Both environments
# and their rules (main only, and for "prod" a reviewer) must exist before these roles do.
#
# What each role may do is written in infra/modules/ci-access, which dev's setup uses too.
# CI cannot change these resources: the shared root's roles and production's release role
# are denied anything named "hs-ssom-ci-*".

module "ci_access" {
  source = "../../modules/ci-access"

  environment           = "prod"
  project               = local.project
  region                = local.region
  account_id            = local.account_id
  state_bucket_arn      = local.state_bucket_arn
  github_subject_prefix = var.github_subject_prefix
}

locals {
  ci_attachments = merge([
    for role_name, role in module.ci_access.ci_roles : {
      for policy_name in role.policies :
      "${role_name}/${policy_name}" => { role = role_name, policy = policy_name }
    }
  ]...)
}

# GitHub's identity provider is made by the shared root, so it is only named in the trust.
resource "aws_iam_policy" "ci" {
  for_each = module.ci_access.ci_policy_documents

  name   = module.ci_access.policy_names[each.key]
  policy = each.value
}

resource "aws_iam_role" "ci" {
  for_each = module.ci_access.ci_trust_documents

  name                 = module.ci_access.role_names[each.key]
  assume_role_policy   = each.value
  max_session_duration = 3600
}

resource "aws_iam_role_policy_attachment" "ci" {
  for_each = local.ci_attachments

  role       = aws_iam_role.ci[each.value.role].name
  policy_arn = aws_iam_policy.ci[each.value.policy].arn
}
