# The module of the CI roles' rules, as dev and as production (docs/specs/014-production,
# contracts/access.md). It has its own file because ci.tftest.hcl overrides a resource of
# the bootstrap root, which a run of the module alone does not have. The module has no
# resources, so nothing is mocked and nothing contacts AWS.

variables {
  github_subject_prefix = "repo:example-owner@1/example-repo@2"
}

run "dev_trusts_its_three_kinds_of_job" {
  command = plan

  module {
    source = "../modules/ci-access"
  }

  variables {
    environment      = "dev"
    project          = "hs-ssom"
    region           = "us-east-2"
    account_id       = "000000000000"
    state_bucket_arn = "arn:aws:s3:::hs-ssom-tfstate-0123456789"
  }

  assert {
    condition = {
      for name, doc in local.ci_trust_documents :
      "hs-ssom-${name}" => jsondecode(doc).Statement[0].Condition.StringEquals["token.actions.githubusercontent.com:sub"]
      } == {
      "hs-ssom-ci-pr-plan"   = "repo:example-owner@1/example-repo@2:pull_request"
      "hs-ssom-ci-main-plan" = "repo:example-owner@1/example-repo@2:ref:refs/heads/main"
      "hs-ssom-ci-deploy"    = "repo:example-owner@1/example-repo@2:environment:dev"
    }
    error_message = "Each of dev's roles must trust only its own kind of job."
  }
}

run "prod_trusts_its_two_environments" {
  command = plan

  module {
    source = "../modules/ci-access"
  }

  variables {
    environment      = "prod"
    project          = "hs-ssom"
    region           = "us-east-2"
    account_id       = "000000000000"
    state_bucket_arn = "arn:aws:s3:::hs-ssom-tfstate-0123456789"
  }

  assert {
    condition = alltrue([
      for doc in values(local.ci_trust_documents) :
      jsondecode(doc).Statement[0].Action == "sts:AssumeRoleWithWebIdentity" &&
      jsondecode(doc).Statement[0].Principal.Federated == "arn:aws:iam::000000000000:oidc-provider/token.actions.githubusercontent.com" &&
      join(",", keys(jsondecode(doc).Statement[0].Condition)) == "StringEquals" &&
      jsondecode(doc).Statement[0].Condition.StringEquals["token.actions.githubusercontent.com:aud"] == "sts.amazonaws.com"
    ])
    error_message = "Every trust rule must match the audience and subject exactly."
  }

  assert {
    condition = {
      for name, doc in local.ci_trust_documents :
      "hs-ssom-${name}" => jsondecode(doc).Statement[0].Condition.StringEquals["token.actions.githubusercontent.com:sub"]
      } == {
      "hs-ssom-ci-prod-plan"   = "repo:example-owner@1/example-repo@2:environment:prod-plan"
      "hs-ssom-ci-prod-deploy" = "repo:example-owner@1/example-repo@2:environment:prod"
    }
    error_message = "Each of production's roles must trust only its own environment."
  }

  # Dev's denials and pull requests' exact names rely on these beginnings.
  assert {
    condition = (
      local.boundary_name == "hs-ssom-prod-boundary" &&
      alltrue([for name in keys(local.ci_policies) : startswith(name, "ci-prod-")]) &&
      alltrue([for name in keys(local.ci_roles) : startswith(name, "ci-prod-")])
    )
    error_message = "Production's CI names must start with hs-ssom-ci-prod-."
  }
}

run "dev_rules_fit_aws_limits" {
  command = plan

  module {
    source = "../modules/ci-access"
  }

  variables {
    environment      = "dev"
    project          = "hs-ssom"
    region           = "us-east-2"
    account_id       = "000000000000"
    state_bucket_arn = "arn:aws:s3:::hs-ssom-tfstate-0123456789"
  }

  assert {
    condition = alltrue([
      for doc in concat(values(local.ci_policy_documents), [jsonencode({ Version = "2012-10-17", Statement = local.boundary_statements })]) :
      length(doc) <= 6144
    ])
    error_message = "A managed policy may be at most 6,144 characters."
  }

  # AWS allows 10 policies on a role. One place is kept for the fence (research R4).
  assert {
    condition     = alltrue([for role in values(local.ci_roles) : length(role.policies) <= 9])
    error_message = "Each role must leave one place for the fence."
  }

  assert {
    condition     = toset(flatten([for role in values(local.ci_roles) : role.policies])) == toset(keys(local.ci_policies))
    error_message = "Every policy must be attached to a role, and every attachment must exist."
  }

  assert {
    condition = alltrue(flatten([
      for statements in values(local.ci_policies) : [
        for s in statements : [for a in flatten([s.Action]) : a != "*" && !endswith(a, ":*")] if s.Effect == "Allow"
      ]
    ]))
    error_message = "No Allow may use \"*\" or \"service:*\" as an action."
  }
}

run "dev_roles_are_denied_data_and_the_other_state" {
  command = plan

  module {
    source = "../modules/ci-access"
  }

  variables {
    environment      = "dev"
    project          = "hs-ssom"
    region           = "us-east-2"
    account_id       = "000000000000"
    state_bucket_arn = "arn:aws:s3:::hs-ssom-tfstate-0123456789"
  }

  assert {
    condition = alltrue([
      for role in values(local.ci_roles) : alltrue([
        for action in [
          "dynamodb:GetItem", "dynamodb:Query", "dynamodb:Scan", "cognito-idp:ListUsers",
          "logs:GetLogEvents", "logs:FilterLogEvents", "sts:AssumeRole",
          ] : anytrue(flatten([
            for policy in role.policies : [
              for s in local.ci_policies[policy] :
              s.Effect == "Deny" && try(s.Resource == "*", false) && contains(flatten([s.Action]), action)
            ]
        ]))
      ])
    ])
    error_message = "Every CI role must be denied stored data, logs, and switching roles."
  }

  assert {
    condition = alltrue([
      for role in values(local.ci_roles) : anytrue(flatten([
        for policy in role.policies : [
          for s in local.ci_policies[policy] :
          s.Effect == "Deny" && contains(flatten([s.Resource]), "arn:aws:s3:::hs-ssom-dev-files-*/*") &&
          contains(flatten([s.Action]), "s3:GetObject")
        ]
      ]))
    ])
    error_message = "Every CI role must be denied course files."
  }

  assert {
    condition = alltrue(flatten([
      for role in values(local.ci_roles) : [
        for object in ["arn:aws:s3:::hs-ssom-tfstate-0123456789/bootstrap-prod/*"] : [
          for action in ["s3:GetObject", "s3:PutObject", "s3:DeleteObject"] : anytrue(flatten([
            for policy in role.policies : [
              for s in local.ci_policies[policy] :
              s.Effect == "Deny" && contains(flatten([s.Resource]), object) && contains(flatten([s.Action]), action)
            ]
          ]))
        ]
      ]
    ]))
    error_message = "Every CI role must be denied the bootstrap state that is not its own to read."
  }
}

run "dev_release_cannot_change_ci_identity_budget_or_state_storage" {
  command = plan

  module {
    source = "../modules/ci-access"
  }

  variables {
    environment      = "dev"
    project          = "hs-ssom"
    region           = "us-east-2"
    account_id       = "000000000000"
    state_bucket_arn = "arn:aws:s3:::hs-ssom-tfstate-0123456789"
  }

  # "hs-ssom-ci-*" covers production's CI roles, policies, and fences too, whose names
  # start with "hs-ssom-ci-prod-".
  assert {
    condition = alltrue([
      for target in [
        "arn:aws:iam::000000000000:role/hs-ssom-ci-*",
        "arn:aws:iam::000000000000:policy/hs-ssom-ci-*",
        "arn:aws:iam::000000000000:policy/hs-ssom-dev-boundary",
        "arn:aws:iam::000000000000:policy/hs-ssom-prod-boundary",
        ] : anytrue(flatten([
          for policy in local.ci_roles["ci-deploy"].policies : [
            for s in local.ci_policies[policy] :
            s.Effect == "Deny" && contains(flatten([s.Resource]), target) && length(setsubtract(
              toset(["iam:CreatePolicyVersion", "iam:DeletePolicy", "iam:PutRolePolicy", "iam:DeleteRole", "iam:UpdateAssumeRolePolicy"]),
              toset(flatten([s.Action])),
            )) == 0
          ]
      ]))
    ])
    error_message = "The release role must be denied changes to CI roles, CI policies, fences, and both boundaries."
  }

  assert {
    condition = alltrue([
      for action in ["budgets:ModifyBudget", "s3:PutBucketPolicy", "s3:PutLifecycleConfiguration", "iam:DetachRolePolicy"] :
      anytrue(flatten([
        for policy in local.ci_roles["ci-deploy"].policies : [
          for s in local.ci_policies[policy] : s.Effect == "Deny" && anytrue([
            for a in flatten([s.Action]) : can(regex("^${replace(a, "*", ".*")}$", action))
          ])
        ]
      ]))
    ])
    error_message = "The release role must be denied budget, state bucket, and managed policy changes."
  }
}

