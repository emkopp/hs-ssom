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
# These policies cover every resource the walking skeleton will create. The AWS project's
# own policies and AWS's per-action rules are only proven by real runs (V1). CI cannot
# change this file's resources: the owner applies later changes (II.5).
#
# A "permissions boundary" caps what a role can ever do, whatever policies it is given.
# CI can create dev roles only with this boundary attached.

locals {
  env_prefix = "${local.project}-dev"
  ssm_path   = "parameter/${local.project}/dev"

  arn_region = "${local.region}:${local.account_id}"

  oidc_url = "token.actions.githubusercontent.com"
  oidc_arn = "arn:aws:iam::${local.account_id}:oidc-provider/${local.oidc_url}"

  boundary_name = "${local.env_prefix}-boundary"
  boundary_arn  = "arn:aws:iam::${local.account_id}:policy/${local.boundary_name}"

  dev_role_arns   = "arn:aws:iam::${local.account_id}:role/${local.env_prefix}-*"
  ci_role_arns    = "arn:aws:iam::${local.account_id}:role/${local.project}-ci-*"
  ci_policy_arns  = "arn:aws:iam::${local.account_id}:policy/${local.project}-ci-*"
  web_bucket_arns = "arn:aws:s3:::${local.env_prefix}-web-*"
  # Course documents (specs/005-course-management, ADR 0020).
  files_bucket_arns = "arn:aws:s3:::${local.env_prefix}-files-*"
  table_arns        = "arn:aws:dynamodb:${local.arn_region}:table/${local.env_prefix}-*"

  # Daily analytics copies (specs/009-daily-analytics-exports, ADR 0023). Only these two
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
  distribution_arns = "arn:aws:cloudfront::${local.account_id}:distribution/*"
  cf_function_arns  = "arn:aws:cloudfront::${local.account_id}:function/${local.env_prefix}-*"

  log_group_arns = [
    "arn:aws:logs:${local.arn_region}:log-group:/aws/lambda/${local.env_prefix}-*",
    "arn:aws:logs:${local.arn_region}:log-group:/aws/apigateway/${local.env_prefix}-*",
  ]

  api_gateway_arns = [
    "arn:aws:apigateway:${local.region}::/apis",
    "arn:aws:apigateway:${local.region}::/apis/*",
    "arn:aws:apigateway:${local.region}::/tags/*",
  ]

  # The only certificates the project has (ADR 0017). Their IDs are random.
  certificate_arns = "arn:aws:acm:us-east-1:${local.account_id}:certificate/*"

  dev_state_object  = "${local.state_bucket_arn}/envs/dev/terraform.tfstate"
  dev_lock_object   = "${local.state_bucket_arn}/envs/dev/terraform.tfstate.tflock"
  bootstrap_objects = "${local.state_bucket_arn}/bootstrap/*"
  saved_plan_arns   = "${local.state_bucket_arn}/plans/dev/*"

  # Tags that the dev provider puts on everything it creates.
  dev_resource_tags = {
    StringEquals = {
      "aws:ResourceTag/project"     = local.project
      "aws:ResourceTag/environment" = "dev"
    }
  }
  dev_request_tags = {
    StringEquals = {
      "aws:RequestTag/project"     = local.project
      "aws:RequestTag/environment" = "dev"
    }
  }

  # ---------------------------------------------------------------------------------------
  # The most any role that CI creates can ever do.
  # ---------------------------------------------------------------------------------------
  boundary_statements = [
    {
      Sid    = "OwnLogs"
      Effect = "Allow"
      Action = ["logs:CreateLogStream", "logs:PutLogEvents"]
      # ":*" covers the log streams inside this project's dev log groups.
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
      Sid      = "DevTableItems"
      Effect   = "Allow"
      Action   = ["dynamodb:GetItem", "dynamodb:Query", "dynamodb:PutItem", "dynamodb:DeleteItem"]
      Resource = local.table_arns
    },
    {
      Sid      = "DevCourseFiles"
      Effect   = "Allow"
      Action   = ["s3:GetObject", "s3:PutObject", "s3:DeleteObject"]
      Resource = "${local.files_bucket_arns}/*"
    },
    {
      Sid      = "ScheduledInvoke"
      Effect   = "Allow"
      Action   = ["lambda:InvokeFunction"]
      Resource = local.function_arns
    },
    {
      # Finding, removing, and linking accounts for signing in with Amazon (ADR 0021).
      Sid    = "DevAccounts"
      Effect = "Allow"
      Action = [
        "cognito-idp:AdminDeleteUser", "cognito-idp:AdminGetUser",
        "cognito-idp:AdminLinkProviderForUser", "cognito-idp:ListUsers",
      ]
      Resource  = local.user_pool_arns
      Condition = local.dev_resource_tags
    },
    # The analytics job (ADR 0023): export two tables, write the exports, and register
    # complete ones in the catalog. It cannot read table items or the copies.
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
    {
      # For the function that deletes classes (specs/013-class-cleanup).
      Sid       = "ListCourseFiles"
      Effect    = "Allow"
      Action    = ["s3:ListBucket"]
      Resource  = local.files_bucket_arns
      Condition = { StringLike = { "s3:prefix" = "files/*" } }
    },
  ]

  # ---------------------------------------------------------------------------------------
  # All CI roles: what a dev plan must read. Listed action by action, because AWS's
  # ReadOnlyAccess policy would also allow reading stored data.
  # ---------------------------------------------------------------------------------------
  dev_read_statements = [
    {
      Sid    = "ListStateBucket"
      Effect = "Allow"
      # Not limited by prefix: the S3 backend also lists workspace names. Names only.
      Action   = ["s3:ListBucket", "s3:GetBucketLocation"]
      Resource = local.state_bucket_arn
    },
    {
      Sid      = "ReadDevState"
      Effect   = "Allow"
      Action   = ["s3:GetObject"]
      Resource = local.dev_state_object
    },
    {
      Sid    = "ReadWebBucketSettings"
      Effect = "Allow"
      # "GetBucket*" and the others read bucket settings, never objects.
      Action = [
        "s3:GetBucket*", "s3:GetAccelerateConfiguration", "s3:GetEncryptionConfiguration",
        "s3:GetLifecycleConfiguration", "s3:GetReplicationConfiguration", "s3:ListBucket",
      ]
      Resource = [local.web_bucket_arns, local.files_bucket_arns, local.analytics_bucket_arns]
    },
    {
      Sid    = "ReadCloudFront"
      Effect = "Allow"
      Action = [
        "cloudfront:DescribeFunction", "cloudfront:GetCachePolicy", "cloudfront:GetDistribution",
        "cloudfront:GetDistributionConfig", "cloudfront:GetFunction",
        "cloudfront:GetOriginAccessControl", "cloudfront:GetOriginAccessControlConfig",
        "cloudfront:GetOriginRequestPolicy", "cloudfront:GetResponseHeadersPolicy",
        "cloudfront:ListCachePolicies", "cloudfront:ListOriginRequestPolicies",
        "cloudfront:ListResponseHeadersPolicies", "cloudfront:ListTagsForResource",
      ]
      # "*": CloudFront IDs are random, and several of these actions are list calls.
      Resource = "*"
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
      Sid    = "ReadTestParameters"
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
      Sid    = "ReadDevRoles"
      Effect = "Allow"
      Action = [
        "iam:GetRole", "iam:GetRolePolicy", "iam:ListAttachedRolePolicies",
        "iam:ListInstanceProfilesForRole", "iam:ListRolePolicies", "iam:ListRoleTags",
      ]
      Resource = local.dev_role_arns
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
      # Pool IDs are random. These read settings, not users.
      Resource = local.user_pool_arns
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
  no_user_data_statements = [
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
      Sid    = "NoRoleSwitching"
      Effect = "Deny"
      # A role that CI creates could name a CI role as trusted. Assuming it would escape
      # the denial above, so CI roles may not switch roles at all. (Signing in from
      # GitHub uses a different action and is not affected.)
      Action   = ["sts:AssumeRole"]
      Resource = "*"
    },
  ]

  # Plan roles cannot decrypt anything except the two test-user entries (ADR 0014) and the
  # two Amazon sign-in entries (ADR 0021). The AWS provider decrypts every parameter it reads, even one whose value it never keeps, so
  # without this exception every plan would fail once the entries exist. Code in a pull
  # request from this repository can therefore read the test users' passwords and the
  # secret Amazon gave.
  #
  # Parameter Store tells KMS which parameter it is decrypting ("encryption context").
  #
  # Plans may also decrypt dev functions' environment variables, which Lambda decrypts as
  # the caller with the function's ARN as context. Without this every plan saw them as
  # missing and every release rewrote them (ADR 0024). They hold no secrets (VI.2).
  #
  # The two conditions are combined with "and": decryption is denied unless it names one of
  # these parameters or a dev function. Any other decryption, including one that names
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
            local.test_user_parameter_arns, local.amazon_parameter_arns,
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
      Resource = local.state_bucket_arn
    },
    {
      Sid      = "ReadBudget"
      Effect   = "Allow"
      Action   = ["budgets:ListTagsForResource", "budgets:ViewBudget"]
      Resource = "arn:aws:budgets::${local.account_id}:budget/${local.project}-monthly"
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
      Resource = [local.ci_role_arns, local.ci_policy_arns, local.boundary_arn]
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
      Sid      = "DevStateLock"
      Effect   = "Allow"
      Action   = ["s3:DeleteObject", "s3:GetObject", "s3:PutObject"]
      Resource = local.dev_lock_object
    },
  ]

  # ---------------------------------------------------------------------------------------
  # Deploy role only. Split into four policies to stay under AWS's size limit.
  # ---------------------------------------------------------------------------------------
  deploy_data_statements = [
    {
      Sid      = "WriteDevState"
      Effect   = "Allow"
      Action   = ["s3:GetObject", "s3:PutObject"]
      Resource = local.dev_state_object
    },
    {
      Sid      = "DevStateLock"
      Effect   = "Allow"
      Action   = ["s3:DeleteObject", "s3:GetObject", "s3:PutObject"]
      Resource = local.dev_lock_object
    },
    {
      Sid      = "ReadSavedPlans"
      Effect   = "Allow"
      Action   = ["s3:GetObject"]
      Resource = local.saved_plan_arns
    },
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
      Sid    = "ManageTestParameters"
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
      # "*": SNS does not support limiting this action to a topic.
      Resource = "*"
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
      # "PutBucket*" covers the many bucket settings, on dev's web, files, and analytics
      # buckets only.
      Sid    = "ManageWebBucket"
      Effect = "Allow"
      Action = [
        "s3:CreateBucket", "s3:DeleteBucket", "s3:DeleteBucketPolicy", "s3:PutBucket*",
        "s3:PutEncryptionConfiguration", "s3:PutLifecycleConfiguration",
      ]
      Resource = [local.web_bucket_arns, local.files_bucket_arns, local.analytics_bucket_arns]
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
      Condition = local.dev_request_tags
    },
    {
      Sid      = "TagNewDistribution"
      Effect   = "Allow"
      Action   = ["cloudfront:TagResource"]
      Resource = local.distribution_arns
      # Only a distribution that has no environment tag yet, and only with dev's tags, so
      # another environment's distribution cannot be relabelled as dev.
      Condition = {
        Null         = { "aws:ResourceTag/environment" = "true" }
        StringEquals = local.dev_request_tags.StringEquals
      }
    },
    {
      Sid    = "ManageDevDistribution"
      Effect = "Allow"
      Action = [
        "cloudfront:CreateInvalidation", "cloudfront:DeleteDistribution",
        "cloudfront:GetInvalidation", "cloudfront:TagResource", "cloudfront:UntagResource",
        "cloudfront:UpdateDistribution",
      ]
      Resource  = local.distribution_arns
      Condition = local.dev_resource_tags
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
      # API IDs are random, so this covers every HTTP API in the Region. Revisit before
      # prod shares this account.
      Resource = local.api_gateway_arns
    },
    {
      Sid    = "CreateTaggedUserPool"
      Effect = "Allow"
      Action = ["cognito-idp:CreateUserPool"]
      # "*": the pool does not exist yet. The required tags limit what can be created.
      Resource  = "*"
      Condition = local.dev_request_tags
    },
    {
      Sid    = "ManageDevUserPool"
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
      Condition = local.dev_resource_tags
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
      # Only dev roles, and only while they carry the boundary.
      Resource  = local.dev_role_arns
      Condition = { StringEquals = { "iam:PermissionsBoundary" = local.boundary_arn } }
    },
    {
      Sid    = "ManageDevRoles"
      Effect = "Allow"
      # AWS offers no boundary condition for these. A changed trust policy still cannot
      # give a role more than the boundary allows.
      Action = [
        "iam:DeleteRole", "iam:TagRole", "iam:UntagRole", "iam:UpdateAssumeRolePolicy",
        "iam:UpdateRole", "iam:UpdateRoleDescription",
      ]
      Resource = local.dev_role_arns
    },
    {
      Sid      = "PassDevRolesToTheirServices"
      Effect   = "Allow"
      Action   = ["iam:PassRole"]
      Resource = local.dev_role_arns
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
      Resource = [local.ci_role_arns, local.ci_policy_arns, local.boundary_arn, local.oidc_arn]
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
      Resource = [local.state_bucket_arn, "${local.state_bucket_arn}/*"]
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
    "ci-dev-read"         = local.dev_read_statements
    "ci-no-user-data"     = local.no_user_data_statements
    "ci-no-decrypt"       = local.no_decrypt_statements
    "ci-bootstrap-read"   = local.bootstrap_read_statements
    "ci-main-plan-write"  = local.main_plan_write_statements
    "ci-deploy-data"      = local.deploy_data_statements
    "ci-deploy-edge"      = local.deploy_edge_statements
    "ci-deploy-compute"   = local.deploy_compute_statements
    "ci-deploy-analytics" = local.deploy_analytics_statements
  }

  ci_roles = {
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

  ci_attachments = merge([
    for role_name, role in local.ci_roles : {
      for policy_name in role.policies :
      "${role_name}/${policy_name}" => { role = role_name, policy = policy_name }
    }
  ]...)
}

# AWS checks GitHub's certificate against trusted authorities, so no thumbprint is given.
resource "aws_iam_openid_connect_provider" "github" {
  url            = "https://${local.oidc_url}"
  client_id_list = ["sts.amazonaws.com"]

  depends_on = [aws_budgets_budget.monthly]
}

resource "aws_iam_policy" "boundary" {
  name        = local.boundary_name
  description = "The most that any role created by CI for dev can do"
  policy      = jsonencode({ Version = "2012-10-17", Statement = local.boundary_statements })

  depends_on = [aws_budgets_budget.monthly]
}

resource "aws_iam_policy" "ci" {
  for_each = local.ci_policy_documents

  name   = "${local.project}-${each.key}"
  policy = each.value

  depends_on = [aws_budgets_budget.monthly]
}

resource "aws_iam_role" "ci" {
  for_each = local.ci_trust_documents

  name                 = "${local.project}-${each.key}"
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
