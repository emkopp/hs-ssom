# CI identity for GitHub Actions (III.4, plan "IAM changes").
#
# "OIDC federation": a workflow job asks GitHub for a signed token that says which
# repository and kind of job it is. AWS checks the token and returns short-lived
# credentials for one role. No AWS key is stored in GitHub.
#
# Roles:
#   hs-ssom-ci-pr-plan    pull requests      read only
#   hs-ssom-ci-main-plan  pushes to main     read, save plans, hold the state lock
#   hs-ssom-ci-deploy     "dev" environment  create and change dev resources
#
# IMPORTANT: the deploy role trusts any job that names the "dev" GitHub environment. The
# approval and the "main branch only" rule are GitHub settings on that environment, and
# they must exist before this role does.
#
# What each role may do is written in infra/modules/ci-access, which production's setup
# uses too; this file turns dev's text into roles and policies. CI cannot change these
# resources: the owner applies later changes (II.5).

module "ci_access" {
  source = "../modules/ci-access"

  environment           = "dev"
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

# AWS checks GitHub's certificate against trusted authorities, so no thumbprint is given.
resource "aws_iam_openid_connect_provider" "github" {
  url            = "https://${module.ci_access.oidc_url}"
  client_id_list = ["sts.amazonaws.com"]

  depends_on = [aws_budgets_budget.monthly]
}

resource "aws_iam_policy" "boundary" {
  name        = module.ci_access.boundary_name
  description = "The most that any role created by CI for dev can do"
  policy      = module.ci_access.boundary_document

  depends_on = [aws_budgets_budget.monthly]
}

resource "aws_iam_policy" "ci" {
  for_each = module.ci_access.ci_policy_documents

  name   = module.ci_access.policy_names[each.key]
  policy = each.value

  depends_on = [aws_budgets_budget.monthly]
}

resource "aws_iam_role" "ci" {
  for_each = module.ci_access.ci_trust_documents

  name                 = module.ci_access.role_names[each.key]
  assume_role_policy   = each.value
  max_session_duration = 3600

  depends_on = [aws_budgets_budget.monthly, aws_iam_openid_connect_provider.github]
}

resource "aws_iam_role_policy_attachment" "ci" {
  for_each = local.ci_attachments

  role       = aws_iam_role.ci[each.value.role].name
  policy_arn = aws_iam_policy.ci[each.value.policy].arn

  depends_on = [aws_budgets_budget.monthly]
}

# Needed in GitHub settings. Sensitive, so that they are not printed in public logs.
output "ci_role_arns" {
  value     = { for name, role in aws_iam_role.ci : name => role.arn }
  sensitive = true
}