run "dev_rights_name_nothing_of_the_other_environment" {
  command = plan

  module {
    source = "../modules/ci-access"
  }

  variables {
    environment      = "dev"
    project          = "hs-ssom"
    region           = "us-east-2"
    account_id       = "000000000000"
    state_bucket_arn = "arn:aws:s3:::hs-ssom-tfstate-0123456789"
  }

  # Denials may name the other environment; nothing that is allowed may.
  assert {
    condition = !strcontains(lower(jsonencode(flatten([
      for statements in concat(values(local.ci_policies), [local.boundary_statements]) : [
        for s in statements : s if s.Effect == "Allow"
      ]
    ]))), "prod")
    error_message = "Something allowed names the other environment."
  }

  # A wide name such as "hs-ssom-*" holds neither word, so each allowed resource is also
  # tried against one of each of the other environment's things. "*" alone is the next
  # check. Rights limited by tag or by a random ID (user pools, distributions,
  # certificates, HTTP APIs) are not in this list: their own runs cover them.
  assert {
    condition = !anytrue(flatten([
      for statements in concat(values(local.ci_policies), [local.boundary_statements]) : [
        for s in statements : [
          for r in flatten([s.Resource]) : [
            for name in [
              "arn:aws:dynamodb:us-east-2:000000000000:table/hs-ssom-prod-people",
              "arn:aws:lambda:us-east-2:000000000000:function:hs-ssom-prod-notes",
              "arn:aws:cloudwatch:us-east-2:000000000000:alarm:hs-ssom-prod-landing",
              "arn:aws:scheduler:us-east-2:000000000000:schedule/default/hs-ssom-prod-probe",
              "arn:aws:sns:us-east-2:000000000000:hs-ssom-prod-alerts",
              "arn:aws:ssm:us-east-2:000000000000:parameter/hs-ssom/prod/amazon/client-secret",
              "arn:aws:logs:us-east-2:000000000000:log-group:/aws/lambda/hs-ssom-prod-notes",
              "arn:aws:logs:us-east-2:000000000000:log-group:/aws/lambda/hs-ssom-prod-notes:log-stream:x",
              "arn:aws:logs:us-east-2:000000000000:log-group:/aws/apigateway/hs-ssom-prod-api",
              "arn:aws:logs:us-east-2:000000000000:log-group:/aws/apigateway/hs-ssom-prod-api:log-stream:x",
              "arn:aws:s3:::hs-ssom-prod-web-0000",
              "arn:aws:s3:::hs-ssom-prod-web-0000/index.html",
              "arn:aws:s3:::hs-ssom-prod-files-0000",
              "arn:aws:s3:::hs-ssom-prod-files-0000/files/x",
              "arn:aws:s3:::hs-ssom-prod-shared-0000",
              "arn:aws:s3:::hs-ssom-prod-shared-0000/people/x",
              "arn:aws:iam::000000000000:role/hs-ssom-prod-notes",
              "arn:aws:iam::000000000000:policy/hs-ssom-prod-boundary",
              "arn:aws:cloudfront::000000000000:function/hs-ssom-prod-path-rewrite",
              "arn:aws:s3:::hs-ssom-tfstate-0123456789/envs/prod/terraform.tfstate",
              "arn:aws:s3:::hs-ssom-tfstate-0123456789/envs/prod/terraform.tfstate.tflock",
              "arn:aws:s3:::hs-ssom-tfstate-0123456789/plans/prod/1-1/release.tar.gz",
            ] : length(regexall("^${replace(replace(r, "/([.+?^|(){}\\[\\]])/", "\\$1"), "*", ".*")}$", name)) > 0
          ] if r != "*"
        ] if s.Effect == "Allow"
      ]
    ]))
    error_message = "Something allowed matches a thing of the other environment."
  }

  # What is allowed on every resource, written out: each needs its reason in the module.
  assert {
    condition = toset(flatten([
      for statements in concat(values(local.ci_policies), [local.boundary_statements]) : [
        for s in statements : flatten([s.Action])
        if s.Effect == "Allow" && contains(flatten([s.Resource]), "*")
      ]
      ])) == toset([
      "acm:ListCertificates",
      "cloudfront:CreateDistribution",
      "cloudfront:CreateFunction",
      "cloudfront:CreateOriginAccessControl",
      "cloudfront:CreateResponseHeadersPolicy",
      "cloudfront:DeleteOriginAccessControl",
      "cloudfront:DeleteResponseHeadersPolicy",
      "cloudfront:GetCachePolicy",
      "cloudfront:GetOriginAccessControl",
      "cloudfront:GetOriginAccessControlConfig",
      "cloudfront:GetOriginRequestPolicy",
      "cloudfront:GetResponseHeadersPolicy",
      "cloudfront:ListCachePolicies",
      "cloudfront:ListOriginRequestPolicies",
      "cloudfront:ListResponseHeadersPolicies",
      "cloudfront:UpdateOriginAccessControl",
      "cloudfront:UpdateResponseHeadersPolicy",
      "cognito-idp:CreateUserPool",
      "cognito-idp:DescribeUserPoolDomain",
      "dynamodb:ListExports",
      "logs:CreateLogDelivery",
      "logs:DeleteLogDelivery",
      "logs:DescribeLogGroups",
      "logs:DescribeResourcePolicies",
      "logs:GetLogDelivery",
      "logs:ListLogDeliveries",
      "logs:PutResourcePolicy",
      "logs:UpdateLogDelivery",
      "ssm:DescribeParameters",
      "xray:PutTelemetryRecords",
      "xray:PutTraceSegments",
    ])
    error_message = "The actions allowed on every resource have changed."
  }
}

run "dev_reads_are_limited" {
  command = plan

  module {
    source = "../modules/ci-access"
  }

  variables {
    environment      = "dev"
    project          = "hs-ssom"
    region           = "us-east-2"
    account_id       = "000000000000"
    state_bucket_arn = "arn:aws:s3:::hs-ssom-tfstate-0123456789"
  }

  # User pools: everything about them, their sign-in provider's secret included, only with
  # this environment's tags. DescribeUserPoolDomain and CreateUserPool take no pool.
  assert {
    condition = alltrue(flatten([
      for statements in concat(values(local.ci_policies), [local.boundary_statements]) : [
        for s in statements : (
          try(s.Condition.StringEquals["aws:ResourceTag/project"], "") == "hs-ssom" &&
          try(s.Condition.StringEquals["aws:ResourceTag/environment"], "") == "dev"
          ) if s.Effect == "Allow" && anytrue([
            for a in flatten([s.Action]) : startswith(a, "cognito-idp:") &&
            !contains(["cognito-idp:CreateUserPool", "cognito-idp:DescribeUserPoolDomain"], a)
        ])
      ]
    ]))
    error_message = "User pool rights must require this environment's tags."
  }

  assert {
    condition = alltrue(flatten([
      for statements in values(local.ci_policies) : [
        for s in statements : (
          flatten([s.Resource]) == ["arn:aws:cloudfront::000000000000:distribution/*"] &&
          try(s.Condition.StringEquals["aws:ResourceTag/project"], "") == "hs-ssom" &&
          try(s.Condition.StringEquals["aws:ResourceTag/environment"], "") == "dev"
          ) if s.Effect == "Allow" && anytrue([
            for a in flatten([s.Action]) : contains(["cloudfront:GetDistribution", "cloudfront:GetDistributionConfig"], a)
        ])
      ]
    ]))
    error_message = "Distributions must be read only with this environment's tags."
  }

  assert {
    condition = alltrue(flatten([
      for statements in values(local.ci_policies) : [
        for s in statements : flatten([s.Resource]) == ["arn:aws:cloudfront::000000000000:function/hs-ssom-dev-*"]
        if s.Effect == "Allow" && anytrue([
          for a in flatten([s.Action]) : contains(["cloudfront:DescribeFunction", "cloudfront:GetFunction"], a)
        ])
      ]
    ]))
    error_message = "Edge functions must be read only by this environment's names."
  }

  # Tags are listed only of a distribution with the tags, or of a function with the name.
  assert {
    condition = alltrue(flatten([
      for statements in values(local.ci_policies) : [
        for s in statements : (
          flatten([s.Resource]) == ["arn:aws:cloudfront::000000000000:function/hs-ssom-dev-*"] || (
            flatten([s.Resource]) == ["arn:aws:cloudfront::000000000000:distribution/*"] &&
            try(s.Condition.StringEquals["aws:ResourceTag/environment"], "") == "dev"
          )
        ) if s.Effect == "Allow" && contains(flatten([s.Action]), "cloudfront:ListTagsForResource")
      ]
    ]))
    error_message = "CloudFront tags must be read only on this environment's things."
  }

  # Every role can still make each of these reads.
  assert {
    condition = alltrue([
      for role in values(local.ci_roles) : length(setsubtract(
        toset([
          "cloudfront:DescribeFunction", "cloudfront:GetFunction", "cloudfront:GetDistribution",
          "cloudfront:GetDistributionConfig", "cloudfront:ListTagsForResource",
          "cloudfront:GetCachePolicy", "cloudfront:ListCachePolicies", "cloudfront:GetOriginAccessControl",
          "cloudfront:GetResponseHeadersPolicy", "cognito-idp:DescribeUserPool",
          "cognito-idp:DescribeIdentityProvider", "cognito-idp:DescribeUserPoolDomain",
          "acm:ListCertificates", "acm:DescribeCertificate", "acm:GetCertificate", "acm:ListTagsForCertificate",
        ]),
        toset(flatten([
          for policy in role.policies : [
            for s in local.ci_policies[policy] : flatten([s.Action]) if s.Effect == "Allow"
          ]
        ])),
      )) == 0
    ])
    error_message = "A read that plans need is missing."
  }

  assert {
    condition = alltrue(flatten([
      for statements in values(local.ci_policies) : [
        for s in statements : (
          jsonencode(try(s.Condition, null)) == jsonencode({ StringEquals = {
            "aws:ResourceTag/environment" = "dev"
            "aws:ResourceTag/project"     = "hs-ssom"
          } }) && flatten([s.Resource]) == ["arn:aws:acm:us-east-1:000000000000:certificate/*"]
          ) if s.Effect == "Allow" && anytrue([
            for a in flatten([s.Action]) : startswith(a, "acm:") && a != "acm:ListCertificates"
        ])
      ]
    ]))
    error_message = "Certificate reads must require this environment's tags."
  }

  assert {
    condition = alltrue([
      for role in values(local.ci_roles) : toset(flatten([
        for policy in role.policies : [
          for s in local.ci_policies[policy] : [
            for a in flatten([s.Action]) : a if startswith(a, "acm:")
          ] if s.Effect == "Allow"
        ]
        ])) == toset([
        "acm:DescribeCertificate", "acm:GetCertificate", "acm:ListCertificates", "acm:ListTagsForCertificate",
      ])
    ])
    error_message = "No CI role may change a certificate or its tags."
  }

  assert {
    condition = [
      for s in flatten(values(local.ci_policies)) : flatten([s.Resource])
      if s.Effect == "Allow" && contains(flatten([s.Action]), "sns:Unsubscribe")
    ] == [["arn:aws:sns:us-east-2:000000000000:hs-ssom-dev-*"]]
    error_message = "Only this environment's topics may be unsubscribed."
  }
}

