# Offline checks of the bootstrap rules: "tofu test" with stand-in AWS data. Every run
# uses "command = plan" and a mock provider, so nothing contacts AWS or is created.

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

mock_provider "random" {}

override_resource {
  target = random_id.state
  values = {
    hex = "0123456789"
  }
}

variables {
  alert_email           = "alerts@example.com"
  github_subject_prefix = "repo:example-owner@1/example-repo@2"
}

run "budget_measures_cost_before_credits" {
  command = plan

  assert {
    condition = (
      aws_budgets_budget.monthly.limit_amount == "5" &&
      aws_budgets_budget.monthly.limit_unit == "USD" &&
      aws_budgets_budget.monthly.time_unit == "MONTHLY"
    )
    error_message = "The budget must be USD 5 a month."
  }

  assert {
    condition = (
      aws_budgets_budget.monthly.cost_types[0].include_credit == false &&
      aws_budgets_budget.monthly.cost_types[0].include_refund == false
    )
    error_message = "Credits and refunds must be excluded."
  }

  assert {
    condition = toset([
      for n in aws_budgets_budget.monthly.notification : "${n.notification_type}:${n.threshold}"
    ]) == toset(["ACTUAL:100", "FORECASTED:100"])
    error_message = "Alerts must cover actual and forecast cost over 100 percent."
  }
}

run "trust_rules_name_one_exact_subject" {
  command = plan

  assert {
    condition = alltrue([
      for name, doc in module.ci_access.ci_trust_documents :
      join(",", keys(jsondecode(doc).Statement[0].Condition)) == "StringEquals" &&
      jsondecode(doc).Statement[0].Condition.StringEquals["token.actions.githubusercontent.com:aud"] == "sts.amazonaws.com" &&
      !strcontains(jsondecode(doc).Statement[0].Condition.StringEquals["token.actions.githubusercontent.com:sub"], "*")
    ])
    error_message = "Every trust rule must match the audience and subject exactly."
  }

  assert {
    condition = {
      for name, doc in module.ci_access.ci_trust_documents :
      name => jsondecode(doc).Statement[0].Condition.StringEquals["token.actions.githubusercontent.com:sub"]
      } == {
      "ci-pr-plan"   = "repo:example-owner@1/example-repo@2:pull_request"
      "ci-main-plan" = "repo:example-owner@1/example-repo@2:ref:refs/heads/main"
      "ci-deploy"    = "repo:example-owner@1/example-repo@2:environment:dev"
    }
    error_message = "Each role must trust only its own kind of job."
  }
}

run "policies_fit_aws_limits" {
  command = plan

  assert {
    condition     = alltrue([for doc in values(module.ci_access.ci_policy_documents) : length(doc) <= 6144])
    error_message = "A managed policy may be at most 6,144 characters."
  }

  assert {
    condition     = alltrue([for role in values(module.ci_access.ci_roles) : length(role.policies) <= 10])
    error_message = "A role may have at most 10 managed policies."
  }

  assert {
    condition     = toset(flatten([for role in values(module.ci_access.ci_roles) : role.policies])) == toset(keys(module.ci_access.ci_policies))
    error_message = "Every policy must be attached to a role, and every attachment must exist."
  }
}

run "no_role_can_use_a_whole_service" {
  command = plan

  assert {
    condition = alltrue(flatten([
      for statements in values(module.ci_access.ci_policies) : [
        for s in statements : [
          for a in flatten([s.Action]) : a != "*" && !endswith(a, ":*")
        ] if s.Effect == "Allow"
      ]
    ]))
    error_message = "No Allow may use \"*\" or \"service:*\" as an action."
  }
}

