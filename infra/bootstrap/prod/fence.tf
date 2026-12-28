# The fences (docs/specs/014-production, research R4 and contracts/access.md): a policy that
# denies the CI roles of one environment everything on five things of the other, by ID. A
# denial always wins, whatever else a role is allowed. The IDs exist only in this root's
# state and are never in the repository; the bootstrap script finds them.
#
#   hs-ssom-ci-prod-fence             around production, on dev's three roles
#   hs-ssom-ci-prod-fence-around-dev  around dev, on production's two roles
#
# Each is made only when the IDs of what it protects are given. The names start with
# "hs-ssom-ci-", so that no CI role can change them and pull requests cannot read them.

# Dev's role names, from the same module that the shared root makes them with.
module "dev_access" {
  source = "../../modules/ci-access"

  environment           = "dev"
  project               = local.project
  region                = local.region
  account_id            = local.account_id
  state_bucket_arn      = local.state_bucket_arn
  github_subject_prefix = var.github_subject_prefix
}

locals {
  fence_statements = {
    for environment, ids in { dev = var.dev_ids, prod = var.prod_ids } : environment => [
      {
        Sid    = "NoOtherApi"
        Effect = "Deny"
        # Wildcard in a denial: every action on this one API is refused.
        Action = "apigateway:*"
        # The API, everything in it, and the tags of both. AWS writes the tagged ARN inside
        # the tag resource either plainly or percent-encoded, so both forms are denied.
        Resource = [
          "arn:aws:apigateway:${local.region}::/apis/${ids.api}",
          "arn:aws:apigateway:${local.region}::/apis/${ids.api}/*",
          "arn:aws:apigateway:${local.region}::/tags/*apis/${ids.api}",
          "arn:aws:apigateway:${local.region}::/tags/*apis/${ids.api}/*",
          "arn:aws:apigateway:${local.region}::/tags/*apis%2F${ids.api}",
          "arn:aws:apigateway:${local.region}::/tags/*apis%2F${ids.api}%2F*",
        ]
      },
      {
        Sid    = "NoOtherUserPool"
        Effect = "Deny"
        # Wildcard in a denial: every action on this one pool is refused.
        Action   = "cognito-idp:*"
        Resource = "arn:aws:cognito-idp:${local.region}:${local.account_id}:userpool/${ids.user_pool}"
      },
      {
        Sid    = "NoOtherSite"
        Effect = "Deny"
        # Wildcard in a denial: every action on these three is refused.
        Action = "cloudfront:*"
        Resource = [
          "arn:aws:cloudfront::${local.account_id}:distribution/${ids.distribution}",
          "arn:aws:cloudfront::${local.account_id}:origin-access-control/${ids.access_control}",
          "arn:aws:cloudfront::${local.account_id}:response-headers-policy/${ids.header_policy}",
        ]
      },
    ] if ids != null
  }
}

resource "aws_iam_policy" "fence_around_prod" {
  count = var.prod_ids == null ? 0 : 1

  name        = "${local.project}-ci-prod-fence"
  description = "Denies dev's CI roles everything on production's API, sign-in, and site"
  policy      = jsonencode({ Version = "2012-10-17", Statement = local.fence_statements["prod"] })
}

resource "aws_iam_role_policy_attachment" "fence_around_prod" {
  for_each = var.prod_ids == null ? {} : module.dev_access.role_names

  role       = each.value
  policy_arn = aws_iam_policy.fence_around_prod[0].arn
}

resource "aws_iam_policy" "fence_around_dev" {
  count = var.dev_ids == null ? 0 : 1

  name        = "${local.project}-ci-prod-fence-around-dev"
  description = "Denies production's CI roles everything on dev's API, sign-in, and site"
  policy      = jsonencode({ Version = "2012-10-17", Statement = local.fence_statements["dev"] })
}

resource "aws_iam_role_policy_attachment" "fence_around_dev" {
  for_each = var.dev_ids == null ? {} : module.ci_access.role_names

  role       = aws_iam_role.ci[each.key].name
  policy_arn = aws_iam_policy.fence_around_dev[0].arn
}
