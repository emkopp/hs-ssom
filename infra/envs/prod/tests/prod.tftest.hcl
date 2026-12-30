# Offline checks of production's root (docs/specs/014-production): "tofu test" with stand-in AWS
# data. Every run uses "command = plan" and mock providers, so nothing contacts AWS or is
# created. A module's resources cannot be read from here, so each module says what it was set
# to in an output, "settings". The function bundles must exist: "npm run build" makes them.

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

  mock_resource "aws_sns_topic" {
    defaults = {
      arn = "arn:aws:sns:us-east-2:000000000000:stand-in"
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
}

mock_provider "random" {}

# Made by AWS, so unknown at plan time without these.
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

run "nothing_stored_can_be_deleted_by_accident" {
  command = plan

  assert {
    condition     = module.auth.settings.deletion_protection == "ACTIVE"
    error_message = "The user pool must be protected from deletion."
  }

  assert {
    condition = module.data.settings.deletion_protection == {
      notes           = true
      approved_emails = true
      people          = true
      courses         = true
    }
    error_message = "Every table must be protected from deletion."
  }

  assert {
    condition = (
      module.data.settings.files_force_destroy == false &&
      module.web.settings.force_destroy == false &&
      module.data.settings.recovery.force_destroy == false
    )
    error_message = "No bucket may be emptied by teardown."
  }
}

run "history_is_kept_for_31_days" {
  command = plan

  assert {
    condition = module.data.settings.backup == {
      people  = { enabled = true, days = 31 }
      courses = { enabled = true, days = 31 }
    }
    error_message = "People and courses must have 31 days of continuous backup."
  }

  assert {
    condition     = module.data.settings.files_versioning == "Enabled"
    error_message = "The files bucket must keep old versions."
  }

  # data-model.md "Kept history".
  assert {
    condition = module.data.settings.files_rules == {
      "remove-pending-uploads" = {
        prefix                 = "pending/"
        expire_days            = 1
        old_version_days       = 1
        removes_delete_markers = false
      }
      "expire-old-file-versions" = {
        prefix                 = "files/"
        expire_days            = null
        old_version_days       = 31
        removes_delete_markers = true
      }
    }
    error_message = "Old file versions must expire after 31 days, and unfinished uploads sooner."
  }

  assert {
    condition = module.data.settings.recovery.rules == {
      "exports/" = 1
      "records/" = 35
    }
    error_message = "Exports must go after 1 day and restore records after 35."
  }

  assert {
    condition = (
      module.data.settings.recovery.private &&
      module.data.settings.recovery.encryption == "AES256" &&
      module.data.settings.recovery.https_only
    )
    error_message = "The recovery bucket must be private, encrypted, and HTTPS only."
  }
}

# The defaults are what a release plans: no workflow passes "amazon" or "domain_stage".
run "sign_up_is_open_and_amazon_is_on" {
  command = plan

  assert {
    condition = (
      output.sign_up == "open" &&
      module.auth.settings.admin_create_user_only == false &&
      module.auth.settings.sign_up == "open"
    )
    error_message = "Cognito, the function, and the pages must all have sign-up open."
  }

  assert {
    condition = (
      module.auth.settings.amazon_providers == 1 &&
      module.auth.settings.amazon_entries_read == 2 &&
      module.auth.settings.identity_providers == toset(["COGNITO", "LoginWithAmazon"])
    )
    error_message = "With Amazon on, the provider is made from the stored entries."
  }
}

run "amazon_can_be_turned_off" {
  command = plan

  variables {
    amazon = false
  }

  assert {
    condition = (
      module.auth.settings.amazon_providers == 0 &&
      module.auth.settings.amazon_entries_read == 0 &&
      module.auth.settings.identity_providers == toset(["COGNITO"])
    )
    error_message = "Without Amazon there is no provider, and no entry is read."
  }
}

# A pull request's plan from an empty state (research R5): there is no certificate and no
# entry to read yet.
run "a_preview_reads_nothing_that_does_not_exist_yet" {
  command = plan

  variables {
    preview_only = true
  }

  assert {
    condition     = length(data.aws_acm_certificate.prod) == 0
    error_message = "A preview must not look for the certificate."
  }

  assert {
    condition = (
      module.auth.settings.amazon_providers == 1 &&
      module.auth.settings.amazon_entries_read == 0
    )
    error_message = "A preview must use stand-ins for Amazon's entries."
  }
}

run "six_alarms_on_seven_metrics_and_no_test_users" {
  command = plan

  assert {
    condition = module.monitoring.settings.alarms == {
      "hs-ssom-prod-api-5xx"          = 1
      "hs-ssom-prod-landing"          = 1
      "hs-ssom-prod-auth-pages"       = 1
      "hs-ssom-prod-sign-in-failures" = 2
      "hs-ssom-prod-people-failures"  = 1
      # Made only while sign-up is open (docs/specs/015-open-sign-up, plan D6).
      "hs-ssom-prod-sign-up-record-errors" = 1
    }
    error_message = "Production must have exactly these alarms (research R14)."
  }

  assert {
    condition     = module.data.settings.test_users == 0
    error_message = "Production must have no test-user entries."
  }
}

# The stage of the first release, and the way back from "main" (docs/production.md, step 10).
run "while_attached_both_addresses_are_accepted" {
  command = plan

  variables {
    domain_stage = "attached"
  }

  assert {
    condition     = module.web.settings.aliases == toset(["app.hs-ssom.org"])
    error_message = "Only app.hs-ssom.org may be on the distribution."
  }

  assert {
    condition = (
      output.site_url == "https://d0000000000000.cloudfront.net" &&
      module.auth.settings.callback_urls == toset([
        "https://d0000000000000.cloudfront.net/auth/callback",
        "https://app.hs-ssom.org/auth/callback",
      ]) &&
      module.auth.settings.logout_urls == toset([
        "https://d0000000000000.cloudfront.net/",
        "https://app.hs-ssom.org/",
      ]) &&
      module.data.settings.cors_origins == toset([
        "https://d0000000000000.cloudfront.net",
        "https://app.hs-ssom.org",
      ])
    )
    error_message = "While attached, sign-in and files must work at both addresses."
  }
}

run "as_the_main_name_only_it_signs_people_in" {
  command = plan

  assert {
    condition     = module.web.settings.aliases == toset(["app.hs-ssom.org"])
    error_message = "Only app.hs-ssom.org may be on the distribution."
  }

  assert {
    condition = (
      output.site_url == "https://app.hs-ssom.org" &&
      module.auth.settings.callback_urls == toset(["https://app.hs-ssom.org/auth/callback"]) &&
      module.auth.settings.logout_urls == toset(["https://app.hs-ssom.org/"]) &&
      module.data.settings.cors_origins == toset([
        "https://d0000000000000.cloudfront.net",
        "https://app.hs-ssom.org",
      ])
    )
    error_message = "As the main name, sign-in must be accepted only there."
  }
}

# There is no stage without the name: production never serves only the assigned address.
run "another_stage_is_refused" {
  command = plan

  variables {
    domain_stage = "none"
  }

  expect_failures = [var.domain_stage]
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
      module.data.settings.shared.force_destroy == false &&
      module.data.settings.shared.versioning == "Enabled" &&
      module.data.settings.shared.rules == {
        "expire-old-pictures" = {
          prefix                 = "people/"
          old_version_days       = 31
          removes_delete_markers = true
        }
      }
    )
    error_message = "Production must keep old pictures for 31 days, and never lose the bucket."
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