run "plan_roles_cannot_change_resources_or_decrypt" {
  command = plan

  # The pull request role may only read.
  assert {
    condition = alltrue(flatten([
      for policy in module.ci_access.ci_roles["ci-pr-plan"].policies : [
        for s in module.ci_access.ci_policies[policy] : [
          for a in flatten([s.Action]) :
          can(regex("^[a-z0-9-]+:(Get|List|Describe|View)", a)) || a == "apigateway:GET"
        ] if s.Effect == "Allow"
      ]
    ]))
    error_message = "The pull request role may only have read actions."
  }

  # The main plan role writes only saved plans and the lock file.
  assert {
    condition = toset(flatten([
      for s in module.ci_access.ci_policies["ci-main-plan-write"] : [s.Resource]
      ])) == toset([
      "arn:aws:s3:::hs-ssom-tfstate-0123456789/plans/dev/*",
      "arn:aws:s3:::hs-ssom-tfstate-0123456789/envs/dev/terraform.tfstate.tflock",
    ])
    error_message = "The main plan role may write only saved plans and the dev lock."
  }

  assert {
    condition = alltrue([
      for role in ["ci-pr-plan", "ci-main-plan"] : contains(module.ci_access.ci_roles[role].policies, "ci-no-decrypt")
    ]) && module.ci_access.ci_policies["ci-no-decrypt"][0].Effect == "Deny"
    error_message = "Plan roles must be denied decryption."
  }

  # The only exceptions: the AWS provider decrypts every parameter it reads, so a plan
  # must be able to decrypt the two test-user entries (ADR 0014) and the two entries for
  # signing in with Amazon (ADR 0021). Lambda decrypts a function's environment variables
  # as the caller, so a plan may also decrypt those of dev functions (ADR 0024). The whole
  # rule is compared, because any further condition would be combined with "and", which
  # would deny less.
  assert {
    condition = jsonencode(module.ci_access.ci_policies["ci-no-decrypt"]) == jsonencode([
      {
        Sid      = "NoDecryption"
        Effect   = "Deny"
        Action   = ["kms:Decrypt"]
        Resource = "*"
        Condition = {
          StringNotEquals = {
            "kms:EncryptionContext:PARAMETER_ARN" = [
              "arn:aws:ssm:us-east-2:000000000000:parameter/hs-ssom/dev/test-users/1",
              "arn:aws:ssm:us-east-2:000000000000:parameter/hs-ssom/dev/test-users/2",
              "arn:aws:ssm:us-east-2:000000000000:parameter/hs-ssom/dev/amazon/client-id",
              "arn:aws:ssm:us-east-2:000000000000:parameter/hs-ssom/dev/amazon/client-secret",
            ]
          }
          StringNotLike = {
            "kms:EncryptionContext:aws:lambda:FunctionArn" = "arn:aws:lambda:us-east-2:000000000000:function:hs-ssom-dev-*"
          }
        }
      },
    ])
    error_message = "Plan roles may decrypt only the test-user and Amazon entries and dev functions' variables."
  }

  # The exception comes from the deny rule only: no plan role is given a decrypt Allow.
  assert {
    condition = !anytrue(flatten([
      for role in ["ci-pr-plan", "ci-main-plan"] : [
        for policy in module.ci_access.ci_roles[role].policies : [
          for s in module.ci_access.ci_policies[policy] : [
            for a in flatten([s.Action]) : startswith(a, "kms:")
          ] if s.Effect == "Allow"
        ]
      ]
    ]))
    error_message = "Plan roles must not be allowed any KMS action."
  }

  assert {
    condition = alltrue([
      for role in values(module.ci_access.ci_roles) : contains(role.policies, "ci-no-user-data")
    ])
    error_message = "Every CI role must be denied stored data."
  }
}

run "no_ci_role_is_allowed_stored_data" {
  command = plan

  assert {
    condition = length(setintersection(
      toset(flatten([
        for statements in values(module.ci_access.ci_policies) : [
          for s in statements : flatten([s.Action]) if s.Effect == "Allow"
        ]
      ])),
      # The course files, analytics, and bootstrap state denials are limited to their own
      # objects, and are checked below and in ci_access.tftest.hcl.
      toset(flatten([
        for s in module.ci_access.ci_policies["ci-no-user-data"] : s.Action
        if !contains(["NoCourseFiles", "NoSharedContent", "NoAnalyticsCopies", "NoOtherBootstrapState"], s.Sid)
      ])),
    )) == 0
    error_message = "An Allow names an action that reads or writes stored data."
  }
}