run "prod_rules_fit_aws_limits" {
  command = plan

  module {
    source = "../modules/ci-access"
  }

  variables {
    environment      = "prod"
    project          = "hs-ssom"
    region           = "us-east-2"
    account_id       = "000000000000"
    state_bucket_arn = "arn:aws:s3:::hs-ssom-tfstate-0123456789"
  }

  assert {
    condition = alltrue([
      for doc in concat(values(local.ci_policy_documents), [jsonencode({ Version = "2012-10-17", Statement = local.boundary_statements })]) :
      length(doc) <= 6144
    ])
    error_message = "A managed policy may be at most 6,144 characters."
  }

  # AWS allows 10 policies on a role. One place is kept for the fence (research R4).
  assert {
    condition     = alltrue([for role in values(local.ci_roles) : length(role.policies) <= 9])
    error_message = "Each role must leave one place for the fence."
  }

  assert {
    condition     = toset(flatten([for role in values(local.ci_roles) : role.policies])) == toset(keys(local.ci_policies))
    error_message = "Every policy must be attached to a role, and every attachment must exist."
  }

  assert {
    condition = alltrue(flatten([
      for statements in values(local.ci_policies) : [
        for s in statements : [for a in flatten([s.Action]) : a != "*" && !endswith(a, ":*")] if s.Effect == "Allow"
      ]
    ]))
    error_message = "No Allow may use \"*\" or \"service:*\" as an action."
  }
}

run "prod_roles_are_denied_data_and_the_other_state" {
  command = plan

  module {
    source = "../modules/ci-access"
  }

  variables {
    environment      = "prod"
    project          = "hs-ssom"
    region           = "us-east-2"
    account_id       = "000000000000"
    state_bucket_arn = "arn:aws:s3:::hs-ssom-tfstate-0123456789"
  }

  assert {
    condition = alltrue([
      for role in values(local.ci_roles) : alltrue([
        for action in [
          "dynamodb:GetItem", "dynamodb:Query", "dynamodb:Scan", "cognito-idp:ListUsers",
          "logs:GetLogEvents", "logs:FilterLogEvents", "sts:AssumeRole",
          ] : anytrue(flatten([
            for policy in role.policies : [
              for s in local.ci_policies[policy] :
              s.Effect == "Deny" && try(s.Resource == "*", false) && contains(flatten([s.Action]), action)
            ]
        ]))
      ])
    ])
    error_message = "Every CI role must be denied stored data, logs, and switching roles."
  }

  assert {
    condition = alltrue([
      for role in values(local.ci_roles) : anytrue(flatten([
        for policy in role.policies : [
          for s in local.ci_policies[policy] :
          s.Effect == "Deny" && contains(flatten([s.Resource]), "arn:aws:s3:::hs-ssom-prod-files-*/*") &&
          contains(flatten([s.Action]), "s3:GetObject")
        ]
      ]))
    ])
    error_message = "Every CI role must be denied course files."
  }

  assert {
    condition = alltrue(flatten([
      for role in values(local.ci_roles) : [
        for object in ["arn:aws:s3:::hs-ssom-tfstate-0123456789/bootstrap/*", "arn:aws:s3:::hs-ssom-tfstate-0123456789/bootstrap-prod/*"] : [
          for action in ["s3:GetObject", "s3:PutObject", "s3:DeleteObject"] : anytrue(flatten([
            for policy in role.policies : [
              for s in local.ci_policies[policy] :
              s.Effect == "Deny" && contains(flatten([s.Resource]), object) && contains(flatten([s.Action]), action)
            ]
          ]))
        ]
      ]
    ]))
    error_message = "Every CI role must be denied the bootstrap state that is not its own to read."
  }
}

run "prod_release_cannot_change_ci_identity_budget_or_state_storage" {
  command = plan

  module {
    source = "../modules/ci-access"
  }

  variables {
    environment      = "prod"
    project          = "hs-ssom"
    region           = "us-east-2"
    account_id       = "000000000000"
    state_bucket_arn = "arn:aws:s3:::hs-ssom-tfstate-0123456789"
  }

  # "hs-ssom-ci-*" covers production's CI roles, policies, and fences too, whose names
  # start with "hs-ssom-ci-prod-".
  assert {
    condition = alltrue([
      for target in [
        "arn:aws:iam::000000000000:role/hs-ssom-ci-*",
        "arn:aws:iam::000000000000:policy/hs-ssom-ci-*",
        "arn:aws:iam::000000000000:policy/hs-ssom-dev-boundary",
        "arn:aws:iam::000000000000:policy/hs-ssom-prod-boundary",
        ] : anytrue(flatten([
          for policy in local.ci_roles["ci-prod-deploy"].policies : [
            for s in local.ci_policies[policy] :
            s.Effect == "Deny" && contains(flatten([s.Resource]), target) && length(setsubtract(
              toset(["iam:CreatePolicyVersion", "iam:DeletePolicy", "iam:PutRolePolicy", "iam:DeleteRole", "iam:UpdateAssumeRolePolicy"]),
              toset(flatten([s.Action])),
            )) == 0
          ]
      ]))
    ])
    error_message = "The release role must be denied changes to CI roles, CI policies, fences, and both boundaries."
  }

  assert {
    condition = alltrue([
      for action in ["budgets:ModifyBudget", "s3:PutBucketPolicy", "s3:PutLifecycleConfiguration", "iam:DetachRolePolicy"] :
      anytrue(flatten([
        for policy in local.ci_roles["ci-prod-deploy"].policies : [
          for s in local.ci_policies[policy] : s.Effect == "Deny" && anytrue([
            for a in flatten([s.Action]) : can(regex("^${replace(a, "*", ".*")}$", action))
          ])
        ]
      ]))
    ])
    error_message = "The release role must be denied budget, state bucket, and managed policy changes."
  }
}

run "prod_rights_name_nothing_of_the_other_environment" {
  command = plan

  module {
    source = "../modules/ci-access"
  }

  variables {
    environment      = "prod"
    project          = "hs-ssom"
    region           = "us-east-2"
    account_id       = "000000000000"
    state_bucket_arn = "arn:aws:s3:::hs-ssom-tfstate-0123456789"
  }

  # Denials may name the other environment; nothing that is allowed may.
  assert {
    condition = !strcontains(lower(jsonencode(flatten([
      for statements in concat(values(local.ci_policies), [local.boundary_statements]) : [
        for s in statements : s if s.Effect == "Allow"
      ]
    ]))), "dev")
    error_message = "Something allowed names the other environment."
  }

  # A wide name such as "hs-ssom-*" holds neither word, so each allowed resource is also
  # tried against one of each of the other environment's things. "*" alone is the next
  # check. Rights limited by tag or by a random ID (user pools, distributions,
  # certificates, HTTP APIs) are not in this list: their own runs cover them.
  assert {
    condition = !anytrue(flatten([
      for statements in concat(values(local.ci_policies), [local.boundary_statements]) : [
        for s in statements : [
          for r in flatten([s.Resource]) : [
            for name in [
              "arn:aws:dynamodb:us-east-2:000000000000:table/hs-ssom-dev-people",
              "arn:aws:lambda:us-east-2:000000000000:function:hs-ssom-dev-notes",
              "arn:aws:cloudwatch:us-east-2:000000000000:alarm:hs-ssom-dev-landing",
              "arn:aws:scheduler:us-east-2:000000000000:schedule/default/hs-ssom-dev-probe",
              "arn:aws:sns:us-east-2:000000000000:hs-ssom-dev-alerts",
              "arn:aws:ssm:us-east-2:000000000000:parameter/hs-ssom/dev/amazon/client-secret",
              "arn:aws:logs:us-east-2:000000000000:log-group:/aws/lambda/hs-ssom-dev-notes",
              "arn:aws:logs:us-east-2:000000000000:log-group:/aws/lambda/hs-ssom-dev-notes:log-stream:x",
              "arn:aws:logs:us-east-2:000000000000:log-group:/aws/apigateway/hs-ssom-dev-api",
              "arn:aws:logs:us-east-2:000000000000:log-group:/aws/apigateway/hs-ssom-dev-api:log-stream:x",
              "arn:aws:s3:::hs-ssom-dev-web-0000",
              "arn:aws:s3:::hs-ssom-dev-web-0000/index.html",
              "arn:aws:s3:::hs-ssom-dev-files-0000",
              "arn:aws:s3:::hs-ssom-dev-files-0000/files/x",
              "arn:aws:s3:::hs-ssom-dev-shared-0000",
              "arn:aws:s3:::hs-ssom-dev-shared-0000/people/x",
              "arn:aws:iam::000000000000:role/hs-ssom-dev-notes",
              "arn:aws:iam::000000000000:policy/hs-ssom-dev-boundary",
              "arn:aws:cloudfront::000000000000:function/hs-ssom-dev-path-rewrite",
              "arn:aws:s3:::hs-ssom-tfstate-0123456789/envs/dev/terraform.tfstate",
              "arn:aws:s3:::hs-ssom-tfstate-0123456789/envs/dev/terraform.tfstate.tflock",
              "arn:aws:s3:::hs-ssom-tfstate-0123456789/plans/dev/1-1/release.tar.gz",
              "arn:aws:s3:::hs-ssom-dev-analytics-0000",
              "arn:aws:s3:::hs-ssom-dev-analytics-0000/exports/x",
              "arn:aws:glue:us-east-2:000000000000:database/hs_ssom_dev_analytics",
              "arn:aws:glue:us-east-2:000000000000:table/hs_ssom_dev_analytics/people",
              "arn:aws:athena:us-east-2:000000000000:workgroup/hs-ssom-dev-analytics",
            ] : length(regexall("^${replace(replace(r, "/([.+?^|(){}\\[\\]])/", "\\$1"), "*", ".*")}$", name)) > 0
          ] if r != "*"
        ] if s.Effect == "Allow"
      ]
    ]))
    error_message = "Something allowed matches a thing of the other environment."
  }

  # What is allowed on every resource, written out: each needs its reason in the module.
  assert {
    condition = toset(flatten([
      for statements in concat(values(local.ci_policies), [local.boundary_statements]) : [
        for s in statements : flatten([s.Action])
        if s.Effect == "Allow" && contains(flatten([s.Resource]), "*")
      ]
      ])) == toset([
      "acm:ListCertificates",
      "cloudfront:CreateDistribution",
      "cloudfront:CreateFunction",
      "cloudfront:CreateOriginAccessControl",
      "cloudfront:CreateResponseHeadersPolicy",
      "cloudfront:DeleteOriginAccessControl",
      "cloudfront:DeleteResponseHeadersPolicy",
      "cloudfront:GetCachePolicy",
      "cloudfront:GetOriginAccessControl",
      "cloudfront:GetOriginAccessControlConfig",
      "cloudfront:GetOriginRequestPolicy",
      "cloudfront:GetResponseHeadersPolicy",
      "cloudfront:ListCachePolicies",
      "cloudfront:ListOriginRequestPolicies",
      "cloudfront:ListResponseHeadersPolicies",
      "cloudfront:UpdateOriginAccessControl",
      "cloudfront:UpdateResponseHeadersPolicy",
      "cognito-idp:CreateUserPool",
      "cognito-idp:DescribeUserPoolDomain",
      "logs:CreateLogDelivery",
      "logs:DeleteLogDelivery",
      "logs:DescribeLogGroups",
      "logs:DescribeResourcePolicies",
      "logs:GetLogDelivery",
      "logs:ListLogDeliveries",
      "logs:PutResourcePolicy",
      "logs:UpdateLogDelivery",
      "ssm:DescribeParameters",
      "xray:PutTelemetryRecords",
      "xray:PutTraceSegments",
    ])
    error_message = "The actions allowed on every resource have changed."
  }
}

