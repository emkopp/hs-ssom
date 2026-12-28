# Offline checks of production's own setup (docs/specs/014-production, T034): "tofu test" with
# stand-in AWS data. Every run uses "command = plan" and a mock provider, so nothing
# contacts AWS or is created. A plan here starts from nothing, so a value that an
# assertion can read is one that the owner sees before the first apply.
#
# What the roles may do is written in modules/ci-access and checked in
# ../../tests/ci_access.tftest.hcl. This file checks what this root makes from it.

mock_provider "aws" {
  mock_data "aws_caller_identity" {
    defaults = {
      account_id = "000000000000"
    }
  }

  # A well-formed stand-in, because attachments check the ARN's shape.
  mock_resource "aws_iam_policy" {
    defaults = {
      arn = "arn:aws:iam::000000000000:policy/stand-in"
    }
  }
}

variables {
  github_subject_prefix = "repo:example-owner@1/example-repo@2"
  state_bucket          = "hs-ssom-tfstate-0123456789"
}

run "boundary_and_two_roles_by_every_name" {
  command = plan

  assert {
    condition     = aws_iam_policy.boundary.name == "hs-ssom-prod-boundary"
    error_message = "The boundary must be hs-ssom-prod-boundary."
  }

  assert {
    condition     = toset([for role in aws_iam_role.ci : role.name]) == toset(["hs-ssom-ci-prod-plan", "hs-ssom-ci-prod-deploy"])
    error_message = "Production has exactly a plan role and a release role."
  }

  assert {
    condition = toset([for policy in aws_iam_policy.ci : policy.name]) == toset([
      "hs-ssom-ci-prod-read", "hs-ssom-ci-prod-no-user-data", "hs-ssom-ci-prod-no-decrypt",
      "hs-ssom-ci-prod-plan-write", "hs-ssom-ci-prod-deploy-data", "hs-ssom-ci-prod-deploy-edge",
      "hs-ssom-ci-prod-deploy-compute",
    ])
    error_message = "Production's CI policies are not the expected ones."
  }

  assert {
    condition = toset(keys(aws_iam_role_policy_attachment.ci)) == toset([
      "ci-prod-plan/ci-prod-read", "ci-prod-plan/ci-prod-no-user-data",
      "ci-prod-plan/ci-prod-no-decrypt", "ci-prod-plan/ci-prod-plan-write",
      "ci-prod-deploy/ci-prod-read", "ci-prod-deploy/ci-prod-no-user-data",
      "ci-prod-deploy/ci-prod-deploy-data", "ci-prod-deploy/ci-prod-deploy-edge",
      "ci-prod-deploy/ci-prod-deploy-compute",
    ])
    error_message = "Each role must get exactly its policies."
  }

  assert {
    condition = alltrue([
      for a in aws_iam_role_policy_attachment.ci : contains(["hs-ssom-ci-prod-plan", "hs-ssom-ci-prod-deploy"], a.role)
    ])
    error_message = "Production's policies go only to production's roles."
  }
}

# The text of every policy and of both roles' trust is known in a plan from nothing, so the
# owner sees all of it: an unknown value would make these assertions fail.
run "the_owner_sees_every_text" {
  command = plan

  assert {
    condition = {
      for role in aws_iam_role.ci :
      role.name => jsondecode(role.assume_role_policy).Statement[0].Condition.StringEquals["token.actions.githubusercontent.com:sub"]
      } == {
      "hs-ssom-ci-prod-plan"   = "repo:example-owner@1/example-repo@2:environment:prod-plan"
      "hs-ssom-ci-prod-deploy" = "repo:example-owner@1/example-repo@2:environment:prod"
    }
    error_message = "The roles must trust exactly the environments prod-plan and prod."
  }

  assert {
    condition = alltrue([
      for role in aws_iam_role.ci :
      jsondecode(role.assume_role_policy).Statement[0].Principal.Federated == "arn:aws:iam::000000000000:oidc-provider/token.actions.githubusercontent.com" &&
      jsondecode(role.assume_role_policy).Statement[0].Condition.StringEquals["token.actions.githubusercontent.com:aud"] == "sts.amazonaws.com" &&
      length(jsondecode(role.assume_role_policy).Statement) == 1 &&
      role.max_session_duration == 3600
    ])
    error_message = "Each trust must be GitHub's, for one audience, for at most an hour."
  }

  assert {
    condition = alltrue([
      for policy in concat(values(aws_iam_policy.ci), [aws_iam_policy.boundary]) :
      length(jsondecode(policy.policy).Statement) > 0
    ])
    error_message = "Every policy must have its full text."
  }
}