# ADR 0020: functions may handle objects in dev's files bucket and nowhere else, and no CI
# role may. ADR 0023 adds writing exports to the analytics bucket.
run "course_files_are_for_functions_only" {
  command = plan

  assert {
    condition = alltrue([
      for s in module.ci_access.boundary_statements : contains([
        "${module.ci_access.arns.files_buckets}/*", "${module.ci_access.arns.analytics_bucket}/exports/*",
        "${module.ci_access.arns.shared_buckets}/*",
      ], s.Resource)
      if anytrue([for a in flatten([s.Action]) : startswith(a, "s3:") && a != "s3:ListBucket"])
    ])
    error_message = "The boundary reaches objects outside the files and shared buckets and analytics exports."
  }

  # Listing is only for finding the files of a class that is being deleted.
  assert {
    condition = [
      for s in module.ci_access.boundary_statements : [s.Action, s.Resource, s.Condition]
      if contains(flatten([s.Action]), "s3:ListBucket")
      ] == [
      [["s3:ListBucket"], module.ci_access.arns.files_buckets, { StringLike = { "s3:prefix" = "files/*" } }]
    ]
    error_message = "The boundary may list only course files, by their beginning."
  }

  assert {
    condition = alltrue([
      for role in values(module.ci_access.ci_roles) : anytrue(flatten([
        for policy in role.policies : [
          for s in module.ci_access.ci_policies[policy] :
          s.Effect == "Deny" && try(s.Resource == "${module.ci_access.arns.files_buckets}/*", false) &&
          contains(flatten([s.Action]), "s3:GetObject")
        ]
      ]))
    ])
    error_message = "Every CI role must be denied course files."
  }
}

# ADR 0032: the same for content shared between members, in a bucket of its own.
run "shared_content_is_for_functions_only" {
  command = plan

  assert {
    condition = [
      for s in module.ci_access.boundary_statements : [s.Effect, s.Action]
      if contains(flatten([s.Resource]), "${module.ci_access.arns.shared_buckets}/*")
    ] == [["Allow", ["s3:GetObject", "s3:PutObject", "s3:DeleteObject"]]]
    error_message = "The boundary must let a function read, write, and delete shared content, and no more."
  }

  assert {
    condition = alltrue([
      for role in values(module.ci_access.ci_roles) : alltrue([
        for action in ["s3:GetObject", "s3:GetObjectVersion", "s3:PutObject", "s3:DeleteObject", "s3:DeleteObjectVersion"] :
        anytrue(flatten([
          for policy in role.policies : [
            for s in module.ci_access.ci_policies[policy] :
            s.Effect == "Deny" && try(s.Resource == "${module.ci_access.arns.shared_buckets}/*", false) &&
            contains(flatten([s.Action]), action)
          ]
        ]))
      ])
    ])
    error_message = "Every CI role must be denied shared content."
  }
}

run "no_ci_role_can_switch_to_another_role" {
  command = plan

  assert {
    condition = alltrue([
      for role in values(module.ci_access.ci_roles) : anytrue(flatten([
        for policy in role.policies : [
          for s in module.ci_access.ci_policies[policy] :
          s.Effect == "Deny" && contains(flatten([s.Action]), "sts:AssumeRole") && try(s.Resource == "*", false)
        ]
      ]))
    ])
    error_message = "Every CI role must be denied sts:AssumeRole."
  }
}