run "prod_reads_are_limited" {
  command = plan

  module {
    source = "../modules/ci-access"
  }

  variables {
    environment      = "prod"
    project          = "hs-ssom"
    region           = "us-east-2"
    account_id       = "000000000000"
    state_bucket_arn = "arn:aws:s3:::hs-ssom-tfstate-0123456789"
  }

  # User pools: everything about them, their sign-in provider's secret included, only with
  # this environment's tags. DescribeUserPoolDomain and CreateUserPool take no pool.
  assert {
    condition = alltrue(flatten([
      for statements in concat(values(local.ci_policies), [local.boundary_statements]) : [
        for s in statements : (
          try(s.Condition.StringEquals["aws:ResourceTag/project"], "") == "hs-ssom" &&
          try(s.Condition.StringEquals["aws:ResourceTag/environment"], "") == "prod"
          ) if s.Effect == "Allow" && anytrue([
            for a in flatten([s.Action]) : startswith(a, "cognito-idp:") &&
            !contains(["cognito-idp:CreateUserPool", "cognito-idp:DescribeUserPoolDomain"], a)
        ])
      ]
    ]))
    error_message = "User pool rights must require this environment's tags."
  }

  assert {
    condition = alltrue(flatten([
      for statements in values(local.ci_policies) : [
        for s in statements : (
          flatten([s.Resource]) == ["arn:aws:cloudfront::000000000000:distribution/*"] &&
          try(s.Condition.StringEquals["aws:ResourceTag/project"], "") == "hs-ssom" &&
          try(s.Condition.StringEquals["aws:ResourceTag/environment"], "") == "prod"
          ) if s.Effect == "Allow" && anytrue([
            for a in flatten([s.Action]) : contains(["cloudfront:GetDistribution", "cloudfront:GetDistributionConfig"], a)
        ])
      ]
    ]))
    error_message = "Distributions must be read only with this environment's tags."
  }

  assert {
    condition = alltrue(flatten([
      for statements in values(local.ci_policies) : [
        for s in statements : flatten([s.Resource]) == ["arn:aws:cloudfront::000000000000:function/hs-ssom-prod-*"]
        if s.Effect == "Allow" && anytrue([
          for a in flatten([s.Action]) : contains(["cloudfront:DescribeFunction", "cloudfront:GetFunction"], a)
        ])
      ]
    ]))
    error_message = "Edge functions must be read only by this environment's names."
  }

  # Tags are listed only of a distribution with the tags, or of a function with the name.
  assert {
    condition = alltrue(flatten([
      for statements in values(local.ci_policies) : [
        for s in statements : (
          flatten([s.Resource]) == ["arn:aws:cloudfront::000000000000:function/hs-ssom-prod-*"] || (
            flatten([s.Resource]) == ["arn:aws:cloudfront::000000000000:distribution/*"] &&
            try(s.Condition.StringEquals["aws:ResourceTag/environment"], "") == "prod"
          )
        ) if s.Effect == "Allow" && contains(flatten([s.Action]), "cloudfront:ListTagsForResource")
      ]
    ]))
    error_message = "CloudFront tags must be read only on this environment's things."
  }

  # Every role can still make each of these reads.
  assert {
    condition = alltrue([
      for role in values(local.ci_roles) : length(setsubtract(
        toset([
          "cloudfront:DescribeFunction", "cloudfront:GetFunction", "cloudfront:GetDistribution",
          "cloudfront:GetDistributionConfig", "cloudfront:ListTagsForResource",
          "cloudfront:GetCachePolicy", "cloudfront:ListCachePolicies", "cloudfront:GetOriginAccessControl",
          "cloudfront:GetResponseHeadersPolicy", "cognito-idp:DescribeUserPool",
          "cognito-idp:DescribeIdentityProvider", "cognito-idp:DescribeUserPoolDomain",
          "acm:ListCertificates", "acm:DescribeCertificate", "acm:GetCertificate", "acm:ListTagsForCertificate",
        ]),
        toset(flatten([
          for policy in role.policies : [
            for s in local.ci_policies[policy] : flatten([s.Action]) if s.Effect == "Allow"
          ]
        ])),
      )) == 0
    ])
    error_message = "A read that plans need is missing."
  }

  assert {
    condition = alltrue(flatten([
      for statements in values(local.ci_policies) : [
        for s in statements : (
          jsonencode(try(s.Condition, null)) == jsonencode({ StringEquals = {
            "aws:ResourceTag/environment" = "prod"
            "aws:ResourceTag/project"     = "hs-ssom"
          } }) && flatten([s.Resource]) == ["arn:aws:acm:us-east-1:000000000000:certificate/*"]
          ) if s.Effect == "Allow" && anytrue([
            for a in flatten([s.Action]) : startswith(a, "acm:") && a != "acm:ListCertificates"
        ])
      ]
    ]))
    error_message = "Certificate reads must require this environment's tags."
  }

  assert {
    condition = alltrue([
      for role in values(local.ci_roles) : toset(flatten([
        for policy in role.policies : [
          for s in local.ci_policies[policy] : [
            for a in flatten([s.Action]) : a if startswith(a, "acm:")
          ] if s.Effect == "Allow"
        ]
        ])) == toset([
        "acm:DescribeCertificate", "acm:GetCertificate", "acm:ListCertificates", "acm:ListTagsForCertificate",
      ])
    ])
    error_message = "No CI role may change a certificate or its tags."
  }

  assert {
    condition = [
      for s in flatten(values(local.ci_policies)) : flatten([s.Resource])
      if s.Effect == "Allow" && contains(flatten([s.Action]), "sns:Unsubscribe")
    ] == [["arn:aws:sns:us-east-2:000000000000:hs-ssom-prod-*"]]
    error_message = "Only this environment's topics may be unsubscribed."
  }
}

run "prod_plan_role_reads_and_saves_plans_only" {
  command = plan

  module {
    source = "../modules/ci-access"
  }

  variables {
    environment      = "prod"
    project          = "hs-ssom"
    region           = "us-east-2"
    account_id       = "000000000000"
    state_bucket_arn = "arn:aws:s3:::hs-ssom-tfstate-0123456789"
  }

  assert {
    condition = alltrue(flatten([
      for policy in local.ci_roles["ci-prod-plan"].policies : [
        for s in local.ci_policies[policy] : [
          for a in flatten([s.Action]) :
          can(regex("^[a-z0-9-]+:(Get|List|Describe|View)", a)) || a == "apigateway:GET" || (
            contains(["s3:PutObject", "s3:DeleteObject"], a) && alltrue([
              for r in flatten([s.Resource]) : contains([
                "arn:aws:s3:::hs-ssom-tfstate-0123456789/plans/prod/*",
                "arn:aws:s3:::hs-ssom-tfstate-0123456789/envs/prod/terraform.tfstate.tflock",
              ], r)
            ])
          )
        ] if s.Effect == "Allow"
      ]
    ]))
    error_message = "Production's plan role may change only saved plans and its lock."
  }

  assert {
    condition = toset(flatten([
      for policy in local.ci_roles["ci-prod-plan"].policies : [
        for s in local.ci_policies[policy] : [
          for r in flatten([s.Resource]) : [for a in flatten([s.Action]) : "${a} ${trimprefix(r, "arn:aws:s3:::hs-ssom-tfstate-0123456789/")}"]
          if startswith(r, "arn:aws:s3:::hs-ssom-tfstate-0123456789/")
        ] if s.Effect == "Allow"
      ]
      ])) == toset([
      "s3:GetObject envs/prod/terraform.tfstate",
      "s3:GetObject envs/prod/terraform.tfstate.tflock", "s3:PutObject envs/prod/terraform.tfstate.tflock",
      "s3:DeleteObject envs/prod/terraform.tfstate.tflock",
      "s3:GetObject plans/prod/*", "s3:PutObject plans/prod/*",
      "s3:GetObject builds/*",
    ])
    error_message = "Production's plan role has the wrong rights in the state bucket."
  }

  assert {
    condition = jsonencode([for s in local.ci_policies["ci-prod-no-decrypt"] : s]) == jsonencode([
      {
        Sid      = "NoDecryption"
        Effect   = "Deny"
        Action   = ["kms:Decrypt"]
        Resource = "*"
        Condition = {
          StringNotEquals = {
            "kms:EncryptionContext:PARAMETER_ARN" = [
              "arn:aws:ssm:us-east-2:000000000000:parameter/hs-ssom/prod/amazon/client-id",
              "arn:aws:ssm:us-east-2:000000000000:parameter/hs-ssom/prod/amazon/client-secret",
            ]
          }
          StringNotLike = {
            "kms:EncryptionContext:aws:lambda:FunctionArn" = "arn:aws:lambda:us-east-2:000000000000:function:hs-ssom-prod-*"
          }
        }
      },
    ]) && contains(local.ci_roles["ci-prod-plan"].policies, "ci-prod-no-decrypt")
    error_message = "Production's plan may decrypt only its two Amazon entries and its functions' settings."
  }
}