run "sizes_and_counts_are_within_aws_limits" {
  command = plan

  variables {
    dev_ids = {
      api            = "abcde12345"
      user_pool      = "us-east-2_AbCdEf123"
      distribution   = "E1234567890ABC"
      access_control = "E2234567890ABC"
      header_policy  = "01234567-89ab-cdef-0123-456789abcdef"
    }
    prod_ids = {
      api            = "fghij67890"
      user_pool      = "us-east-2_GhIjKl456"
      distribution   = "E3234567890ABC"
      access_control = "E4234567890ABC"
      header_policy  = "89abcdef-0123-4567-89ab-cdef01234567"
    }
  }

  assert {
    condition = alltrue([
      for policy in concat(values(aws_iam_policy.ci), [aws_iam_policy.boundary], aws_iam_policy.fence_around_dev, aws_iam_policy.fence_around_prod) :
      length(policy.policy) <= 6144 && length(policy.name) <= 128
    ])
    error_message = "A managed policy may be at most 6,144 characters, and its name 128."
  }

  assert {
    condition     = alltrue([for role in aws_iam_role.ci : length(role.name) <= 64])
    error_message = "A role's name may be at most 64 characters."
  }

  # AWS allows 10 policies on a role. Production's roles get their own and one fence.
  assert {
    condition = alltrue([
      for role in values(module.ci_access.role_names) :
      length([for a in aws_iam_role_policy_attachment.ci : a if a.role == role]) +
      length([for a in aws_iam_role_policy_attachment.fence_around_dev : a if a.role == role]) <= 10
    ])
    error_message = "A role may have at most 10 managed policies."
  }
}

run "certificate_is_for_production_only" {
  command = plan

  assert {
    condition = (
      aws_acm_certificate.prod.domain_name == "app.hs-ssom.org" &&
      aws_acm_certificate.prod.validation_method == "DNS" &&
      aws_acm_certificate.prod.region == "us-east-1"
    )
    error_message = "The certificate must be for app.hs-ssom.org, proven by DNS, in us-east-1."
  }

  # No further name. A mock plan does not show the names that AWS would add, so the text
  # is checked as well.
  assert {
    condition = (
      aws_acm_certificate.prod.domain_name == "app.hs-ssom.org" &&
      !strcontains(file("certificate.tf"), "subject_alternative_names")
    )
    error_message = "The certificate must be for app.hs-ssom.org alone."
  }

  # Production's roles may read only certificates with these tags.
  assert {
    condition = (
      aws_acm_certificate.prod.tags["project"] == "hs-ssom" &&
      aws_acm_certificate.prod.tags["environment"] == "prod"
    )
    error_message = "The certificate must carry production's tags."
  }

  assert {
    condition = alltrue([
      for s in flatten([for policy in aws_iam_policy.ci : jsondecode(policy.policy).Statement]) :
      try(s.Condition.StringEquals["aws:ResourceTag/environment"], "") == "prod" &&
      try(s.Condition.StringEquals["aws:ResourceTag/project"], "") == "hs-ssom" &&
      s.Resource == "arn:aws:acm:us-east-1:000000000000:certificate/*"
      if s.Sid == "ReadCertificates"
    ])
    error_message = "Certificate reads must be limited by tags, not by the certificate's ID."
  }
}

run "no_ids_make_no_fence" {
  command = plan

  assert {
    condition = (
      length(aws_iam_policy.fence_around_dev) == 0 &&
      length(aws_iam_policy.fence_around_prod) == 0 &&
      length(aws_iam_role_policy_attachment.fence_around_dev) == 0 &&
      length(aws_iam_role_policy_attachment.fence_around_prod) == 0
    )
    error_message = "A fence must be made only when its IDs are given."
  }
}

