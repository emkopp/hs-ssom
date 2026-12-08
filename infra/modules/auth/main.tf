# Sign-in with Amazon Cognito (specs/001-walking-skeleton/contracts/web-and-auth.md).
#
# A "user pool" is Cognito's directory of users. Its "managed login" pages handle sign-up,
# sign-in, and password reset, so this project builds none of them. A "pre sign-up
# trigger" is a function Cognito calls before creating a user; its error stops the sign-up.

data "aws_region" "current" {}

# Sign-in addresses must be unique across all AWS customers.
resource "random_id" "domain" {
  byte_length = 4
}

locals {
  domain_prefix = "${var.name_prefix}-${random_id.domain.hex}"
  # Built from names rather than read from the domain below, so that the web
  # distribution, which must allow this address, does not have to wait for the pool.
  auth_origin = "https://${local.domain_prefix}.auth.${data.aws_region.current.region}.amazoncognito.com"

  sites = concat([var.site_url], var.additional_sites, var.allow_localhost ? ["http://localhost:5173"] : [])
}

module "pre_signup" {
  source = "../function"

  name     = "${var.name_prefix}-pre-signup"
  zip_path = var.pre_signup_zip_path
  # Cognito waits 5 seconds for a trigger, and that limit cannot be changed. A longer
  # function timeout would only let it run on after Cognito had given up.
  timeout     = 5
  memory_size = 256

  environment = {
    APPROVED_EMAILS_TABLE_NAME = var.approved_emails_table_name
    ENVIRONMENT                = var.environment
  }
  statements = [{
    Sid      = "CheckApprovedEmail"
    Effect   = "Allow"
    Action   = ["dynamodb:GetItem"]
    Resource = var.approved_emails_table_arn
  }]
  permissions_boundary_arn = var.permissions_boundary_arn
}

# Cognito calls this after someone verifies their address. It writes their record.
module "post_confirmation" {
  source = "../function"

  name     = "${var.name_prefix}-post-confirmation"
  zip_path = var.post_confirmation_zip_path
  # Cognito waits at most 5 seconds here too.
  timeout     = 5
  memory_size = 256

  environment = {
    PEOPLE_TABLE_NAME = var.people_table_name
    ENVIRONMENT       = var.environment
  }
  statements = [{
    Sid      = "RecordPerson"
    Effect   = "Allow"
    Action   = ["dynamodb:PutItem"]
    Resource = var.people_table_arn
  }]
  permissions_boundary_arn = var.permissions_boundary_arn
}

resource "aws_cognito_user_pool" "this" {
  name = "${var.name_prefix}-users"
  # The "Essentials" plan includes the current sign-in pages. It is free up to a monthly
  # number of users far above this project's.
  user_pool_tier      = "ESSENTIALS"
  deletion_protection = var.deletion_protection ? "ACTIVE" : "INACTIVE"

  # People sign in with their email address, in any letter case.
  username_attributes      = ["email"]
  auto_verified_attributes = ["email"]
  username_configuration {
    case_sensitive = false
  }

  # A changed address takes effect only after it is verified.
  user_attribute_update_settings {
    attributes_require_verification_before_update = ["email"]
  }

  mfa_configuration = "OFF"

  # Length is the only rule: required symbol types add little and are harder to remember.
  password_policy {
    minimum_length                   = 12
    require_lowercase                = false
    require_numbers                  = false
    require_symbols                  = false
    require_uppercase                = false
    temporary_password_validity_days = 7
  }

  # Visitors may sign up. The trigger allows only approved addresses.
  admin_create_user_config {
    allow_admin_create_user_only = false
  }

  account_recovery_setting {
    recovery_mechanism {
      name     = "verified_email"
      priority = 1
    }
  }

  # Cognito's built-in sender: no cost, with a low daily limit.
  email_configuration {
    email_sending_account = "COGNITO_DEFAULT"
  }

  lambda_config {
    pre_sign_up       = module.pre_signup.arn
    post_confirmation = module.post_confirmation.arn
  }
}

# Only this user pool may call the function.
resource "aws_lambda_permission" "pre_signup" {
  statement_id  = "AllowThisUserPool"
  action        = "lambda:InvokeFunction"
  function_name = module.pre_signup.name
  principal     = "cognito-idp.amazonaws.com"
  source_arn    = aws_cognito_user_pool.this.arn
}

resource "aws_lambda_permission" "post_confirmation" {
  statement_id  = "AllowThisUserPool"
  action        = "lambda:InvokeFunction"
  function_name = module.post_confirmation.name
  principal     = "cognito-idp.amazonaws.com"
  source_arn    = aws_cognito_user_pool.this.arn
}

resource "aws_cognito_user_pool_domain" "this" {
  domain       = local.domain_prefix
  user_pool_id = aws_cognito_user_pool.this.id
  # 2 is "managed login", the current design of the sign-in pages.
  managed_login_version = 2
}

resource "aws_cognito_user_pool_client" "web" {
  name         = "${var.name_prefix}-web"
  user_pool_id = aws_cognito_user_pool.this.id

  # A browser cannot keep a secret. PKCE protects the sign-in instead.
  generate_secret = false

  allowed_oauth_flows_user_pool_client = true
  allowed_oauth_flows                  = ["code"]
  # Without "aws.cognito.signin.user.admin", these tokens cannot change the account,
  # including its email address.
  allowed_oauth_scopes         = ["openid", "email"]
  supported_identity_providers = ["COGNITO"]
  callback_urls                = [for site in local.sites : "${site}/auth/callback"]
  logout_urls                  = [for site in local.sites : "${site}/"]

  # Sign-in happens only on Cognito's pages (ADR 0015). Left empty, Cognito would also
  # allow signing in through its API, which gives tokens that can change the account.
  explicit_auth_flows = ["ALLOW_REFRESH_TOKEN_AUTH"]

  # Answers do not reveal whether an account exists. Sign-up is the known exception.
  prevent_user_existence_errors = "ENABLED"
  enable_token_revocation       = true

  access_token_validity  = 60
  id_token_validity      = 60
  refresh_token_validity = 7
  token_validity_units {
    access_token  = "minutes"
    id_token      = "minutes"
    refresh_token = "days"
  }

  read_attributes = ["email", "email_verified"]
  # Sign-up needs to set the address.
  write_attributes = ["email"]
}

# The school's look for the managed login pages: colors and shapes in branding/settings.json,
# which only states what differs from Cognito's default, and the two image files beside it.
# The wording and the font cannot be changed. A client without a style has no working
# sign-in pages.
resource "aws_cognito_managed_login_branding" "web" {
  user_pool_id = aws_cognito_user_pool.this.id
  client_id    = aws_cognito_user_pool_client.web.id
  # Read and written again, so that spacing in the file never shows as a change.
  settings = jsonencode(jsondecode(file("${path.module}/branding/settings.json")))

  asset {
    category   = "FORM_LOGO"
    color_mode = "LIGHT"
    extension  = "SVG"
    bytes      = filebase64("${path.module}/branding/logo-full.svg")
  }

  # The browser tab's icon on those pages.
  asset {
    category   = "FAVICON_SVG"
    color_mode = "LIGHT"
    extension  = "SVG"
    bytes      = filebase64("${path.module}/branding/favicon.svg")
  }
}