run "prod_release_role_writes_its_state_and_bundles" {
  command = plan

  module {
    source = "../modules/ci-access"
  }

  variables {
    environment      = "prod"
    project          = "hs-ssom"
    region           = "us-east-2"
    account_id       = "000000000000"
    state_bucket_arn = "arn:aws:s3:::hs-ssom-tfstate-0123456789"
  }

  assert {
    condition = toset(flatten([
      for policy in local.ci_roles["ci-prod-deploy"].policies : [
        for s in local.ci_policies[policy] : [
          for r in flatten([s.Resource]) : [for a in flatten([s.Action]) : "${a} ${trimprefix(r, "arn:aws:s3:::hs-ssom-tfstate-0123456789/")}"]
          if startswith(r, "arn:aws:s3:::hs-ssom-tfstate-0123456789/")
        ] if s.Effect == "Allow"
      ]
      ])) == toset([
      "s3:GetObject envs/prod/terraform.tfstate", "s3:PutObject envs/prod/terraform.tfstate",
      "s3:GetObject envs/prod/terraform.tfstate.tflock", "s3:PutObject envs/prod/terraform.tfstate.tflock",
      "s3:DeleteObject envs/prod/terraform.tfstate.tflock",
      "s3:GetObject plans/prod/*",
      "s3:PutObject plans/prod/*/apply.txt",
      "s3:GetObject builds/prod/*", "s3:PutObject builds/prod/*.tar.gz",
      "s3:PutObject builds/prod/live.json",
      "s3:GetObject builds/tested/*",
    ])
    error_message = "Production's release role has the wrong rights in the state bucket."
  }

  # What dev's release may, without analytics: written out, because a run of the module
  # cannot read another run's documents.
  assert {
    condition = toset(flatten([
      for policy in local.ci_roles["ci-prod-deploy"].policies : [
        for s in local.ci_policies[policy] : flatten([s.Action]) if s.Effect == "Allow"
      ]
      ])) == toset([
      "acm:DescribeCertificate", "acm:GetCertificate", "acm:ListCertificates",
      "acm:ListTagsForCertificate",
      "apigateway:DELETE", "apigateway:GET", "apigateway:PATCH", "apigateway:POST",
      "apigateway:PUT", "apigateway:TagResource", "apigateway:UntagResource",
      "cloudfront:CreateDistribution", "cloudfront:CreateFunction",
      "cloudfront:CreateInvalidation", "cloudfront:CreateOriginAccessControl",
      "cloudfront:CreateResponseHeadersPolicy", "cloudfront:DeleteDistribution",
      "cloudfront:DeleteFunction", "cloudfront:DeleteOriginAccessControl",
      "cloudfront:DeleteResponseHeadersPolicy", "cloudfront:DescribeFunction",
      "cloudfront:GetCachePolicy", "cloudfront:GetDistribution",
      "cloudfront:GetDistributionConfig", "cloudfront:GetFunction", "cloudfront:GetInvalidation",
      "cloudfront:GetOriginAccessControl", "cloudfront:GetOriginAccessControlConfig",
      "cloudfront:GetOriginRequestPolicy", "cloudfront:GetResponseHeadersPolicy",
      "cloudfront:ListCachePolicies", "cloudfront:ListOriginRequestPolicies",
      "cloudfront:ListResponseHeadersPolicies", "cloudfront:ListTagsForResource",
      "cloudfront:PublishFunction", "cloudfront:TagResource", "cloudfront:UntagResource",
      "cloudfront:UpdateDistribution", "cloudfront:UpdateFunction",
      "cloudfront:UpdateOriginAccessControl", "cloudfront:UpdateResponseHeadersPolicy",
      "cloudwatch:DeleteAlarms", "cloudwatch:DescribeAlarms", "cloudwatch:ListTagsForResource",
      "cloudwatch:PutMetricAlarm", "cloudwatch:TagResource", "cloudwatch:UntagResource",
      "cognito-idp:AddCustomAttributes", "cognito-idp:CreateIdentityProvider",
      "cognito-idp:CreateManagedLoginBranding", "cognito-idp:CreateUserPool",
      "cognito-idp:CreateUserPoolClient", "cognito-idp:CreateUserPoolDomain",
      "cognito-idp:DeleteIdentityProvider", "cognito-idp:DeleteManagedLoginBranding",
      "cognito-idp:DeleteUserPool", "cognito-idp:DeleteUserPoolClient",
      "cognito-idp:DeleteUserPoolDomain", "cognito-idp:DescribeIdentityProvider",
      "cognito-idp:DescribeManagedLoginBranding",
      "cognito-idp:DescribeManagedLoginBrandingByClient", "cognito-idp:DescribeUserPool",
      "cognito-idp:DescribeUserPoolClient", "cognito-idp:DescribeUserPoolDomain",
      "cognito-idp:GetUserPoolMfaConfig", "cognito-idp:ListIdentityProviders",
      "cognito-idp:ListTagsForResource", "cognito-idp:ListUserPoolClients",
      "cognito-idp:SetUserPoolMfaConfig", "cognito-idp:TagResource", "cognito-idp:UntagResource",
      "cognito-idp:UpdateIdentityProvider", "cognito-idp:UpdateManagedLoginBranding",
      "cognito-idp:UpdateUserPool", "cognito-idp:UpdateUserPoolClient",
      "cognito-idp:UpdateUserPoolDomain",
      "dynamodb:CreateTable", "dynamodb:DeleteTable", "dynamodb:DescribeContinuousBackups",
      "dynamodb:DescribeContributorInsights", "dynamodb:DescribeKinesisStreamingDestination",
      "dynamodb:DescribeTable", "dynamodb:DescribeTimeToLive", "dynamodb:GetResourcePolicy",
      "dynamodb:ListTagsOfResource", "dynamodb:TagResource", "dynamodb:UntagResource",
      "dynamodb:UpdateContinuousBackups", "dynamodb:UpdateTable", "dynamodb:UpdateTimeToLive",
      "iam:CreateRole", "iam:DeleteRole", "iam:DeleteRolePolicy", "iam:GetPolicy",
      "iam:GetPolicyVersion", "iam:GetRole", "iam:GetRolePolicy", "iam:ListAttachedRolePolicies",
      "iam:ListInstanceProfilesForRole", "iam:ListRolePolicies", "iam:ListRoleTags",
      "iam:PassRole", "iam:PutRolePolicy", "iam:TagRole", "iam:UntagRole",
      "iam:UpdateAssumeRolePolicy", "iam:UpdateRole", "iam:UpdateRoleDescription",
      "lambda:AddPermission", "lambda:CreateFunction", "lambda:DeleteFunction",
      "lambda:DeleteFunctionConcurrency", "lambda:GetFunction",
      "lambda:GetFunctionCodeSigningConfig", "lambda:GetFunctionConcurrency",
      "lambda:GetFunctionConfiguration", "lambda:GetPolicy", "lambda:GetRuntimeManagementConfig",
      "lambda:ListTags", "lambda:ListVersionsByFunction", "lambda:PublishVersion",
      "lambda:PutFunctionConcurrency", "lambda:RemovePermission", "lambda:TagResource",
      "lambda:UntagResource", "lambda:UpdateFunctionCode", "lambda:UpdateFunctionConfiguration",
      "logs:CreateLogDelivery", "logs:CreateLogGroup", "logs:DeleteLogDelivery",
      "logs:DeleteLogGroup", "logs:DeleteRetentionPolicy", "logs:DescribeLogGroups",
      "logs:DescribeResourcePolicies", "logs:GetLogDelivery", "logs:ListLogDeliveries",
      "logs:ListTagsForResource", "logs:PutResourcePolicy", "logs:PutRetentionPolicy",
      "logs:TagResource", "logs:UntagResource", "logs:UpdateLogDelivery",
      "s3:CreateBucket", "s3:DeleteBucket", "s3:DeleteBucketPolicy", "s3:DeleteObject",
      "s3:GetAccelerateConfiguration", "s3:GetBucket*", "s3:GetBucketLocation",
      "s3:GetEncryptionConfiguration", "s3:GetLifecycleConfiguration", "s3:GetObject",
      "s3:GetReplicationConfiguration", "s3:ListBucket", "s3:PutBucket*",
      "s3:PutEncryptionConfiguration", "s3:PutLifecycleConfiguration", "s3:PutObject",
      "scheduler:CreateSchedule", "scheduler:DeleteSchedule", "scheduler:GetSchedule",
      "scheduler:UpdateSchedule",
      "sns:CreateTopic", "sns:DeleteTopic", "sns:GetSubscriptionAttributes",
      "sns:GetTopicAttributes", "sns:ListSubscriptionsByTopic", "sns:ListTagsForResource",
      "sns:SetTopicAttributes", "sns:Subscribe", "sns:TagResource", "sns:Unsubscribe",
      "sns:UntagResource",
      "ssm:AddTagsToResource", "ssm:DeleteParameter", "ssm:DescribeParameters",
      "ssm:GetParameter", "ssm:GetParameters", "ssm:ListTagsForResource", "ssm:PutParameter",
      "ssm:RemoveTagsFromResource",
    ])
    error_message = "Production's release role must have dev's release actions, without analytics."
  }

  assert {
    condition = !anytrue(flatten([
      for statements in concat(values(local.ci_policies), [local.boundary_statements]) : [
        for s in statements : [
          for a in flatten([s.Action]) :
          startswith(a, "glue:") || startswith(a, "athena:") || strcontains(a, "Export") || a == "s3:DeleteObjectVersion"
        ] if s.Effect == "Allow"
      ]
    ]))
    error_message = "Production has no analytics or export rights, and no right to delete old file versions."
  }
}