# Before release 1 only dev exists: its fence goes on production's two roles.
run "only_devs_ids_fence_dev_from_production" {
  command = plan

  variables {
    dev_ids = {
      api            = "abcde12345"
      user_pool      = "us-east-2_AbCdEf123"
      distribution   = "E1234567890ABC"
      access_control = "E2234567890ABC"
      header_policy  = "01234567-89ab-cdef-0123-456789abcdef"
    }
  }

  assert {
    condition     = length(aws_iam_policy.fence_around_prod) == 0 && length(aws_iam_role_policy_attachment.fence_around_prod) == 0
    error_message = "No fence around production without production's IDs."
  }

  assert {
    condition     = one(aws_iam_policy.fence_around_dev[*].name) == "hs-ssom-ci-prod-fence-around-dev"
    error_message = "The fence around dev must be named hs-ssom-ci-prod-*."
  }

  assert {
    condition = toset([for a in aws_iam_role_policy_attachment.fence_around_dev : a.role]) == toset([
      "hs-ssom-ci-prod-plan", "hs-ssom-ci-prod-deploy",
    ])
    error_message = "The fence around dev goes on production's two roles."
  }

  # The whole text, so that nothing narrower than a denial of everything slips in.
  assert {
    condition = jsonencode(jsondecode(one(aws_iam_policy.fence_around_dev[*].policy))) == jsonencode({
      Statement = [
        {
          Action = "apigateway:*"
          Effect = "Deny"
          Resource = [
            "arn:aws:apigateway:us-east-2::/apis/abcde12345",
            "arn:aws:apigateway:us-east-2::/apis/abcde12345/*",
            "arn:aws:apigateway:us-east-2::/tags/*apis/abcde12345",
            "arn:aws:apigateway:us-east-2::/tags/*apis/abcde12345/*",
            "arn:aws:apigateway:us-east-2::/tags/*apis%2Fabcde12345",
            "arn:aws:apigateway:us-east-2::/tags/*apis%2Fabcde12345%2F*",
          ]
          Sid = "NoOtherApi"
        },
        {
          Action   = "cognito-idp:*"
          Effect   = "Deny"
          Resource = "arn:aws:cognito-idp:us-east-2:000000000000:userpool/us-east-2_AbCdEf123"
          Sid      = "NoOtherUserPool"
        },
        {
          Action = "cloudfront:*"
          Effect = "Deny"
          Resource = [
            "arn:aws:cloudfront::000000000000:distribution/E1234567890ABC",
            "arn:aws:cloudfront::000000000000:origin-access-control/E2234567890ABC",
            "arn:aws:cloudfront::000000000000:response-headers-policy/01234567-89ab-cdef-0123-456789abcdef",
          ]
          Sid = "NoOtherSite"
        },
      ]
      Version = "2012-10-17"
    })
    error_message = "The fence around dev is not the one written out."
  }
}

run "both_environments_ids_make_both_fences" {
  command = plan

  variables {
    dev_ids = {
      api            = "abcde12345"
      user_pool      = "us-east-2_AbCdEf123"
      distribution   = "E1234567890ABC"
      access_control = "E2234567890ABC"
      header_policy  = "01234567-89ab-cdef-0123-456789abcdef"
    }
    prod_ids = {
      api            = "fghij67890"
      user_pool      = "us-east-2_GhIjKl456"
      distribution   = "E3234567890ABC"
      access_control = "E4234567890ABC"
      header_policy  = "89abcdef-0123-4567-89ab-cdef01234567"
    }
  }

  assert {
    condition     = one(aws_iam_policy.fence_around_prod[*].name) == "hs-ssom-ci-prod-fence"
    error_message = "The fence around production must be named hs-ssom-ci-prod-*."
  }

  # Dev's three roles, by the names that the module gives them.
  assert {
    condition = toset([for a in aws_iam_role_policy_attachment.fence_around_prod : a.role]) == toset([
      "hs-ssom-ci-pr-plan", "hs-ssom-ci-main-plan", "hs-ssom-ci-deploy",
    ])
    error_message = "The fence around production goes on dev's three roles."
  }

  # Each fence names its own environment's things and none of the other's.
  assert {
    condition = alltrue([
      for id in ["fghij67890", "us-east-2_GhIjKl456", "E3234567890ABC", "E4234567890ABC", "89abcdef-0123-4567-89ab-cdef01234567"] :
      strcontains(one(aws_iam_policy.fence_around_prod[*].policy), id) &&
      !strcontains(one(aws_iam_policy.fence_around_dev[*].policy), id)
    ])
    error_message = "Production's IDs belong only in the fence around production."
  }

  assert {
    condition = alltrue([
      for id in ["abcde12345", "us-east-2_AbCdEf123", "E1234567890ABC", "E2234567890ABC", "01234567-89ab-cdef-0123-456789abcdef"] :
      strcontains(one(aws_iam_policy.fence_around_dev[*].policy), id) &&
      !strcontains(one(aws_iam_policy.fence_around_prod[*].policy), id)
    ])
    error_message = "Dev's IDs belong only in the fence around dev."
  }

  assert {
    condition = alltrue([
      for s in jsondecode(one(aws_iam_policy.fence_around_prod[*].policy)).Statement : s.Effect == "Deny"
    ])
    error_message = "A fence only denies."
  }
}

# A wildcard or an empty ID would make a fence that names everything or nothing.
run "ids_must_be_plain" {
  command = plan

  variables {
    dev_ids = {
      api            = "*"
      user_pool      = "us-east-2_AbCdEf123"
      distribution   = "E1234567890ABC"
      access_control = "E2234567890ABC"
      header_policy  = "01234567-89ab-cdef-0123-456789abcdef"
    }
    prod_ids = {
      api            = "fghij67890"
      user_pool      = ""
      distribution   = "E3234567890ABC"
      access_control = "E4234567890ABC"
      header_policy  = "89abcdef-0123-4567-89ab-cdef01234567"
    }
  }

  expect_failures = [var.dev_ids, var.prod_ids]
}

run "state_bucket_must_be_the_projects" {
  command = plan

  variables {
    state_bucket = "hs-ssom-tfstate-*"
  }

  expect_failures = [var.state_bucket]
}
