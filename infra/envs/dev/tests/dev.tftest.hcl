# Offline checks that dev stays as it was when production's settings were added to the shared
# modules (docs/specs/014-production): "tofu test" with stand-in AWS data, as for production.

mock_provider "aws" {
  mock_data "aws_caller_identity" {
    defaults = {
      account_id = "000000000000"
    }
  }

  mock_data "aws_region" {
    defaults = {
      region = "us-east-2"
    }
  }

  mock_data "aws_acm_certificate" {
    defaults = {
      arn = "arn:aws:acm:us-east-1:000000000000:certificate/stand-in"
    }
  }

  mock_data "aws_ssm_parameter" {
    defaults = {
      value = "stand-in"
    }
  }

  # Well-formed stand-ins, because other resources check an ARN's shape.
  mock_resource "aws_lambda_function" {
    defaults = {
      arn        = "arn:aws:lambda:us-east-2:000000000000:function:stand-in"
      invoke_arn = "arn:aws:apigateway:us-east-2:lambda:path/stand-in"
    }
  }

  mock_resource "aws_apigatewayv2_api" {
    defaults = {
      execution_arn = "arn:aws:execute-api:us-east-2:000000000000:standin"
      api_endpoint  = "https://standin.execute-api.us-east-2.amazonaws.com"
    }
  }

  mock_resource "aws_cognito_user_pool" {
    defaults = {
      arn = "arn:aws:cognito-idp:us-east-2:000000000000:userpool/us-east-2_standin"
    }
  }

  mock_resource "aws_cloudfront_function" {
    defaults = {
      arn = "arn:aws:cloudfront::000000000000:function/stand-in"
    }
  }

  mock_resource "aws_cloudwatch_log_group" {
    defaults = {
      arn = "arn:aws:logs:us-east-2:000000000000:log-group:stand-in"
    }
  }

  mock_resource "aws_dynamodb_table" {
    defaults = {
      arn = "arn:aws:dynamodb:us-east-2:000000000000:table/stand-in"
    }
  }

  mock_resource "aws_s3_bucket" {
    defaults = {
      arn = "arn:aws:s3:::stand-in"
    }
  }

  mock_resource "aws_iam_role" {
    defaults = {
      arn = "arn:aws:iam::000000000000:role/stand-in"
    }
  }

  # A well-formed stand-in, because the analytics resources check the ARN's shape.
  mock_resource "aws_sns_topic" {
    defaults = {
      arn = "arn:aws:sns:us-east-2:000000000000:stand-in"
    }
  }
}

mock_provider "random" {}

override_resource {
  target = module.data.aws_s3_bucket.files
  values = {
    bucket_regional_domain_name = "stand-in.s3.us-east-2.amazonaws.com"
  }
}

override_resource {
  target = module.data.aws_s3_bucket.shared
  values = {
    arn                         = "arn:aws:s3:::stand-in-shared"
    bucket_regional_domain_name = "stand-in-shared.s3.us-east-2.amazonaws.com"
  }
}

override_resource {
  target = module.web.aws_cloudfront_distribution.web
  values = {
    domain_name = "d0000000000000.cloudfront.net"
  }
}

override_resource {
  target = module.auth.random_id.domain
  values = {
    hex = "01234567"
  }
}

variables {
  alert_email = "alerts@example.com"
}

run "sign_up_is_open_with_amazon" {
  command = plan

  assert {
    condition = (
      output.sign_up == "open" &&
      module.auth.settings.admin_create_user_only == false &&
      module.auth.settings.sign_up == "open" &&
      module.auth.settings.amazon_providers == 1 &&
      module.auth.settings.identity_providers == toset(["COGNITO", "LoginWithAmazon"])
    )
    error_message = "Dev must keep open sign-up and Amazon."
  }
}

run "no_file_history_and_no_recovery_bucket" {
  command = plan

  assert {
    condition     = module.data.settings.files_versioning == null
    error_message = "Dev's files bucket must keep no old versions."
  }

  assert {
    condition = module.data.settings.files_rules == {
      "remove-pending-uploads" = {
        prefix                 = "pending/"
        expire_days            = 1
        old_version_days       = null
        removes_delete_markers = false
      }
    }
    error_message = "Dev's files bucket must have only its present rule."
  }

  assert {
    condition     = module.data.settings.recovery == null
    error_message = "Dev must have no recovery bucket."
  }

  assert {
    condition = (
      module.data.settings.backup.people.enabled &&
      module.data.settings.backup.courses.enabled &&
      module.data.settings.test_users == 2 &&
      module.data.settings.files_force_destroy == true
    )
    error_message = "Dev's data settings have changed."
  }
}

run "all_alarms" {
  command = plan

  assert {
    condition = module.monitoring.settings.alarms == {
      "hs-ssom-dev-api-5xx"               = 1
      "hs-ssom-dev-landing"               = 1
      "hs-ssom-dev-auth-pages"            = 1
      "hs-ssom-dev-sign-in-failures"      = 2
      "hs-ssom-dev-people-failures"       = 1
      "hs-ssom-dev-sign-up-record-errors" = 1
      "hs-ssom-dev-note-add-failures"     = 1
      "hs-ssom-dev-note-list-failures"    = 1
      "hs-ssom-dev-note-delete-failures"  = 1
    }
    error_message = "Dev must keep all its alarms."
  }
}

# ADR 0032 and docs/specs/023-account-and-navigation/contracts/pictures.md.
run "the_bucket_of_shared_content" {
  command = plan

  assert {
    condition = (
      module.data.settings.shared.private &&
      module.data.settings.shared.owner_enforced &&
      module.data.settings.shared.encryption == "AES256" &&
      module.data.settings.shared.https_only
    )
    error_message = "The bucket of shared content must be private, encrypted, and HTTPS only."
  }

  assert {
    condition = (
      module.data.settings.shared.force_destroy &&
      module.data.settings.shared.versioning == null &&
      length(module.data.settings.shared.rules) == 0
    )
    error_message = "Dev must keep no old pictures, and teardown must remove the bucket."
  }

  assert {
    condition = module.api.shared_rights == {
      notes = []
      people = [
        "s3:GetObject arn:aws:s3:::stand-in-shared/people/*",
        "s3:PutObject arn:aws:s3:::stand-in-shared/people/*",
        "s3:DeleteObject arn:aws:s3:::stand-in-shared/people/*",
      ]
      admin = [
        "s3:GetObject arn:aws:s3:::stand-in-shared/people/*",
        "s3:DeleteObject arn:aws:s3:::stand-in-shared/people/*",
      ]
      courses      = []
      class_delete = []
    }
    error_message = "Only the people and admin functions reach pictures, and only under people/."
  }

  assert {
    condition = (
      strcontains(module.web.settings.content_security_policy, "img-src 'self' https://stand-in.s3.us-east-2.amazonaws.com https://stand-in-shared.s3.us-east-2.amazonaws.com;") &&
      length(split("stand-in-shared", module.web.settings.content_security_policy)) == 2
    )
    error_message = "Pictures may come from the shared bucket, and nothing else may reach it."
  }
}