run "deploy_creates_roles_only_inside_the_boundary" {
  command = plan

  # Each statement that can create a role or give it permissions requires the boundary.
  assert {
    condition = alltrue([
      for s in module.ci_access.ci_policies["ci-deploy-compute"] :
      try(s.Condition.StringEquals["iam:PermissionsBoundary"], "") == module.ci_access.arns.boundary
      if s.Effect == "Allow" && length(setintersection(
        toset(flatten([s.Action])),
        toset(["iam:CreateRole", "iam:PutRolePolicy", "iam:AttachRolePolicy"]),
      )) > 0
    ])
    error_message = "Creating a role or granting it permissions must require the boundary."
  }

  assert {
    condition = alltrue([
      for s in module.ci_access.ci_policies["ci-deploy-compute"] :
      s.Resource == module.ci_access.arns.roles && can(s.Condition.StringEquals["iam:PassedToService"])
      if s.Effect == "Allow" && contains(flatten([s.Action]), "iam:PassRole")
    ])
    error_message = "PassRole must be limited to dev roles and named services."
  }

  # The boundary itself allows only what the app's functions need.
  assert {
    condition = toset(flatten([for s in module.ci_access.boundary_statements : s.Action])) == toset([
      "logs:CreateLogStream", "logs:PutLogEvents", "xray:PutTraceSegments",
      "xray:PutTelemetryRecords", "dynamodb:GetItem", "dynamodb:Query", "dynamodb:PutItem",
      "dynamodb:DeleteItem", "lambda:InvokeFunction", "s3:GetObject", "s3:PutObject",
      "s3:DeleteObject", "s3:ListBucket", "cognito-idp:ListUsers", "cognito-idp:AdminGetUser",
      "cognito-idp:AdminDeleteUser", "cognito-idp:AdminLinkProviderForUser",
      "dynamodb:ExportTableToPointInTime", "dynamodb:DescribeExport", "dynamodb:ListExports",
      "s3:AbortMultipartUpload", "s3:PutObjectAcl", "glue:BatchDeletePartition",
      "glue:CreatePartition", "glue:GetPartitions", "glue:GetTable", "glue:UpdatePartition",
    ])
    error_message = "The boundary allows something unexpected."
  }

  # No dev-scoped pattern can match a CI role, a CI policy, or the state bucket.
  assert {
    condition = (
      !startswith("arn:aws:iam::000000000000:role/hs-ssom-ci-deploy", trimsuffix(module.ci_access.arns.roles, "*")) &&
      !startswith(local.state_bucket_arn, trimsuffix(module.ci_access.arns.web_buckets, "*"))
    )
    error_message = "A dev pattern reaches CI roles or state storage."
  }
}

# Found by the first release: AWS's service authorization reference lists no resource for
# these create actions, so a resource limit would deny them. The required tags limit them.
run "deploy_can_create_tagged_cloudfront_resources" {
  command = plan

  assert {
    condition = alltrue([
      for action in ["cloudfront:CreateDistribution", "cloudfront:CreateFunction"] : anytrue([
        for s in module.ci_access.ci_policies["ci-deploy-edge"] :
        s.Effect == "Allow" && try(s.Resource == "*", false) &&
        try(s.Condition.StringEquals["aws:RequestTag/project"], "") == "hs-ssom" &&
        try(s.Condition.StringEquals["aws:RequestTag/environment"], "") == "dev"
        if contains(flatten([s.Action]), action)
      ])
    ])
    error_message = "Creating a distribution or function must use \"*\" and require dev's tags."
  }

  # The provider tags the function as it creates it, which needs its own permission.
  assert {
    condition = anytrue([
      for s in module.ci_access.ci_policies["ci-deploy-edge"] :
      s.Effect == "Allow" && try(s.Resource == module.ci_access.arns.edge_functions, false)
      if contains(flatten([s.Action]), "cloudfront:TagResource")
    ])
    error_message = "The deploy role must be able to tag dev's edge function."
  }
}

# Schedules cannot be tagged; only schedule groups can.
run "no_tag_grants_on_schedules" {
  command = plan

  assert {
    condition = !anytrue(flatten([
      for statements in values(module.ci_access.ci_policies) : [
        for s in statements : [
          for a in flatten([s.Action]) :
          contains(["scheduler:TagResource", "scheduler:ListTagsForResource"], a)
        ]
      ]
    ]))
    error_message = "These actions do not apply to schedules."
  }
}