run "prod_boundary_reaches_production_only" {
  command = plan

  module {
    source = "../modules/ci-access"
  }

  variables {
    environment      = "prod"
    project          = "hs-ssom"
    region           = "us-east-2"
    account_id       = "000000000000"
    state_bucket_arn = "arn:aws:s3:::hs-ssom-tfstate-0123456789"
  }

  assert {
    condition = alltrue(flatten([
      for s in local.boundary_statements : [
        for r in flatten([s.Resource]) :
        strcontains(r, "hs-ssom-prod-") ||
        (r == "arn:aws:cognito-idp:us-east-2:000000000000:userpool/*" && try(s.Condition.StringEquals["aws:ResourceTag/environment"], "") == "prod") ||
        (r == "*" && alltrue([for a in flatten([s.Action]) : startswith(a, "xray:")]))
      ]
    ]))
    error_message = "Production's boundary may name only production's things."
  }

  assert {
    condition = toset(flatten([for s in local.boundary_statements : s.Action])) == toset([
      "logs:CreateLogStream", "logs:PutLogEvents", "xray:PutTraceSegments",
      "xray:PutTelemetryRecords", "dynamodb:GetItem", "dynamodb:Query", "dynamodb:PutItem",
      "dynamodb:DeleteItem", "lambda:InvokeFunction", "s3:GetObject", "s3:PutObject",
      "s3:DeleteObject", "s3:ListBucket", "cognito-idp:ListUsers", "cognito-idp:AdminGetUser",
      "cognito-idp:AdminDeleteUser", "cognito-idp:AdminLinkProviderForUser",
    ])
    error_message = "Production's boundary allows something unexpected."
  }

  # Roles can be made only with this boundary.
  assert {
    condition = alltrue([
      for s in local.ci_policies["ci-prod-deploy-compute"] :
      try(s.Condition.StringEquals["iam:PermissionsBoundary"], "") == "arn:aws:iam::000000000000:policy/hs-ssom-prod-boundary"
      if s.Effect == "Allow" && length(setintersection(toset(flatten([s.Action])), toset(["iam:CreateRole", "iam:PutRolePolicy"]))) > 0
    ])
    error_message = "Creating a role must require production's boundary."
  }
}

run "pull_requests_read_dev_ci_by_exact_name" {
  command = plan

  module {
    source = "../modules/ci-access"
  }

  variables {
    environment      = "dev"
    project          = "hs-ssom"
    region           = "us-east-2"
    account_id       = "000000000000"
    state_bucket_arn = "arn:aws:s3:::hs-ssom-tfstate-0123456789"
  }

  # Written out here, not taken from the module (contracts/access.md "What pull requests
  # can see of the fence").
  assert {
    condition = toset(flatten([
      for s in local.ci_policies["ci-bootstrap-read"] : s.Resource if s.Sid == "ReadCiRolesAndPolicies"
      ])) == toset([
      "arn:aws:iam::000000000000:role/hs-ssom-ci-pr-plan",
      "arn:aws:iam::000000000000:role/hs-ssom-ci-main-plan",
      "arn:aws:iam::000000000000:role/hs-ssom-ci-deploy",
      "arn:aws:iam::000000000000:policy/hs-ssom-ci-dev-read",
      "arn:aws:iam::000000000000:policy/hs-ssom-ci-no-user-data",
      "arn:aws:iam::000000000000:policy/hs-ssom-ci-no-decrypt",
      "arn:aws:iam::000000000000:policy/hs-ssom-ci-bootstrap-read",
      "arn:aws:iam::000000000000:policy/hs-ssom-ci-main-plan-write",
      "arn:aws:iam::000000000000:policy/hs-ssom-ci-deploy-data",
      "arn:aws:iam::000000000000:policy/hs-ssom-ci-deploy-edge",
      "arn:aws:iam::000000000000:policy/hs-ssom-ci-deploy-compute",
      "arn:aws:iam::000000000000:policy/hs-ssom-ci-deploy-analytics",
      "arn:aws:iam::000000000000:policy/hs-ssom-dev-boundary",
    ])
    error_message = "Pull requests must read exactly dev's CI roles, policies, and boundary."
  }

  # Nothing that the role is allowed on IAM can match production's boundary, or a name of
  # production's CI roles, policies, or fences.
  assert {
    condition = !anytrue(flatten([
      for policy in local.ci_roles["ci-pr-plan"].policies : [
        for s in local.ci_policies[policy] : [
          for r in flatten([s.Resource]) : [
            for name in [
              "arn:aws:iam::000000000000:policy/hs-ssom-prod-boundary",
              "arn:aws:iam::000000000000:role/hs-ssom-ci-prod-plan",
              "arn:aws:iam::000000000000:role/hs-ssom-ci-prod-deploy",
              "arn:aws:iam::000000000000:policy/hs-ssom-ci-prod-fence",
              "arn:aws:iam::000000000000:policy/hs-ssom-ci-prod-read",
            ] : can(regex("^${replace(r, "*", ".*")}$", name))
          ]
        ] if s.Effect == "Allow" && anytrue([for a in flatten([s.Action]) : startswith(a, "iam:")])
      ]
    ]))
    error_message = "A pull request could read something of production's CI."
  }
}

# AWS itself refuses a replacement: the upload is allowed only as "write if the name is
# free" (S3's If-None-Match).
run "dev_release_may_only_add_tested_bundles" {
  command = plan

  module {
    source = "../modules/ci-access"
  }

  variables {
    environment      = "dev"
    project          = "hs-ssom"
    region           = "us-east-2"
    account_id       = "000000000000"
    state_bucket_arn = "arn:aws:s3:::hs-ssom-tfstate-0123456789"
  }

  assert {
    condition = jsonencode(flatten([
      for policy in local.ci_roles["ci-deploy"].policies : [
        for s in local.ci_policies[policy] : s
        if s.Effect == "Allow" && anytrue([for r in flatten([s.Resource]) : strcontains(r, "/builds/")])
      ]
      ])) == jsonencode([{
      Sid       = "KeepTestedBundles"
      Effect    = "Allow"
      Action    = ["s3:PutObject"]
      Resource  = "arn:aws:s3:::hs-ssom-tfstate-0123456789/builds/tested/*"
      Condition = { Null = { "s3:if-none-match" = "false" } }
    }])
    error_message = "Dev's release may only write new tested bundles."
  }

  # No other role of dev's reaches the bundles.
  assert {
    condition = !anytrue(flatten([
      for role in ["ci-pr-plan", "ci-main-plan"] : [
        for policy in local.ci_roles[role].policies : [
          for s in local.ci_policies[policy] : [
            for r in flatten([s.Resource]) : strcontains(r, "/builds/")
          ] if s.Effect == "Allow"
        ]
      ]
    ]))
    error_message = "Dev's plan roles must not reach the bundles."
  }
}

# Production's recovery bucket (data-model.md "Kept history"): its release makes and sets it up,
# its plan reads the settings, and only the owner reaches what is in it.
run "prod_manages_the_recovery_bucket_but_never_its_objects" {
  command = plan

  module {
    source = "../modules/ci-access"
  }

  variables {
    environment      = "prod"
    project          = "hs-ssom"
    region           = "us-east-2"
    account_id       = "000000000000"
    state_bucket_arn = "arn:aws:s3:::hs-ssom-tfstate-0123456789"
  }

  assert {
    condition = length(setsubtract(
      toset([
        "s3:CreateBucket", "s3:DeleteBucketPolicy", "s3:PutBucket*", "s3:PutEncryptionConfiguration",
        "s3:PutLifecycleConfiguration", "s3:GetBucket*", "s3:ListBucket",
      ]),
      toset(flatten([
        for policy in local.ci_roles["ci-prod-deploy"].policies : [
          for s in local.ci_policies[policy] : flatten([s.Action])
          if s.Effect == "Allow" && contains(flatten([s.Resource]), "arn:aws:s3:::hs-ssom-prod-recovery-*")
        ]
      ])),
    )) == 0
    error_message = "Production's release role must manage the recovery bucket's settings."
  }

  assert {
    condition = anytrue(flatten([
      for policy in local.ci_roles["ci-prod-plan"].policies : [
        for s in local.ci_policies[policy] :
        s.Effect == "Allow" && contains(flatten([s.Resource]), "arn:aws:s3:::hs-ssom-prod-recovery-*") &&
        contains(flatten([s.Action]), "s3:GetBucket*")
      ]
    ]))
    error_message = "Production's plan role must read the recovery bucket's settings."
  }

  assert {
    condition = alltrue(flatten([
      for role in values(local.ci_roles) : [
        for action in ["s3:GetObject", "s3:GetObjectVersion", "s3:PutObject", "s3:DeleteObject", "s3:DeleteObjectVersion"] :
        anytrue(flatten([
          for policy in role.policies : [
            for s in local.ci_policies[policy] :
            s.Effect == "Deny" && contains(flatten([s.Resource]), "arn:aws:s3:::hs-ssom-prod-recovery-*/*") &&
            contains(flatten([s.Action]), action)
          ]
        ]))
      ]
    ]))
    error_message = "Every CI role must be denied the objects in the recovery bucket."
  }

  # No function either: nothing the boundary allows matches the bucket or an object in it.
  assert {
    condition = !anytrue(flatten([
      for s in local.boundary_statements : [
        for r in flatten([s.Resource]) : [
          for name in ["arn:aws:s3:::hs-ssom-prod-recovery-0000", "arn:aws:s3:::hs-ssom-prod-recovery-0000/exports/x"] :
          length(regexall("^${replace(r, "*", ".*")}$", name)) > 0
        ] if r != "*"
      ] if s.Effect == "Allow"
    ]))
    error_message = "No function may reach the recovery bucket."
  }
}

