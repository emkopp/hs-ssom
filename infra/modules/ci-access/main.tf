# The rules for one environment's CI roles (docs/specs/014-production, research R2 and R4). This
# module makes text only, no resources: infra/bootstrap turns it into dev's roles and
# policies, so their addresses in the state are its own.
#
# A "permissions boundary" caps what a role can ever do, whatever policies it is given.
# CI can create the environment's roles only with this boundary attached.
#
# The AWS project's own policies and AWS's per-action rules are only proven by real runs (V1).

locals {
  # "Dev" or "Prod", for the names of statements.
  title = title(var.environment)

  # Production has no analytics, no test users, and no pull request role. Lists that
  # differ are filtered with "for ... if", which works where "? :" cannot.
  prod              = var.environment == "prod"
  other_environment = local.prod ? "dev" : "prod"

  env_prefix = "${var.project}-${var.environment}"
  ssm_path   = "parameter/${var.project}/${var.environment}"

  arn_region = "${var.region}:${var.account_id}"

  oidc_url = "token.actions.githubusercontent.com"
  oidc_arn = "arn:aws:iam::${var.account_id}:oidc-provider/${local.oidc_url}"

  boundary_name = "${local.env_prefix}-boundary"
  boundary_arn  = "arn:aws:iam::${var.account_id}:policy/${local.boundary_name}"
  # Named only to be denied: no CI role of one environment may change the other's.
  other_boundary_arn = "arn:aws:iam::${var.account_id}:policy/${var.project}-${local.other_environment}-boundary"

  role_arns       = "arn:aws:iam::${var.account_id}:role/${local.env_prefix}-*"
  ci_role_arns    = "arn:aws:iam::${var.account_id}:role/${var.project}-ci-*"
  ci_policy_arns  = "arn:aws:iam::${var.account_id}:policy/${var.project}-ci-*"
  web_bucket_arns = "arn:aws:s3:::${local.env_prefix}-web-*"
  # Course documents (docs/specs/005-course-management, ADR 0020).
  files_bucket_arns = "arn:aws:s3:::${local.env_prefix}-files-*"
  # Content shared between members (ADR 0032): treated as the files bucket is, but the
  # boundary never lets a function list it.
  shared_bucket_arns = "arn:aws:s3:::${local.env_prefix}-shared-*"
  # Production's restore exports and records (ADR 0028). Dev has no such bucket. Must match
  # the name in modules/data.
  recovery_bucket_arns = [for arn in ["arn:aws:s3:::${local.env_prefix}-recovery-*"] : arn if local.prod]
  table_arns           = "arn:aws:dynamodb:${local.arn_region}:table/${local.env_prefix}-*"

  # Daily analytics copies (docs/specs/009-daily-analytics-exports, ADR 0023). Only these two
  # tables are copied. Must match the names in modules/data and modules/analytics.
  exported_table_arns   = [for t in ["people", "courses"] : "arn:aws:dynamodb:${local.arn_region}:table/${local.env_prefix}-${t}"]
  analytics_bucket_arns = "arn:aws:s3:::${local.env_prefix}-analytics-*"
  # Glue names may not contain "-".
  analytics_database = "${replace(local.env_prefix, "-", "_")}_analytics"
  # Glue checks each action against the catalog, the database, and the table.
  analytics_catalog_arns = [
    "arn:aws:glue:${local.arn_region}:catalog",
    "arn:aws:glue:${local.arn_region}:database/${local.analytics_database}",
    "arn:aws:glue:${local.arn_region}:table/${local.analytics_database}/*",
  ]
  analytics_workgroup_arn = "arn:aws:athena:${local.arn_region}:workgroup/${local.env_prefix}-analytics"
  topic_arns              = "arn:aws:sns:${local.arn_region}:${local.env_prefix}-*"
  parameter_arns          = "arn:aws:ssm:${local.arn_region}:${local.ssm_path}/*"
  # Must match the names in modules/data.
  test_user_parameter_arns = [
    for number in ["1", "2"] :
    "arn:aws:ssm:${local.arn_region}:${local.ssm_path}/test-users/${number}"
  ]
  # The Amazon sign-in entries. Must match the names in modules/data.
  amazon_parameter_arns = [
    for name in ["client-id", "client-secret"] :
    "arn:aws:ssm:${local.arn_region}:${local.ssm_path}/amazon/${name}"
  ]
  function_arns     = "arn:aws:lambda:${local.arn_region}:function:${local.env_prefix}-*"
  alarm_arns        = "arn:aws:cloudwatch:${local.arn_region}:alarm:${local.env_prefix}-*"
  schedule_arns     = "arn:aws:scheduler:${local.arn_region}:schedule/default/${local.env_prefix}-*"
  user_pool_arns    = "arn:aws:cognito-idp:${local.arn_region}:userpool/*"
  distribution_arns = "arn:aws:cloudfront::${var.account_id}:distribution/*"
  cf_function_arns  = "arn:aws:cloudfront::${var.account_id}:function/${local.env_prefix}-*"

  log_group_arns = [
    "arn:aws:logs:${local.arn_region}:log-group:/aws/lambda/${local.env_prefix}-*",
    "arn:aws:logs:${local.arn_region}:log-group:/aws/apigateway/${local.env_prefix}-*",
  ]

  api_gateway_arns = [
    "arn:aws:apigateway:${var.region}::/apis",
    "arn:aws:apigateway:${var.region}::/apis/*",
    "arn:aws:apigateway:${var.region}::/tags/*",
  ]

  # The only certificates the project has (ADR 0017). Their IDs are random.
  certificate_arns = "arn:aws:acm:us-east-1:${var.account_id}:certificate/*"

  state_object      = "${var.state_bucket_arn}/envs/${var.environment}/terraform.tfstate"
  lock_object       = "${var.state_bucket_arn}/envs/${var.environment}/terraform.tfstate.tflock"
  bootstrap_objects = "${var.state_bucket_arn}/bootstrap/*"
  saved_plan_arns   = "${var.state_bucket_arn}/plans/${var.environment}/*"

  # Tested bundles that dev's release keeps, and the released ones that only production's
  # roles use (research R6).
  build_objects   = "${var.state_bucket_arn}/builds/*"
  tested_bundles  = "${var.state_bucket_arn}/builds/tested/*"
  release_bundles = "${var.state_bucket_arn}/builds/prod/*"
  live_record     = "${var.state_bucket_arn}/builds/prod/live.json"

  # What production keeps is added, never replaced (docs/specs/014-production,
  # contracts/access.md "Production's roles"). Only as "write if the name is free": without
  # the If-None-Match header the upload is not allowed, and with it S3 refuses to replace an
  # object. Nobody can then change a plan that the owner has read, or a released bundle.
  add_only = { Null = { "s3:if-none-match" = "false" } }

  # Bootstrap state that no role of this environment may touch. Pull requests read
  # "bootstrap/*" for their preview, so dev's list leaves that one out.
  denied_bootstrap_objects = concat(
    [for object in [local.bootstrap_objects] : object if local.prod],
    ["${var.state_bucket_arn}/bootstrap-prod/*"],
  )

  # Tags that the environment's provider puts on everything it creates.
  resource_tags = {
    StringEquals = {
      "aws:ResourceTag/project"     = var.project
      "aws:ResourceTag/environment" = var.environment
    }
  }
  request_tags = {
    StringEquals = {
      "aws:RequestTag/project"     = var.project
      "aws:RequestTag/environment" = var.environment
    }
  }

  # ---------------------------------------------------------------------------------------
  # The most any role that CI creates can ever do.
  # ---------------------------------------------------------------------------------------
  boundary_statements = concat(
    local.boundary_app_statements,
    [for statement in local.boundary_analytics_statements : statement if !local.prod],
    local.boundary_file_list_statements,
  )

  boundary_app_statements = [
    {
      Sid    = "OwnLogs"
      Effect = "Allow"
      Action = ["logs:CreateLogStream", "logs:PutLogEvents"]
      # ":*" covers the log streams inside the environment's log groups.
      Resource = "arn:aws:logs:${local.arn_region}:log-group:/aws/lambda/${local.env_prefix}-*:*"
    },
    {
      Sid    = "Tracing"
      Effect = "Allow"
      Action = ["xray:PutTraceSegments", "xray:PutTelemetryRecords"]
      # "*": X-Ray does not support limiting these actions to resources.
      Resource = "*"
    },
    {
      Sid      = "${local.title}TableItems"
      Effect   = "Allow"
      Action   = ["dynamodb:GetItem", "dynamodb:Query", "dynamodb:PutItem", "dynamodb:DeleteItem"]
      Resource = local.table_arns
    },
    {
      Sid      = "${local.title}CourseFiles"
      Effect   = "Allow"
      Action   = ["s3:GetObject", "s3:PutObject", "s3:DeleteObject"]
      Resource = "${local.files_bucket_arns}/*"
    },
    {
      Sid      = "${local.title}SharedContent"
      Effect   = "Allow"
      Action   = ["s3:GetObject", "s3:PutObject", "s3:DeleteObject"]
      Resource = "${local.shared_bucket_arns}/*"
    },
    {
      Sid      = "ScheduledInvoke"
      Effect   = "Allow"
      Action   = ["lambda:InvokeFunction"]
      Resource = local.function_arns
    },
    {
      # Finding, removing, and linking accounts for signing in with Amazon (ADR 0021).
      Sid    = "${local.title}Accounts"
      Effect = "Allow"
      Action = [
        "cognito-idp:AdminDeleteUser", "cognito-idp:AdminGetUser",
        "cognito-idp:AdminLinkProviderForUser", "cognito-idp:ListUsers",
      ]
      Resource  = local.user_pool_arns
      Condition = local.resource_tags
    },
  ]

  # The analytics job (ADR 0023): export two tables, write the exports, and register
  # complete ones in the catalog. It cannot read table items or the copies.
  boundary_analytics_statements = [
    {
      Sid      = "ExportPeopleAndCourses"
      Effect   = "Allow"
      Action   = ["dynamodb:ExportTableToPointInTime"]
      Resource = local.exported_table_arns
    },
    {
      Sid      = "ReadTheirExports"
      Effect   = "Allow"
      Action   = ["dynamodb:DescribeExport"]
      Resource = [for arn in local.exported_table_arns : "${arn}/export/*"]
    },
    {
      Sid    = "ListExports"
      Effect = "Allow"
      Action = ["dynamodb:ListExports"]
      # "*": a list call, which takes no resource. It returns export names and states.
      Resource = "*"
    },
    {
      # What DynamoDB needs from the caller to write an export into the bucket.
      Sid      = "WriteExports"
      Effect   = "Allow"
      Action   = ["s3:AbortMultipartUpload", "s3:PutObject", "s3:PutObjectAcl"]
      Resource = "${local.analytics_bucket_arns}/exports/*"
    },
    {
      Sid    = "AnalyticsPartitions"
      Effect = "Allow"
      Action = [
        "glue:BatchDeletePartition", "glue:CreatePartition", "glue:GetPartitions",
        "glue:GetTable", "glue:UpdatePartition",
      ]
      Resource = local.analytics_catalog_arns
    },
  ]

  boundary_file_list_statements = [
    {
      # For the function that deletes classes (docs/specs/013-class-cleanup).
      Sid       = "ListCourseFiles"
      Effect    = "Allow"
      Action    = ["s3:ListBucket"]
      Resource  = local.files_bucket_arns
      Condition = { StringLike = { "s3:prefix" = "files/*" } }
    },
  ]

  # ---------------------------------------------------------------------------------------
  # All CI roles: what a plan of the environment must read. Listed action by action, because
  # AWS's ReadOnlyAccess policy would also allow reading stored data.
  # ---------------------------------------------------------------------------------------
  read_statements = concat(
    local.read_app_statements,
    [for statement in local.read_analytics_statements : statement if !local.prod],
  )

  read_app_statements = [
    {
      Sid    = "ListStateBucket"
      Effect = "Allow"
      # Not limited by prefix: the S3 backend also lists workspace names. Names only.
      Action   = ["s3:ListBucket", "s3:GetBucketLocation"]
      Resource = var.state_bucket_arn
    },
    {
      Sid      = "Read${local.title}State"
      Effect   = "Allow"
      Action   = ["s3:GetObject"]
      Resource = local.state_object
    },
    {
      Sid    = "ReadWebBucketSettings"
      Effect = "Allow"
      # "GetBucket*" and the others read bucket settings, never objects.
      Action = [
        "s3:GetBucket*", "s3:GetAccelerateConfiguration", "s3:GetEncryptionConfiguration",
        "s3:GetLifecycleConfiguration", "s3:GetReplicationConfiguration", "s3:ListBucket",
      ]
      Resource = concat(
        [local.web_bucket_arns, local.files_bucket_arns, local.shared_bucket_arns],
        [for bucket in [local.analytics_bucket_arns] : bucket if !local.prod],
        local.recovery_bucket_arns,
      )
    },
    {
      Sid    = "ReadCloudFront"
      Effect = "Allow"
      Action = [
        "cloudfront:GetCachePolicy", "cloudfront:GetOriginAccessControl",
        "cloudfront:GetOriginAccessControlConfig", "cloudfront:GetOriginRequestPolicy",
        "cloudfront:GetResponseHeadersPolicy", "cloudfront:ListCachePolicies",
        "cloudfront:ListOriginRequestPolicies", "cloudfront:ListResponseHeadersPolicies",
      ]
      # "*": list calls take no resource, and the IDs of policies and access controls are
      # random. Production's own are fenced off by ID (research R4).
      Resource = "*"
    },
    {
      Sid    = "ReadDistributions"
      Effect = "Allow"
      Action = [
        "cloudfront:GetDistribution", "cloudfront:GetDistributionConfig",
        "cloudfront:ListTagsForResource",
      ]
      # IDs are random, so the tags say which distribution is this environment's.
      Resource  = local.distribution_arns
      Condition = local.resource_tags
    },
    {
      Sid    = "ReadEdgeFunction"
      Effect = "Allow"
      Action = [
        "cloudfront:DescribeFunction", "cloudfront:GetFunction",
        "cloudfront:ListTagsForResource",
      ]
      Resource = local.cf_function_arns
    },
    {
      Sid    = "ListCertificates"
      Effect = "Allow"
      Action = ["acm:ListCertificates"]
      # "*": a list call, which takes no resource. It returns names and settings.
      Resource = "*"
    },
    {
      Sid    = "ReadCertificates"
      Effect = "Allow"
      # Reads only. A certificate is public; its private key never leaves AWS.
      Action = [
        "acm:DescribeCertificate", "acm:GetCertificate", "acm:ListTagsForCertificate",
      ]
      Resource = local.certificate_arns
      # IDs are random, and one that does not exist yet would hide the whole policy text
      # from the owner, so the tags say which certificate is this environment's.
      Condition = local.resource_tags
    },
    {
      Sid    = "ReadTopics"
      Effect = "Allow"
      Action = [
        "sns:GetSubscriptionAttributes", "sns:GetTopicAttributes",
        "sns:ListSubscriptionsByTopic", "sns:ListTagsForResource",
      ]
      Resource = local.topic_arns
    },
    {
      Sid    = "ReadTableSettings"
      Effect = "Allow"
      Action = [
        "dynamodb:DescribeContinuousBackups", "dynamodb:DescribeContributorInsights",
        "dynamodb:DescribeKinesisStreamingDestination", "dynamodb:DescribeTable",
        "dynamodb:DescribeTimeToLive", "dynamodb:GetResourcePolicy",
        "dynamodb:ListTagsOfResource",
      ]
      Resource = local.table_arns
    },
    {
      Sid    = local.prod ? "ReadParameters" : "ReadTestParameters"
      Effect = "Allow"
      # The values are encrypted. Plan roles can decrypt only the test-user and Amazon
      # sign-in entries (below).
      Action   = ["ssm:GetParameter", "ssm:GetParameters", "ssm:ListTagsForResource"]
      Resource = local.parameter_arns
    },
    {
      Sid    = "ListParameters"
      Effect = "Allow"
      Action = ["ssm:DescribeParameters"]
      # "*": a list call. It returns names and settings, never values.
      Resource = "*"
    },
    {
      Sid    = "ReadFunctions"
      Effect = "Allow"
      Action = [
        "lambda:GetFunction", "lambda:GetFunctionCodeSigningConfig",
        "lambda:GetFunctionConcurrency", "lambda:GetFunctionConfiguration", "lambda:GetPolicy",
        "lambda:GetRuntimeManagementConfig", "lambda:ListTags", "lambda:ListVersionsByFunction",
      ]
      Resource = local.function_arns
    },
    {
      Sid    = "Read${local.title}Roles"
      Effect = "Allow"
      Action = [
        "iam:GetRole", "iam:GetRolePolicy", "iam:ListAttachedRolePolicies",
        "iam:ListInstanceProfilesForRole", "iam:ListRolePolicies", "iam:ListRoleTags",
      ]
      Resource = local.role_arns
    },
    {
      Sid      = "ReadBoundary"
      Effect   = "Allow"
      Action   = ["iam:GetPolicy", "iam:GetPolicyVersion"]
      Resource = local.boundary_arn
    },
    {
      Sid    = "ReadHttpApis"
      Effect = "Allow"
      Action = ["apigateway:GET"]
      # API IDs are random, so this covers every HTTP API in the Region.
      Resource = local.api_gateway_arns
    },
    {
      Sid    = "ReadUserPools"
      Effect = "Allow"
      Action = [
        "cognito-idp:DescribeManagedLoginBranding",
        "cognito-idp:DescribeManagedLoginBrandingByClient", "cognito-idp:DescribeUserPool",
        "cognito-idp:DescribeUserPoolClient", "cognito-idp:GetUserPoolMfaConfig",
        "cognito-idp:ListTagsForResource", "cognito-idp:ListUserPoolClients",
        # The sign-in provider's settings include the secret Amazon gave (ADR 0021).
        "cognito-idp:DescribeIdentityProvider", "cognito-idp:ListIdentityProviders",
      ]
      # Pool IDs are random, so the tags say which pool is this environment's. These read
      # settings, not users.
      Resource  = local.user_pool_arns
      Condition = local.resource_tags
    },
    {
      Sid    = "ReadUserPoolDomain"
      Effect = "Allow"
      Action = ["cognito-idp:DescribeUserPoolDomain"]
      # "*": this action does not support limiting to a resource.
      Resource = "*"
    },
    {
      Sid    = "ListLogSettings"
      Effect = "Allow"
      Action = [
        "logs:DescribeLogGroups", "logs:DescribeResourcePolicies", "logs:GetLogDelivery",
        "logs:ListLogDeliveries",
      ]
      # "*": list and log-delivery calls that take no resource. No log contents.
      Resource = "*"
    },
    {
      Sid      = "ReadLogGroupTags"
      Effect   = "Allow"
      Action   = ["logs:ListTagsForResource"]
      Resource = local.log_group_arns
    },
    {
      Sid      = "ReadAlarms"
      Effect   = "Allow"
      Action   = ["cloudwatch:DescribeAlarms", "cloudwatch:ListTagsForResource"]
      Resource = local.alarm_arns
    },
    {
      Sid      = "ReadSchedules"
      Effect   = "Allow"
      Action   = ["scheduler:GetSchedule"]
      Resource = local.schedule_arns
    },
  ]

  read_analytics_statements = [
    {
      # Table definitions only. Partitions and the copies themselves are denied below.
      Sid    = "ReadAnalyticsCatalog"
      Effect = "Allow"
      Action = [
        "glue:GetDatabase", "glue:GetPartitionIndexes", "glue:GetTable", "glue:GetTags",
      ]
      Resource = local.analytics_catalog_arns
    },
    {
      # Settings and saved query text. Running queries and reading results are denied below.
      Sid    = "ReadAnalyticsWorkgroup"
      Effect = "Allow"
      Action = [
        "athena:GetNamedQuery", "athena:GetWorkGroup", "athena:ListTagsForResource",
      ]
      Resource = local.analytics_workgroup_arn
    },
  ]

  # ---------------------------------------------------------------------------------------
  # All CI roles: never read or change stored data. An explicit Deny beats any Allow.
  # ---------------------------------------------------------------------------------------
  no_user_data_statements = concat(local.no_stored_data_statements, local.no_recovery_object_statements)

  # CI manages the recovery bucket, but never touches what a restore puts in it. No function
  # may reach it either: the boundary does not name it.
  no_recovery_object_statements = [
    for bucket in local.recovery_bucket_arns : {
      Sid    = "NoRecoveryObjects"
      Effect = "Deny"
      Action = [
        "s3:DeleteObject", "s3:DeleteObjectVersion", "s3:GetObject", "s3:GetObjectVersion",
        "s3:PutObject",
      ]
      Resource = "${bucket}/*"
    }
  ]

  no_stored_data_statements = [
    {
      Sid    = "NoStoredData"
      Effect = "Deny"
      Action = [
        "cognito-idp:AdminCreateUser", "cognito-idp:AdminDeleteUser", "cognito-idp:AdminGetUser",
        "cognito-idp:AdminInitiateAuth", "cognito-idp:AdminLinkProviderForUser",
        "cognito-idp:AdminSetUserPassword", "cognito-idp:AdminUpdateUserAttributes",
        "cognito-idp:ListUsers",
        "cognito-idp:ListUsersInGroup", "dynamodb:BatchGetItem", "dynamodb:BatchWriteItem",
        "dynamodb:DeleteItem", "dynamodb:ExportTableToPointInTime", "dynamodb:GetItem",
        "dynamodb:GetRecords", "dynamodb:PartiQLDelete", "dynamodb:PartiQLInsert",
        "dynamodb:PartiQLSelect", "dynamodb:PartiQLUpdate", "dynamodb:PutItem",
        "dynamodb:Query", "dynamodb:Scan", "dynamodb:UpdateItem", "logs:FilterLogEvents",
        "logs:GetLogEvents", "logs:GetQueryResults", "logs:StartLiveTail", "logs:StartQuery",
        "secretsmanager:GetSecretValue",
        # Analytics copies (ADR 0023): no queries, no results, no new partitions.
        "athena:GetQueryResults", "athena:GetQueryResultsStream", "athena:StartQueryExecution",
        "glue:BatchCreatePartition", "glue:BatchUpdatePartition", "glue:CreatePartition",
        "glue:UpdatePartition",
      ]
      # "*": the denial applies everywhere.
      Resource = "*"
    },
    {
      # CI manages the analytics bucket, but never touches the copies or query results.
      Sid    = "NoAnalyticsCopies"
      Effect = "Deny"
      Action = [
        "s3:DeleteObject", "s3:DeleteObjectVersion", "s3:GetObject", "s3:GetObjectVersion",
        "s3:PutObject",
      ]
      Resource = "${local.analytics_bucket_arns}/*"
    },
    {
      # CI manages the files bucket, but never touches what members put in it.
      Sid    = "NoCourseFiles"
      Effect = "Deny"
      Action = [
        "s3:DeleteObject", "s3:DeleteObjectVersion", "s3:GetObject", "s3:GetObjectVersion",
        "s3:PutObject",
      ]
      Resource = "${local.files_bucket_arns}/*"
    },
    {
      # The same for shared content.
      Sid    = "NoSharedContent"
      Effect = "Deny"
      Action = [
        "s3:DeleteObject", "s3:DeleteObjectVersion", "s3:GetObject", "s3:GetObjectVersion",
        "s3:PutObject",
      ]
      Resource = "${local.shared_bucket_arns}/*"
    },
    {
      Sid    = "NoRoleSwitching"
      Effect = "Deny"
      # A role that CI creates could name a CI role as trusted. Assuming it would escape
      # the denial above, so CI roles may not switch roles at all. (Signing in from
      # GitHub uses a different action and is not affected.)
      Action   = ["sts:AssumeRole"]
      Resource = "*"
    },
    {
      # Another root's state: production's rules and IDs are in it (FR-014).
      Sid    = "NoOtherBootstrapState"
      Effect = "Deny"
      Action = [
        "s3:DeleteObject", "s3:DeleteObjectVersion", "s3:GetObject", "s3:GetObjectVersion",
        "s3:PutObject",
      ]
      Resource = local.denied_bootstrap_objects
    },
  ]

  # Plan roles cannot decrypt anything except the two test-user entries (ADR 0014, dev only)
  # and the two Amazon sign-in entries (ADR 0021). The AWS provider decrypts every parameter it
  # reads, even one whose value it never keeps, so
  # without this exception every plan would fail once the entries exist. Code in a pull
  # request from this repository can therefore read the test users' passwords and the
  # secret Amazon gave.
  #
  # Parameter Store tells KMS which parameter it is decrypting ("encryption context").
  #
  # Plans may also decrypt the environment's functions' environment variables, which Lambda decrypts as
  # the caller with the function's ARN as context. Without this every plan saw them as
  # missing and every release rewrote them (ADR 0024). They hold no secrets (VI.2).
  #
  # The two conditions are combined with "and": decryption is denied unless it names one of
  # these parameters or one of those functions. Any other decryption, including one that names
  # neither, is still denied. This grants nothing: AWS's own "aws/ssm" and "aws/lambda" keys
  # already allow decryption through those services.
  no_decrypt_statements = [
    {
      Sid    = "NoDecryption"
      Effect = "Deny"
      Action = ["kms:Decrypt"]
      # "*": the denial applies to every key.
      Resource = "*"
      Condition = {
        StringNotEquals = {
          "kms:EncryptionContext:PARAMETER_ARN" = concat(
            [for arn in local.test_user_parameter_arns : arn if !local.prod],
            local.amazon_parameter_arns,
          )
        }
        StringNotLike = {
          "kms:EncryptionContext:aws:lambda:FunctionArn" = local.function_arns
        }
      }
    },
  ]

  # ---------------------------------------------------------------------------------------
  # Pull request role only: read what a bootstrap plan needs (ADR 0007).
  # ---------------------------------------------------------------------------------------
  bootstrap_read_statements = [
    {
      Sid      = "ReadBootstrapState"
      Effect   = "Allow"
      Action   = ["s3:GetObject"]
      Resource = local.bootstrap_objects
    },
    {
      # "GetBucket*" reads the state bucket's settings, never its objects.
      Sid    = "ReadStateBucketSettings"
      Effect = "Allow"
      Action = [
        "s3:GetBucket*", "s3:GetAccelerateConfiguration", "s3:GetEncryptionConfiguration",
        "s3:GetLifecycleConfiguration", "s3:GetReplicationConfiguration",
      ]
      Resource = var.state_bucket_arn
    },
    {
      Sid      = "ReadBudget"
      Effect   = "Allow"
      Action   = ["budgets:ListTagsForResource", "budgets:ViewBudget"]
      Resource = "arn:aws:budgets::${var.account_id}:budget/${var.project}-monthly"
    },
    {
      Sid      = "ReadOidcProvider"
      Effect   = "Allow"
      Action   = ["iam:GetOpenIDConnectProvider"]
      Resource = local.oidc_arn
    },
    {
      Sid    = "ReadCiRolesAndPolicies"
      Effect = "Allow"
      Action = [
        "iam:GetPolicy", "iam:GetPolicyVersion", "iam:GetRole", "iam:GetRolePolicy",
        "iam:ListAttachedRolePolicies", "iam:ListInstanceProfilesForRole",
        "iam:ListPolicyVersions", "iam:ListRolePolicies", "iam:ListRoleTags",
      ]
      # By exact name, so that nothing of production's CI, its fences included, can be
      # read (FR-014). The names are those this module gives, so no list is kept by hand.
      Resource = concat(local.own_role_arns, local.own_policy_arns, [local.boundary_arn])
    },
  ]

  # ---------------------------------------------------------------------------------------
  # Main-branch plan role only: save the plan for approval, and hold the lock.
  # ---------------------------------------------------------------------------------------
  main_plan_write_statements = [
    {
      Sid      = "SavePlansAndBundles"
      Effect   = "Allow"
      Action   = ["s3:GetObject", "s3:PutObject"]
      Resource = local.saved_plan_arns
    },
    {
      Sid      = "${local.title}StateLock"
      Effect   = "Allow"
      Action   = ["s3:DeleteObject", "s3:GetObject", "s3:PutObject"]
      Resource = local.lock_object
    },
  ]

  # ---------------------------------------------------------------------------------------
  # Production's plan role only: save the plan for approval, hold the lock, and read the
  # bundles.
  # ---------------------------------------------------------------------------------------
  prod_plan_write_statements = [
    {
      Sid      = "ReadSavedPlans"
      Effect   = "Allow"
      Action   = ["s3:GetObject"]
      Resource = local.saved_plan_arns
    },
    {
      Sid       = "SavePlans"
      Effect    = "Allow"
      Action    = ["s3:PutObject"]
      Resource  = local.saved_plan_arns
      Condition = local.add_only
    },
    {
      Sid      = "${local.title}StateLock"
      Effect   = "Allow"
      Action   = ["s3:DeleteObject", "s3:GetObject", "s3:PutObject"]
      Resource = local.lock_object
    },
    {
      Sid      = "ReadBundles"
      Effect   = "Allow"
      Action   = ["s3:GetObject"]
      Resource = local.build_objects
    },
  ]

  # ---------------------------------------------------------------------------------------
  # Deploy role only. Split into four policies to stay under AWS's size limit.
  # ---------------------------------------------------------------------------------------
  deploy_data_statements = concat(
    local.deploy_state_statements,
    [for statement in local.deploy_bundle_statements : statement if local.prod],
    [for statement in local.deploy_tested_bundle_statements : statement if !local.prod],
    local.deploy_service_statements,
  )

  deploy_state_statements = [
    {
      Sid      = "Write${local.title}State"
      Effect   = "Allow"
      Action   = ["s3:GetObject", "s3:PutObject"]
      Resource = local.state_object
    },
    {
      Sid      = "${local.title}StateLock"
      Effect   = "Allow"
      Action   = ["s3:DeleteObject", "s3:GetObject", "s3:PutObject"]
      Resource = local.lock_object
    },
    {
      Sid      = "ReadSavedPlans"
      Effect   = "Allow"
      Action   = ["s3:GetObject"]
      Resource = local.saved_plan_arns
    },
  ]

  # Dev's release keeps the bundle that its tests passed on (research R6).
  deploy_tested_bundle_statements = [
    {
      Sid      = "KeepTestedBundles"
      Effect   = "Allow"
      Action   = ["s3:PutObject"]
      Resource = local.tested_bundles
      # No right to delete.
      Condition = local.add_only
    },
  ]

  # Production's release keeps the output of its apply beside the plan, fetches what dev
  # tested, and keeps what it released. Nothing under "plans/" or "builds/" can be deleted.
  deploy_bundle_statements = [
    {
      Sid       = "SaveApplyOutput"
      Effect    = "Allow"
      Action    = ["s3:PutObject"]
      Resource  = "${local.saved_plan_arns}/apply.txt"
      Condition = local.add_only
    },
    {
      Sid      = "ReadTestedBundles"
      Effect   = "Allow"
      Action   = ["s3:GetObject"]
      Resource = local.tested_bundles
    },
    {
      Sid      = "ReadReleasedBundles"
      Effect   = "Allow"
      Action   = ["s3:GetObject"]
      Resource = local.release_bundles
    },
    {
      Sid       = "KeepReleasedBundles"
      Effect    = "Allow"
      Action    = ["s3:PutObject"]
      Resource  = "${local.release_bundles}.tar.gz"
      Condition = local.add_only
    },
    {
      # The record of what production runs now. Each release replaces it.
      Sid      = "WriteLiveRecord"
      Effect   = "Allow"
      Action   = ["s3:PutObject"]
      Resource = local.live_record
    },
  ]

  deploy_service_statements = [
    {
      Sid    = "ManageTables"
      Effect = "Allow"
      Action = [
        "dynamodb:CreateTable", "dynamodb:DeleteTable", "dynamodb:TagResource",
        "dynamodb:UntagResource", "dynamodb:UpdateContinuousBackups", "dynamodb:UpdateTable",
        "dynamodb:UpdateTimeToLive",
      ]
      Resource = local.table_arns
    },
    {
      Sid    = local.prod ? "ManageParameters" : "ManageTestParameters"
      Effect = "Allow"
      Action = [
        "ssm:AddTagsToResource", "ssm:DeleteParameter", "ssm:PutParameter",
        "ssm:RemoveTagsFromResource",
      ]
      Resource = local.parameter_arns
    },
    {
      Sid    = "ManageTopics"
      Effect = "Allow"
      Action = [
        "sns:CreateTopic", "sns:DeleteTopic", "sns:SetTopicAttributes", "sns:Subscribe",
        "sns:TagResource", "sns:UntagResource",
      ]
      Resource = local.topic_arns
    },
    {
      Sid    = "Unsubscribe"
      Effect = "Allow"
      Action = ["sns:Unsubscribe"]
      # AWS lists the topic as this action's resource.
      Resource = local.topic_arns
    },
    {
      Sid    = "ManageLogGroups"
      Effect = "Allow"
      Action = [
        "logs:CreateLogGroup", "logs:DeleteLogGroup", "logs:DeleteRetentionPolicy",
        "logs:PutRetentionPolicy", "logs:TagResource", "logs:UntagResource",
      ]
      Resource = local.log_group_arns
    },
    {
      Sid    = "ApiAccessLogDelivery"
      Effect = "Allow"
      Action = [
        "logs:CreateLogDelivery", "logs:DeleteLogDelivery", "logs:PutResourcePolicy",
        "logs:UpdateLogDelivery",
      ]
      # "*": API Gateway access logging needs these, and they take no resource.
      Resource = "*"
    },
    {
      Sid    = "ManageAlarms"
      Effect = "Allow"
      Action = [
        "cloudwatch:DeleteAlarms", "cloudwatch:PutMetricAlarm", "cloudwatch:TagResource",
        "cloudwatch:UntagResource",
      ]
      Resource = local.alarm_arns
    },
    {
      Sid      = "ManageSchedules"
      Effect   = "Allow"
      Action   = ["scheduler:CreateSchedule", "scheduler:DeleteSchedule", "scheduler:UpdateSchedule"]
      Resource = local.schedule_arns
    },
  ]

  deploy_edge_statements = [
    {
      # "PutBucket*" covers the many bucket settings, on the environment's web, files, and
      # shared buckets, dev's analytics bucket, and production's recovery bucket.
      Sid    = "ManageWebBucket"
      Effect = "Allow"
      Action = [
        "s3:CreateBucket", "s3:DeleteBucket", "s3:DeleteBucketPolicy", "s3:PutBucket*",
        "s3:PutEncryptionConfiguration", "s3:PutLifecycleConfiguration",
      ]
      Resource = concat(
        [local.web_bucket_arns, local.files_bucket_arns, local.shared_bucket_arns],
        [for bucket in [local.analytics_bucket_arns] : bucket if !local.prod],
        local.recovery_bucket_arns,
      )
    },
    {
      Sid      = "PublishWebFiles"
      Effect   = "Allow"
      Action   = ["s3:DeleteObject", "s3:GetObject", "s3:PutObject"]
      Resource = "${local.web_bucket_arns}/*"
    },
    {
      Sid    = "CreateTaggedDistributionAndFunction"
      Effect = "Allow"
      Action = ["cloudfront:CreateDistribution", "cloudfront:CreateFunction"]
      # "*": AWS lists no resource for these actions, so a resource limit would deny
      # them. The required tags limit what can be created.
      Resource  = "*"
      Condition = local.request_tags
    },
    {
      Sid      = "TagNewDistribution"
      Effect   = "Allow"
      Action   = ["cloudfront:TagResource"]
      Resource = local.distribution_arns
      # Only a distribution that has no environment tag yet, and only with this
      # environment's tags, so another environment's distribution cannot be relabelled.
      Condition = {
        Null         = { "aws:ResourceTag/environment" = "true" }
        StringEquals = local.request_tags.StringEquals
      }
    },
    {
      Sid    = "Manage${local.title}Distribution"
      Effect = "Allow"
      Action = [
        "cloudfront:CreateInvalidation", "cloudfront:DeleteDistribution",
        "cloudfront:GetInvalidation", "cloudfront:TagResource", "cloudfront:UntagResource",
        "cloudfront:UpdateDistribution",
      ]
      Resource  = local.distribution_arns
      Condition = local.resource_tags
    },
    {
      Sid    = "ManageEdgeFunction"
      Effect = "Allow"
      Action = [
        "cloudfront:DeleteFunction", "cloudfront:PublishFunction", "cloudfront:TagResource",
        "cloudfront:UntagResource", "cloudfront:UpdateFunction",
      ]
      Resource = local.cf_function_arns
    },
    {
      Sid    = "ManageAccessControlAndHeaders"
      Effect = "Allow"
      Action = [
        "cloudfront:CreateOriginAccessControl", "cloudfront:CreateResponseHeadersPolicy",
        "cloudfront:DeleteOriginAccessControl", "cloudfront:DeleteResponseHeadersPolicy",
        "cloudfront:UpdateOriginAccessControl", "cloudfront:UpdateResponseHeadersPolicy",
      ]
      # "*": their IDs are random and they cannot be tagged.
      Resource = "*"
    },
    {
      Sid    = "ManageHttpApis"
      Effect = "Allow"
      Action = [
        "apigateway:DELETE", "apigateway:PATCH", "apigateway:POST", "apigateway:PUT",
        # Tagging is checked as its own action, in addition to POST, when a stage is created.
        "apigateway:TagResource", "apigateway:UntagResource",
      ]
      # API IDs are random, so this covers every HTTP API in the Region. Production's is
      # fenced off from dev's roles, and dev's from production's, by ID (research R4).
      Resource = local.api_gateway_arns
    },
    {
      Sid    = "CreateTaggedUserPool"
      Effect = "Allow"
      Action = ["cognito-idp:CreateUserPool"]
      # "*": the pool does not exist yet. The required tags limit what can be created.
      Resource  = "*"
      Condition = local.request_tags
    },
    {
      Sid    = "Manage${local.title}UserPool"
      Effect = "Allow"
      Action = [
        "cognito-idp:CreateManagedLoginBranding", "cognito-idp:CreateUserPoolClient",
        "cognito-idp:CreateUserPoolDomain", "cognito-idp:DeleteManagedLoginBranding",
        "cognito-idp:DeleteUserPool", "cognito-idp:DeleteUserPoolClient",
        "cognito-idp:DeleteUserPoolDomain", "cognito-idp:SetUserPoolMfaConfig",
        "cognito-idp:TagResource", "cognito-idp:UntagResource",
        "cognito-idp:UpdateManagedLoginBranding", "cognito-idp:UpdateUserPool",
        "cognito-idp:UpdateUserPoolClient", "cognito-idp:UpdateUserPoolDomain",
        # Signing in with Amazon: the provider, and the pool attribute it fills.
        "cognito-idp:AddCustomAttributes", "cognito-idp:CreateIdentityProvider",
        "cognito-idp:DeleteIdentityProvider", "cognito-idp:UpdateIdentityProvider",
      ]
      Resource  = local.user_pool_arns
      Condition = local.resource_tags
    },
  ]

  deploy_compute_statements = [
    {
      Sid    = "ManageFunctions"
      Effect = "Allow"
      Action = [
        "lambda:CreateFunction", "lambda:DeleteFunction", "lambda:DeleteFunctionConcurrency",
        "lambda:PublishVersion", "lambda:PutFunctionConcurrency", "lambda:RemovePermission",
        "lambda:TagResource", "lambda:UntagResource", "lambda:UpdateFunctionCode",
        "lambda:UpdateFunctionConfiguration",
      ]
      Resource = local.function_arns
    },
    {
      Sid      = "AllowOnlyThisProjectsCallers"
      Effect   = "Allow"
      Action   = ["lambda:AddPermission"]
      Resource = local.function_arns
      # A function can be opened only to these AWS services, never to the public.
      Condition = {
        StringEquals = {
          "lambda:Principal" = ["apigateway.amazonaws.com", "cognito-idp.amazonaws.com"]
        }
      }
    },
    {
      Sid    = "CreateAndPermitBoundedRoles"
      Effect = "Allow"
      Action = ["iam:CreateRole", "iam:DeleteRolePolicy", "iam:PutRolePolicy"]
      # Only the environment's roles, and only while they carry the boundary.
      Resource  = local.role_arns
      Condition = { StringEquals = { "iam:PermissionsBoundary" = local.boundary_arn } }
    },
    {
      Sid    = "Manage${local.title}Roles"
      Effect = "Allow"
      # AWS offers no boundary condition for these. A changed trust policy still cannot
      # give a role more than the boundary allows.
      Action = [
        "iam:DeleteRole", "iam:TagRole", "iam:UntagRole", "iam:UpdateAssumeRolePolicy",
        "iam:UpdateRole", "iam:UpdateRoleDescription",
      ]
      Resource = local.role_arns
    },
    {
      Sid      = "Pass${local.title}RolesToTheirServices"
      Effect   = "Allow"
      Action   = ["iam:PassRole"]
      Resource = local.role_arns
      Condition = {
        StringEquals = {
          "iam:PassedToService" = ["lambda.amazonaws.com", "scheduler.amazonaws.com"]
        }
      }
    },
    # The explicit denials below hold even if a later change adds a broader Allow.
    {
      Sid    = "NoManagedPoliciesOrBoundaryChanges"
      Effect = "Deny"
      Action = [
        "iam:AttachRolePolicy", "iam:DeleteRolePermissionsBoundary", "iam:DetachRolePolicy",
        "iam:PutRolePermissionsBoundary",
      ]
      Resource = "*"
    },
    {
      Sid    = "NoChangesToCiIdentity"
      Effect = "Deny"
      Action = [
        "iam:AddClientIDToOpenIDConnectProvider", "iam:CreateOpenIDConnectProvider",
        "iam:CreatePolicy", "iam:CreatePolicyVersion", "iam:CreateRole",
        "iam:DeleteOpenIDConnectProvider", "iam:DeletePolicy", "iam:DeletePolicyVersion",
        "iam:DeleteRole", "iam:DeleteRolePolicy", "iam:PassRole", "iam:PutRolePolicy",
        "iam:RemoveClientIDFromOpenIDConnectProvider", "iam:SetDefaultPolicyVersion",
        "iam:TagRole", "iam:UntagRole", "iam:UpdateAssumeRolePolicy",
        "iam:UpdateOpenIDConnectProviderThumbprint", "iam:UpdateRole",
        "iam:UpdateRoleDescription",
      ]
      Resource = [
        local.ci_role_arns, local.ci_policy_arns, local.boundary_arn, local.oidc_arn,
        local.other_boundary_arn,
      ]
    },
    {
      Sid      = "NoBudgetChanges"
      Effect   = "Deny"
      Action   = ["budgets:ModifyBudget"]
      Resource = "*"
    },
    {
      Sid    = "NoStateBucketChanges"
      Effect = "Deny"
      Action = [
        "s3:DeleteBucket", "s3:DeleteBucketPolicy", "s3:DeleteObjectVersion",
        "s3:PutBucket*", "s3:PutEncryptionConfiguration", "s3:PutLifecycleConfiguration",
      ]
      Resource = [var.state_bucket_arn, "${var.state_bucket_arn}/*"]
    },
    {
      Sid      = "NoBootstrapState"
      Effect   = "Deny"
      Action   = ["s3:DeleteObject", "s3:GetObject", "s3:PutObject"]
      Resource = local.bootstrap_objects
    },
  ]

  # The analytics catalog and workgroup (ADR 0023). Its own policy, so the other three stay
  # under AWS's size limit. The bucket is in "ManageWebBucket" above.
  deploy_analytics_statements = [
    {
      Sid    = "ManageAnalyticsCatalog"
      Effect = "Allow"
      Action = [
        "glue:CreateDatabase", "glue:CreateTable", "glue:DeleteDatabase", "glue:DeleteTable",
        "glue:TagResource", "glue:UntagResource", "glue:UpdateDatabase", "glue:UpdateTable",
      ]
      Resource = local.analytics_catalog_arns
    },
    {
      # Saved queries belong to the workgroup, so Athena checks them against it.
      Sid    = "ManageAnalyticsWorkgroup"
      Effect = "Allow"
      Action = [
        "athena:CreateNamedQuery", "athena:CreateWorkGroup", "athena:DeleteNamedQuery",
        "athena:DeleteWorkGroup", "athena:TagResource", "athena:UntagResource",
        "athena:UpdateNamedQuery", "athena:UpdateWorkGroup",
      ]
      Resource = local.analytics_workgroup_arn
    },
  ]

  # ---------------------------------------------------------------------------------------
  # Which role gets which policy, and who may use each role.
  # ---------------------------------------------------------------------------------------
  ci_policies = {
    for name, statements in merge(local.dev_policies, local.prod_policies) :
    name => statements if startswith(name, "ci-prod-") == local.prod
  }

  ci_roles = {
    for name, role in merge(local.dev_roles, local.prod_roles) :
    name => role if startswith(name, "ci-prod-") == local.prod
  }

  # The environment's own CI roles and policies, by exact name.
  own_role_arns = [
    for name in keys(local.ci_roles) : "arn:aws:iam::${var.account_id}:role/${var.project}-${name}"
  ]
  own_policy_arns = [
    for name in sort(distinct(flatten([for role in values(local.ci_roles) : role.policies]))) :
    "arn:aws:iam::${var.account_id}:policy/${var.project}-${name}"
  ]

  dev_policies = {
    "ci-dev-read"         = local.read_statements
    "ci-no-user-data"     = local.no_user_data_statements
    "ci-no-decrypt"       = local.no_decrypt_statements
    "ci-bootstrap-read"   = local.bootstrap_read_statements
    "ci-main-plan-write"  = local.main_plan_write_statements
    "ci-deploy-data"      = local.deploy_data_statements
    "ci-deploy-edge"      = local.deploy_edge_statements
    "ci-deploy-compute"   = local.deploy_compute_statements
    "ci-deploy-analytics" = local.deploy_analytics_statements
  }

  prod_policies = {
    "ci-prod-read"           = local.read_statements
    "ci-prod-no-user-data"   = local.no_user_data_statements
    "ci-prod-no-decrypt"     = local.no_decrypt_statements
    "ci-prod-plan-write"     = local.prod_plan_write_statements
    "ci-prod-deploy-data"    = local.deploy_data_statements
    "ci-prod-deploy-edge"    = local.deploy_edge_statements
    "ci-prod-deploy-compute" = local.deploy_compute_statements
  }

  dev_roles = {
    "ci-pr-plan" = {
      subject  = "${var.github_subject_prefix}:pull_request"
      policies = ["ci-dev-read", "ci-no-user-data", "ci-no-decrypt", "ci-bootstrap-read"]
    }
    "ci-main-plan" = {
      subject  = "${var.github_subject_prefix}:ref:refs/heads/main"
      policies = ["ci-dev-read", "ci-no-user-data", "ci-no-decrypt", "ci-main-plan-write"]
    }
    "ci-deploy" = {
      subject = "${var.github_subject_prefix}:environment:dev"
      policies = [
        "ci-dev-read", "ci-no-user-data", "ci-deploy-data", "ci-deploy-edge",
        "ci-deploy-compute", "ci-deploy-analytics",
      ]
    }
  }

  # Each trusts one GitHub environment by its exact name (research R3).
  prod_roles = {
    "ci-prod-plan" = {
      subject = "${var.github_subject_prefix}:environment:prod-plan"
      policies = [
        "ci-prod-read", "ci-prod-no-user-data", "ci-prod-no-decrypt", "ci-prod-plan-write",
      ]
    }
    "ci-prod-deploy" = {
      subject = "${var.github_subject_prefix}:environment:prod"
      policies = [
        "ci-prod-read", "ci-prod-no-user-data", "ci-prod-deploy-data", "ci-prod-deploy-edge",
        "ci-prod-deploy-compute",
      ]
    }
  }

  ci_policy_documents = {
    for name, statements in local.ci_policies :
    name => jsonencode({ Version = "2012-10-17", Statement = statements })
  }

  ci_trust_documents = {
    for name, role in local.ci_roles :
    name => jsonencode({
      Version = "2012-10-17"
      Statement = [{
        Effect    = "Allow"
        Principal = { Federated = local.oidc_arn }
        Action    = "sts:AssumeRoleWithWebIdentity"
        # Exact matches only. Both the audience and the subject must match.
        Condition = {
          StringEquals = {
            "${local.oidc_url}:aud" = "sts.amazonaws.com"
            "${local.oidc_url}:sub" = role.subject
          }
        }
      }]
    })
  }
}