# ADR 0023: only the analytics job copies data, only from the people and courses tables, and
# no CI role can read the copies, query them, or add to them.
run "analytics_copies_are_for_the_job_only" {
  command = plan

  assert {
    condition = alltrue([
      for s in module.ci_access.boundary_statements : toset(flatten([s.Resource])) == toset([
        "arn:aws:dynamodb:us-east-2:000000000000:table/hs-ssom-dev-people",
        "arn:aws:dynamodb:us-east-2:000000000000:table/hs-ssom-dev-courses",
      ])
      if contains(flatten([s.Action]), "dynamodb:ExportTableToPointInTime")
    ])
    error_message = "The boundary may export only the people and courses tables."
  }

  # The checks above would pass with no such statements, so check they exist.
  assert {
    condition = alltrue([
      for action in ["dynamodb:ExportTableToPointInTime", "glue:CreatePartition"] : anytrue([
        for s in module.ci_access.boundary_statements : contains(flatten([s.Action]), action)
      ])
    ])
    error_message = "The boundary must let the analytics job export and add partitions."
  }

  assert {
    condition = alltrue([
      for s in module.ci_access.boundary_statements : toset(flatten([s.Resource])) == toset([
        "arn:aws:glue:us-east-2:000000000000:catalog",
        "arn:aws:glue:us-east-2:000000000000:database/hs_ssom_dev_analytics",
        "arn:aws:glue:us-east-2:000000000000:table/hs_ssom_dev_analytics/*",
      ])
      if anytrue([for a in flatten([s.Action]) : startswith(a, "glue:")])
    ])
    error_message = "The boundary's catalog actions must be limited to the analytics database."
  }

  # Every CI role is denied the copies and query results.
  assert {
    condition = alltrue([
      for role in values(module.ci_access.ci_roles) : anytrue(flatten([
        for policy in role.policies : [
          for s in module.ci_access.ci_policies[policy] :
          s.Effect == "Deny" && try(s.Resource == "${module.ci_access.arns.analytics_bucket}/*", false) &&
          contains(flatten([s.Action]), "s3:GetObject") &&
          contains(flatten([s.Action]), "s3:PutObject")
        ]
      ]))
    ])
    error_message = "Every CI role must be denied the analytics copies."
  }

  # Every CI role is denied exporting, querying, and adding partitions, everywhere.
  assert {
    condition = alltrue([
      for role in values(module.ci_access.ci_roles) : alltrue([
        for action in [
          "dynamodb:ExportTableToPointInTime", "athena:StartQueryExecution",
          "athena:GetQueryResults", "glue:CreatePartition", "glue:BatchCreatePartition",
          ] : anytrue(flatten([
            for policy in role.policies : [
              for s in module.ci_access.ci_policies[policy] :
              s.Effect == "Deny" && try(s.Resource == "*", false) &&
              contains(flatten([s.Action]), action)
            ]
        ]))
      ])
    ])
    error_message = "Every CI role must be denied exports, queries, and new partitions."
  }

  # Only the deploy role may change the catalog and workgroup.
  assert {
    condition = alltrue([
      for name, role in module.ci_access.ci_roles :
      contains(role.policies, "ci-deploy-analytics") == (name == "ci-deploy")
    ])
    error_message = "Only the deploy role may manage the analytics catalog and workgroup."
  }
}

run "wildcard_subjects_are_refused" {
  command = plan

  variables {
    github_subject_prefix = "repo:example-owner/*"
  }

  expect_failures = [var.github_subject_prefix]
}

# ADR 0017: one certificate, for dev's name, in the only Region CloudFront accepts.
run "certificate_is_for_dev_only" {
  command = plan

  assert {
    condition = (
      aws_acm_certificate.dev.domain_name == "dev.hs-ssom.org" &&
      aws_acm_certificate.dev.validation_method == "DNS" &&
      aws_acm_certificate.dev.region == "us-east-1"
    )
    error_message = "The certificate must be for dev.hs-ssom.org, proven by DNS, in us-east-1."
  }
}

# Dev's plans look the certificate up. Only the owner can request, change, or delete one.
run "ci_roles_only_read_certificates" {
  command = plan

  assert {
    condition = alltrue([
      for role in values(module.ci_access.ci_roles) : toset(flatten([
        for policy in role.policies : [
          for s in module.ci_access.ci_policies[policy] : [
            for a in flatten([s.Action]) : a if startswith(a, "acm:")
          ] if s.Effect == "Allow"
        ]
        ])) == toset([
        "acm:DescribeCertificate", "acm:GetCertificate", "acm:ListCertificates",
        "acm:ListTagsForCertificate",
      ])
    ])
    error_message = "Every CI role must have exactly these certificate read actions."
  }

  # Only the list call may name every resource.
  assert {
    condition = alltrue(flatten([
      for statements in values(module.ci_access.ci_policies) : [
        for s in statements : (
          flatten([s.Action]) == ["acm:ListCertificates"] ?
          flatten([s.Resource]) == ["*"] :
          flatten([s.Resource]) == ["arn:aws:acm:us-east-1:000000000000:certificate/*"]
        ) if s.Effect == "Allow" && anytrue([for a in flatten([s.Action]) : startswith(a, "acm:")])
      ]
    ]))
    error_message = "Certificate reads must be limited to certificates in us-east-1."
  }

  # Dev's certificate carries the tags that the reads require.
  assert {
    condition     = try(aws_acm_certificate.dev.tags["environment"], "") == "dev"
    error_message = "Dev's certificate must be tagged environment = dev."
  }
}