# ADR 0032: dev's shared bucket. Every right that matches it or an object in it is written
# out, with everything else that those statements reach, so that none can have grown.
run "dev_rights_on_the_shared_bucket" {
  command = plan

  module {
    source = "../modules/ci-access"
  }

  variables {
    environment      = "dev"
    project          = "hs-ssom"
    region           = "us-east-2"
    account_id       = "000000000000"
    state_bucket_arn = "arn:aws:s3:::hs-ssom-tfstate-0123456789"
  }

  # Functions: the objects, by a statement of their own, and never a list.
  assert {
    condition = jsonencode([
      for s in local.boundary_statements : s
      if s.Effect == "Allow" && anytrue(flatten([
        for r in flatten([s.Resource]) : [
          for name in ["arn:aws:s3:::hs-ssom-dev-shared-0000", "arn:aws:s3:::hs-ssom-dev-shared-0000/people/x"] :
          length(regexall("^${replace(r, "*", ".*")}$", name)) > 0
        ] if r != "*"
      ]))
      ]) == jsonencode([{
        Sid      = "DevSharedContent"
        Effect   = "Allow"
        Action   = ["s3:GetObject", "s3:PutObject", "s3:DeleteObject"]
        Resource = "arn:aws:s3:::hs-ssom-dev-shared-*/*"
    }])
    error_message = "The boundary's rights on the shared bucket are not the ones written out."
  }

  # Every CI role is denied the objects, whatever else it is given.
  assert {
    condition = alltrue(flatten([
      for role in values(local.ci_roles) : [
        for action in ["s3:GetObject", "s3:GetObjectVersion", "s3:PutObject", "s3:DeleteObject", "s3:DeleteObjectVersion"] :
        anytrue(flatten([
          for policy in role.policies : [
            for s in local.ci_policies[policy] :
            s.Effect == "Deny" && contains(flatten([s.Resource]), "arn:aws:s3:::hs-ssom-dev-shared-*/*") &&
            contains(flatten([s.Action]), action)
          ]
        ]))
      ]
    ]))
    error_message = "Every CI role must be denied shared content."
  }

  # CI: only the two statements about bucket settings reach it.
  assert {
    condition = toset(flatten([
      for policy, statements in local.ci_policies : [
        for s in statements : "${policy} ${s.Sid}"
        if s.Effect == "Allow" && anytrue(flatten([
          for r in flatten([s.Resource]) : [
            for name in ["arn:aws:s3:::hs-ssom-dev-shared-0000", "arn:aws:s3:::hs-ssom-dev-shared-0000/people/x"] :
            length(regexall("^${replace(r, "*", ".*")}$", name)) > 0
          ] if r != "*"
        ]))
      ]
    ])) == toset(["ci-dev-read ReadWebBucketSettings", "ci-deploy-edge ManageWebBucket"])
    error_message = "A CI statement reaches the shared bucket that should not."
  }

  assert {
    condition = jsonencode([
      for s in concat(local.ci_policies["ci-dev-read"], local.ci_policies["ci-deploy-edge"]) :
      [s.Action, s.Resource] if contains(["ReadWebBucketSettings", "ManageWebBucket"], s.Sid)
      ]) == jsonencode([
      [[
        "s3:GetBucket*", "s3:GetAccelerateConfiguration", "s3:GetEncryptionConfiguration",
        "s3:GetLifecycleConfiguration", "s3:GetReplicationConfiguration", "s3:ListBucket",
        ], [
        "arn:aws:s3:::hs-ssom-dev-web-*",
        "arn:aws:s3:::hs-ssom-dev-files-*",
        "arn:aws:s3:::hs-ssom-dev-shared-*",
        "arn:aws:s3:::hs-ssom-dev-analytics-*",
      ]],
      [[
        "s3:CreateBucket", "s3:DeleteBucket", "s3:DeleteBucketPolicy", "s3:PutBucket*",
        "s3:PutEncryptionConfiguration", "s3:PutLifecycleConfiguration",
        ], [
        "arn:aws:s3:::hs-ssom-dev-web-*",
        "arn:aws:s3:::hs-ssom-dev-files-*",
        "arn:aws:s3:::hs-ssom-dev-shared-*",
        "arn:aws:s3:::hs-ssom-dev-analytics-*",
      ]],
    ])
    error_message = "The rights on bucket settings are not the ones written out."
  }
}


# ADR 0032: production's shared bucket. Every right that matches it or an object in it is written
# out, with everything else that those statements reach, so that none can have grown.
run "prod_rights_on_the_shared_bucket" {
  command = plan

  module {
    source = "../modules/ci-access"
  }

  variables {
    environment      = "prod"
    project          = "hs-ssom"
    region           = "us-east-2"
    account_id       = "000000000000"
    state_bucket_arn = "arn:aws:s3:::hs-ssom-tfstate-0123456789"
  }

  # Functions: the objects, by a statement of their own, and never a list.
  assert {
    condition = jsonencode([
      for s in local.boundary_statements : s
      if s.Effect == "Allow" && anytrue(flatten([
        for r in flatten([s.Resource]) : [
          for name in ["arn:aws:s3:::hs-ssom-prod-shared-0000", "arn:aws:s3:::hs-ssom-prod-shared-0000/people/x"] :
          length(regexall("^${replace(r, "*", ".*")}$", name)) > 0
        ] if r != "*"
      ]))
      ]) == jsonencode([{
        Sid      = "ProdSharedContent"
        Effect   = "Allow"
        Action   = ["s3:GetObject", "s3:PutObject", "s3:DeleteObject"]
        Resource = "arn:aws:s3:::hs-ssom-prod-shared-*/*"
    }])
    error_message = "The boundary's rights on the shared bucket are not the ones written out."
  }

  # Every CI role is denied the objects, whatever else it is given.
  assert {
    condition = alltrue(flatten([
      for role in values(local.ci_roles) : [
        for action in ["s3:GetObject", "s3:GetObjectVersion", "s3:PutObject", "s3:DeleteObject", "s3:DeleteObjectVersion"] :
        anytrue(flatten([
          for policy in role.policies : [
            for s in local.ci_policies[policy] :
            s.Effect == "Deny" && contains(flatten([s.Resource]), "arn:aws:s3:::hs-ssom-prod-shared-*/*") &&
            contains(flatten([s.Action]), action)
          ]
        ]))
      ]
    ]))
    error_message = "Every CI role must be denied shared content."
  }

  # CI: only the two statements about bucket settings reach it.
  assert {
    condition = toset(flatten([
      for policy, statements in local.ci_policies : [
        for s in statements : "${policy} ${s.Sid}"
        if s.Effect == "Allow" && anytrue(flatten([
          for r in flatten([s.Resource]) : [
            for name in ["arn:aws:s3:::hs-ssom-prod-shared-0000", "arn:aws:s3:::hs-ssom-prod-shared-0000/people/x"] :
            length(regexall("^${replace(r, "*", ".*")}$", name)) > 0
          ] if r != "*"
        ]))
      ]
    ])) == toset(["ci-prod-read ReadWebBucketSettings", "ci-prod-deploy-edge ManageWebBucket"])
    error_message = "A CI statement reaches the shared bucket that should not."
  }

  assert {
    condition = jsonencode([
      for s in concat(local.ci_policies["ci-prod-read"], local.ci_policies["ci-prod-deploy-edge"]) :
      [s.Action, s.Resource] if contains(["ReadWebBucketSettings", "ManageWebBucket"], s.Sid)
      ]) == jsonencode([
      [[
        "s3:GetBucket*", "s3:GetAccelerateConfiguration", "s3:GetEncryptionConfiguration",
        "s3:GetLifecycleConfiguration", "s3:GetReplicationConfiguration", "s3:ListBucket",
        ], [
        "arn:aws:s3:::hs-ssom-prod-web-*",
        "arn:aws:s3:::hs-ssom-prod-files-*",
        "arn:aws:s3:::hs-ssom-prod-shared-*",
        "arn:aws:s3:::hs-ssom-prod-recovery-*",
      ]],
      [[
        "s3:CreateBucket", "s3:DeleteBucket", "s3:DeleteBucketPolicy", "s3:PutBucket*",
        "s3:PutEncryptionConfiguration", "s3:PutLifecycleConfiguration",
        ], [
        "arn:aws:s3:::hs-ssom-prod-web-*",
        "arn:aws:s3:::hs-ssom-prod-files-*",
        "arn:aws:s3:::hs-ssom-prod-shared-*",
        "arn:aws:s3:::hs-ssom-prod-recovery-*",
      ]],
    ])
    error_message = "The rights on bucket settings are not the ones written out."
  }
}


run "dev_has_no_recovery_bucket_rights" {
  command = plan

  module {
    source = "../modules/ci-access"
  }

  variables {
    environment      = "dev"
    project          = "hs-ssom"
    region           = "us-east-2"
    account_id       = "000000000000"
    state_bucket_arn = "arn:aws:s3:::hs-ssom-tfstate-0123456789"
  }

  assert {
    condition     = !strcontains(jsonencode([local.ci_policy_documents, local.boundary_statements]), "recovery")
    error_message = "Dev's rules must not change for production's recovery bucket."
  }
}

# Contracts/access.md "Production's roles": what production keeps can only be added, never
# replaced or deleted, except "live.json". The whole list of statements is written out, so
# that nothing wider, and no right to delete, can be added beside them.
run "prod_roles_may_only_add_plans_and_bundles" {
  command = plan

  module {
    source = "../modules/ci-access"
  }

  variables {
    environment      = "prod"
    project          = "hs-ssom"
    region           = "us-east-2"
    account_id       = "000000000000"
    state_bucket_arn = "arn:aws:s3:::hs-ssom-tfstate-0123456789"
  }

  assert {
    condition = jsonencode({
      for role in ["ci-prod-plan", "ci-prod-deploy"] : role => flatten([
        for policy in local.ci_roles[role].policies : [
          for s in local.ci_policies[policy] : s
          if s.Effect == "Allow" && anytrue([
            for r in flatten([s.Resource]) : strcontains(r, "/plans/") || strcontains(r, "/builds/")
          ])
        ]
      ])
      }) == jsonencode({
      "ci-prod-deploy" = [
        {
          Sid      = "ReadSavedPlans"
          Effect   = "Allow"
          Action   = ["s3:GetObject"]
          Resource = "arn:aws:s3:::hs-ssom-tfstate-0123456789/plans/prod/*"
        },
        {
          Sid       = "SaveApplyOutput"
          Effect    = "Allow"
          Action    = ["s3:PutObject"]
          Resource  = "arn:aws:s3:::hs-ssom-tfstate-0123456789/plans/prod/*/apply.txt"
          Condition = { Null = { "s3:if-none-match" = "false" } }
        },
        {
          Sid      = "ReadTestedBundles"
          Effect   = "Allow"
          Action   = ["s3:GetObject"]
          Resource = "arn:aws:s3:::hs-ssom-tfstate-0123456789/builds/tested/*"
        },
        {
          Sid      = "ReadReleasedBundles"
          Effect   = "Allow"
          Action   = ["s3:GetObject"]
          Resource = "arn:aws:s3:::hs-ssom-tfstate-0123456789/builds/prod/*"
        },
        {
          Sid       = "KeepReleasedBundles"
          Effect    = "Allow"
          Action    = ["s3:PutObject"]
          Resource  = "arn:aws:s3:::hs-ssom-tfstate-0123456789/builds/prod/*.tar.gz"
          Condition = { Null = { "s3:if-none-match" = "false" } }
        },
        {
          Sid      = "WriteLiveRecord"
          Effect   = "Allow"
          Action   = ["s3:PutObject"]
          Resource = "arn:aws:s3:::hs-ssom-tfstate-0123456789/builds/prod/live.json"
        },
      ]
      "ci-prod-plan" = [
        {
          Sid      = "ReadSavedPlans"
          Effect   = "Allow"
          Action   = ["s3:GetObject"]
          Resource = "arn:aws:s3:::hs-ssom-tfstate-0123456789/plans/prod/*"
        },
        {
          Sid       = "SavePlans"
          Effect    = "Allow"
          Action    = ["s3:PutObject"]
          Resource  = "arn:aws:s3:::hs-ssom-tfstate-0123456789/plans/prod/*"
          Condition = { Null = { "s3:if-none-match" = "false" } }
        },
        {
          Sid      = "ReadBundles"
          Effect   = "Allow"
          Action   = ["s3:GetObject"]
          Resource = "arn:aws:s3:::hs-ssom-tfstate-0123456789/builds/*"
        },
      ]
    })
    error_message = "Production's rights on saved plans and bundles are not the ones written out."
  }
}