# ADR 0021: the account function finds, removes, and links accounts, in dev's user pool
# and no other.
run "functions_reach_only_dev_accounts" {
  command = plan

  assert {
    condition = alltrue([
      for s in module.ci_access.boundary_statements :
      s.Resource == module.ci_access.arns.user_pools &&
      try(s.Condition.StringEquals["aws:ResourceTag/project"], "") == "hs-ssom" &&
      try(s.Condition.StringEquals["aws:ResourceTag/environment"], "") == "dev"
      if anytrue([for a in flatten([s.Action]) : startswith(a, "cognito-idp:")])
    ])
    error_message = "The boundary's account actions must be limited to dev's user pool."
  }

  # No CI role is allowed to link accounts, and every one is denied it.
  assert {
    condition = alltrue([
      for role in values(module.ci_access.ci_roles) : anytrue(flatten([
        for policy in role.policies : [
          for s in module.ci_access.ci_policies[policy] :
          s.Effect == "Deny" && try(s.Resource == "*", false) &&
          contains(flatten([s.Action]), "cognito-idp:AdminLinkProviderForUser")
        ]
      ]))
    ])
    error_message = "Every CI role must be denied linking accounts."
  }
}

# ADR 0021: CI sets up the Amazon sign-in provider and the attribute it fills.
run "ci_manages_the_sign_in_provider" {
  command = plan

  assert {
    condition = alltrue([
      for role in values(module.ci_access.ci_roles) : length(setsubtract(
        toset(["cognito-idp:DescribeIdentityProvider", "cognito-idp:ListIdentityProviders"]),
        toset(flatten([
          for policy in role.policies : [
            for s in module.ci_access.ci_policies[policy] : flatten([s.Action]) if s.Effect == "Allow"
          ]
        ])),
      )) == 0
    ])
    error_message = "Every CI role must be able to read the sign-in provider."
  }

  assert {
    condition = alltrue([
      for action in [
        "cognito-idp:AddCustomAttributes", "cognito-idp:CreateIdentityProvider",
        "cognito-idp:DeleteIdentityProvider", "cognito-idp:UpdateIdentityProvider",
        ] : anytrue([
          for s in module.ci_access.ci_policies["ci-deploy-edge"] :
          s.Effect == "Allow" && try(s.Resource == module.ci_access.arns.user_pools, false) &&
          try(s.Condition.StringEquals["aws:ResourceTag/environment"], "") == "dev"
          if contains(flatten([s.Action]), action)
      ])
    ])
    error_message = "The deploy role must manage the provider on dev's pool only."
  }

  # Only the deploy role may change it.
  assert {
    condition = alltrue(flatten([
      for role in ["ci-pr-plan", "ci-main-plan"] : [
        for policy in module.ci_access.ci_roles[role].policies : [
          for s in module.ci_access.ci_policies[policy] : [
            for a in flatten([s.Action]) :
            !can(regex("^cognito-idp:(Add|Create|Delete|Update)", a))
          ] if s.Effect == "Allow"
        ]
      ]
    ]))
    error_message = "Plan roles must not change user pools."
  }
}

# docs/specs/014-production, research R6: dev's release keeps each tested bundle for 180 days.
# Released bundles under builds/prod/ never expire.
run "tested_bundles_expire_and_released_ones_do_not" {
  command = plan

  assert {
    condition = [
      for rule in aws_s3_bucket_lifecycle_configuration.state.rule : [
        rule.status, rule.expiration[0].days,
        rule.noncurrent_version_expiration[0].noncurrent_days,
      ]
      if try(rule.filter[0].prefix, "") == "builds/tested/"
    ] == [["Enabled", 180, 1]]
    error_message = "Tested bundles must expire after 180 days, and old versions 1 day after."
  }

  # No rule that expires current files may cover builds/prod/, a rule for all files included.
  assert {
    condition = alltrue([
      for rule in aws_s3_bucket_lifecycle_configuration.state.rule : (
        length(rule.expiration) == 0 ||
        !startswith("builds/prod/", try(coalesce(rule.filter[0].prefix, ""), ""))
      )
    ])
    error_message = "Released bundles must not expire."
  }
}