# The rights above are production's only: dev's on the same places stay as they were.
run "dev_documents_do_not_change_for_productions_bucket_rights" {
  command = plan

  module {
    source = "../modules/ci-access"
  }

  variables {
    environment      = "dev"
    project          = "hs-ssom"
    region           = "us-east-2"
    account_id       = "000000000000"
    state_bucket_arn = "arn:aws:s3:::hs-ssom-tfstate-0123456789"
  }

  assert {
    condition = jsonencode({
      for role in ["ci-pr-plan", "ci-main-plan", "ci-deploy"] : role => flatten([
        for policy in local.ci_roles[role].policies : [
          for s in local.ci_policies[policy] : s
          if s.Effect == "Allow" && anytrue([
            for r in flatten([s.Resource]) : strcontains(r, "/plans/") || strcontains(r, "/builds/")
          ])
        ]
      ])
      }) == jsonencode({
      "ci-deploy" = [
        {
          Sid      = "ReadSavedPlans"
          Effect   = "Allow"
          Action   = ["s3:GetObject"]
          Resource = "arn:aws:s3:::hs-ssom-tfstate-0123456789/plans/dev/*"
        },
        {
          Sid       = "KeepTestedBundles"
          Effect    = "Allow"
          Action    = ["s3:PutObject"]
          Resource  = "arn:aws:s3:::hs-ssom-tfstate-0123456789/builds/tested/*"
          Condition = { Null = { "s3:if-none-match" = "false" } }
        },
      ]
      "ci-main-plan" = [
        {
          Sid      = "SavePlansAndBundles"
          Effect   = "Allow"
          Action   = ["s3:GetObject", "s3:PutObject"]
          Resource = "arn:aws:s3:::hs-ssom-tfstate-0123456789/plans/dev/*"
        },
      ]
      "ci-pr-plan" = []
    })
    error_message = "Dev's rights on saved plans and bundles have changed."
  }
}

run "separation_check_covers_every_right_of_dev" {
  command = plan

  module {
    source = "../modules/ci-access"
  }

  variables {
    environment      = "dev"
    project          = "hs-ssom"
    region           = "us-east-2"
    account_id       = "000000000000"
    state_bucket_arn = "arn:aws:s3:::hs-ssom-tfstate-0123456789"
  }

  # Each resource that an Allow names, written without this environment's names. A pattern
  # between slashes is a regular expression, so the path's own slashes are captured.
  assert {
    condition = length(setsubtract(
      toset([
        for resource in flatten([
          for s in concat(flatten(values(local.ci_policies)), local.boundary_statements) :
          flatten([s.Resource]) if s.Effect == "Allow"
        ]) :
        replace(replace(replace(replace(replace(replace(
          resource,
          var.state_bucket_arn, "{state_bucket}"),
          var.account_id, "{account}"),
          "hs-ssom-${var.environment}", "{prefix}"),
          "hs_ssom_${var.environment}", "{glue_prefix}"),
          "/(/)${var.environment}(/)/", "$1{env}$2"),
        "/(role|policy)/hs-ssom-ci-[a-z0-9-]+$/", "$1/{ci_name}")
      ]),
      toset(keys(jsondecode(file("../../scripts/separation-actions.json")).resources)),
    )) == 0
    error_message = "scripts/separation-actions.json lacks a resource that an Allow names: ${join(" ", setsubtract(
      toset([
        for resource in flatten([
          for s in concat(flatten(values(local.ci_policies)), local.boundary_statements) :
          flatten([s.Resource]) if s.Effect == "Allow"
        ]) :
        replace(replace(replace(replace(replace(replace(
          resource,
          var.state_bucket_arn, "{state_bucket}"),
          var.account_id, "{account}"),
          "hs-ssom-${var.environment}", "{prefix}"),
          "hs_ssom_${var.environment}", "{glue_prefix}"),
          "/(/)${var.environment}(/)/", "$1{env}$2"),
        "/(role|policy)/hs-ssom-ci-[a-z0-9-]+$/", "$1/{ci_name}")
      ]),
      toset(keys(jsondecode(file("../../scripts/separation-actions.json")).resources)),
    ))}"
  }

  # Every action that a CI role is allowed on the five things in the fence. A statement for
  # "*" creates and lists as well, which no fence can limit (contracts/access.md).
  assert {
    condition = alltrue([
      for thing, pattern in {
        api          = { resource = "arn:aws:apigateway:us-east-2::/apis/*", action = "^apigateway:" }
        user_pool    = { resource = "arn:aws:cognito-idp:us-east-2:000000000000:userpool/*", action = "^cognito-idp:" }
        distribution = { resource = "arn:aws:cloudfront::000000000000:distribution/*", action = "^cloudfront:" }
        } : length(setsubtract(
          toset(flatten([
            for s in flatten(values(local.ci_policies)) : [
              for a in flatten([s.Action]) : a if can(regex(pattern.action, a))
            ] if s.Effect == "Allow" && contains(flatten([s.Resource]), pattern.resource)
          ])),
          toset(jsondecode(file("../../scripts/separation-actions.json")).fence[thing]),
      )) == 0
    ])
    error_message = "scripts/separation-actions.json lacks an action on a thing in the fence."
  }

  assert {
    condition = alltrue([
      for thing, name in { access_control = "OriginAccessControl", header_policy = "ResponseHeadersPolicy" } :
      length(setsubtract(
        toset([
          for a in flatten([
            for s in flatten(values(local.ci_policies)) : flatten([s.Action]) if s.Effect == "Allow"
          ]) : a if strcontains(a, name) && !can(regex("^cloudfront:(Create|List)", a))
        ]),
        toset(jsondecode(file("../../scripts/separation-actions.json")).fence[thing]),
      )) == 0
    ])
    error_message = "scripts/separation-actions.json lacks an action on a CloudFront policy."
  }
}

run "separation_check_covers_every_right_of_prod" {
  command = plan

  module {
    source = "../modules/ci-access"
  }

  variables {
    environment      = "prod"
    project          = "hs-ssom"
    region           = "us-east-2"
    account_id       = "000000000000"
    state_bucket_arn = "arn:aws:s3:::hs-ssom-tfstate-0123456789"
  }

  # Each resource that an Allow names, written without this environment's names. A pattern
  # between slashes is a regular expression, so the path's own slashes are captured.
  assert {
    condition = length(setsubtract(
      toset([
        for resource in flatten([
          for s in concat(flatten(values(local.ci_policies)), local.boundary_statements) :
          flatten([s.Resource]) if s.Effect == "Allow"
        ]) :
        replace(replace(replace(replace(replace(replace(
          resource,
          var.state_bucket_arn, "{state_bucket}"),
          var.account_id, "{account}"),
          "hs-ssom-${var.environment}", "{prefix}"),
          "hs_ssom_${var.environment}", "{glue_prefix}"),
          "/(/)${var.environment}(/)/", "$1{env}$2"),
        "/(role|policy)/hs-ssom-ci-[a-z0-9-]+$/", "$1/{ci_name}")
      ]),
      toset(keys(jsondecode(file("../../scripts/separation-actions.json")).resources)),
    )) == 0
    error_message = "scripts/separation-actions.json lacks a resource that an Allow names: ${join(" ", setsubtract(
      toset([
        for resource in flatten([
          for s in concat(flatten(values(local.ci_policies)), local.boundary_statements) :
          flatten([s.Resource]) if s.Effect == "Allow"
        ]) :
        replace(replace(replace(replace(replace(replace(
          resource,
          var.state_bucket_arn, "{state_bucket}"),
          var.account_id, "{account}"),
          "hs-ssom-${var.environment}", "{prefix}"),
          "hs_ssom_${var.environment}", "{glue_prefix}"),
          "/(/)${var.environment}(/)/", "$1{env}$2"),
        "/(role|policy)/hs-ssom-ci-[a-z0-9-]+$/", "$1/{ci_name}")
      ]),
      toset(keys(jsondecode(file("../../scripts/separation-actions.json")).resources)),
    ))}"
  }

  # Every action that a CI role is allowed on the five things in the fence. A statement for
  # "*" creates and lists as well, which no fence can limit (contracts/access.md).
  assert {
    condition = alltrue([
      for thing, pattern in {
        api          = { resource = "arn:aws:apigateway:us-east-2::/apis/*", action = "^apigateway:" }
        user_pool    = { resource = "arn:aws:cognito-idp:us-east-2:000000000000:userpool/*", action = "^cognito-idp:" }
        distribution = { resource = "arn:aws:cloudfront::000000000000:distribution/*", action = "^cloudfront:" }
        } : length(setsubtract(
          toset(flatten([
            for s in flatten(values(local.ci_policies)) : [
              for a in flatten([s.Action]) : a if can(regex(pattern.action, a))
            ] if s.Effect == "Allow" && contains(flatten([s.Resource]), pattern.resource)
          ])),
          toset(jsondecode(file("../../scripts/separation-actions.json")).fence[thing]),
      )) == 0
    ])
    error_message = "scripts/separation-actions.json lacks an action on a thing in the fence."
  }

  assert {
    condition = alltrue([
      for thing, name in { access_control = "OriginAccessControl", header_policy = "ResponseHeadersPolicy" } :
      length(setsubtract(
        toset([
          for a in flatten([
            for s in flatten(values(local.ci_policies)) : flatten([s.Action]) if s.Effect == "Allow"
          ]) : a if strcontains(a, name) && !can(regex("^cloudfront:(Create|List)", a))
        ]),
        toset(jsondecode(file("../../scripts/separation-actions.json")).fence[thing]),
      )) == 0
    ])
    error_message = "scripts/separation-actions.json lacks an action on a CloudFront policy."
  }
}
