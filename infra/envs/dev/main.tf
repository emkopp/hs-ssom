# The dev environment. It wires shared modules together and holds only dev's settings.

data "aws_caller_identity" "current" {}

locals {
  environment = "dev"
  name_prefix = "hs-ssom-${local.environment}"

  # Made by infra/bootstrap. CI can create a role only when it carries this limit. The
  # name is built here, so no account number is written in the repository.
  permissions_boundary_arn = "arn:aws:iam::${data.aws_caller_identity.current.account_id}:policy/${local.name_prefix}-boundary"

  # The bundles made by "npm run build". The path is relative, so that a saved plan also
  # works where the release applies it.
  lambda_dir = "${path.module}/../../../dist/lambda"

  # Dev's own name (docs/specs/002-custom-domain), and how far the move to it has gone:
  #   "none"      only the address that CloudFront assigns
  #   "attached"  the name also serves the site, and sign-in works at both
  #   "main"      the name is the site's address
  # Change it one step at a time, through a pull request.
  domain_name  = "dev.hs-ssom.org"
  domain_stage = "main"

  # Whether people may make their own accounts, "open" or "closed"
  # (docs/specs/014-production/contracts/sign-up.md).
  sign_up = "open"
}

# The certificate that infra/bootstrap requested. Looked up by name, because its
# identifier holds the account number. Only an issued one is accepted, so a plan fails
# clearly until the owner has added its validation record.
data "aws_acm_certificate" "dev" {
  count = local.domain_stage == "none" ? 0 : 1

  region      = "us-east-1"
  domain      = local.domain_name
  statuses    = ["ISSUED"]
  most_recent = true
}

module "data" {
  source = "../../modules/data"

  name_prefix    = local.name_prefix
  parameter_path = "/hs-ssom/${local.environment}"
  # Dev can be torn down completely, including its data (FR-017).
  deletion_protection = false
  files_force_destroy = true
  # The pages that send files to the bucket and fetch them: the assigned address, and the
  # name once it is attached or main.
  files_cors_origins = compact(distinct([module.web.assigned_url, module.web.domain_url]))
}

module "web" {
  source = "../../modules/web"

  name_prefix = local.name_prefix
  # Dev can be torn down completely, including its web files (FR-017).
  force_destroy = true
  api_origin    = { domain_name = module.api.domain_name }
  auth_origins  = [module.auth.auth_origin]
  files_origins = [module.data.files_origin]
  # Pictures of the site's people, shown by signed links (ADR 0032).
  shared_origins = [module.data.shared_origin]
  domain = local.domain_stage == "none" ? null : {
    name            = local.domain_name
    certificate_arn = data.aws_acm_certificate.dev[0].arn
  }
  domain_is_main = local.domain_stage == "main"
}

# "auth" needs the web address, and "web" needs the sign-in address. This is not a
# circle: OpenTofu orders the individual resources, not whole modules.
module "auth" {
  source = "../../modules/auth"

  name_prefix = local.name_prefix
  environment = local.environment
  site_url    = module.web.site_url
  # While the name is only attached, people sign in at either address.
  additional_sites = local.domain_stage == "attached" ? ["https://${local.domain_name}"] : []
  # For "npm run dev", which signs in with this user pool.
  allow_localhost            = true
  deletion_protection        = false
  people_table_name          = module.data.people_table_name
  people_table_arn           = module.data.people_table_arn
  post_confirmation_zip_path = "${local.lambda_dir}/post-confirmation.zip"
  permissions_boundary_arn   = local.permissions_boundary_arn

  amazon_client_id_parameter     = module.data.amazon_client_id_parameter_name
  amazon_client_secret_parameter = module.data.amazon_client_secret_parameter_name
}

module "api" {
  source = "../../modules/api"

  name_prefix              = local.name_prefix
  environment              = local.environment
  token_issuer             = module.auth.issuer
  client_id                = module.auth.client_id
  user_pool_id             = module.auth.user_pool_id
  user_pool_arn            = module.auth.user_pool_arn
  notes_table_name         = module.data.notes_table_name
  notes_table_arn          = module.data.notes_table_arn
  notes_zip_path           = "${local.lambda_dir}/notes.zip"
  people_table_name        = module.data.people_table_name
  people_table_arn         = module.data.people_table_arn
  people_zip_path          = "${local.lambda_dir}/people.zip"
  admin_zip_path           = "${local.lambda_dir}/admin.zip"
  class_delete_zip_path    = "${local.lambda_dir}/class-delete.zip"
  courses_table_name       = module.data.courses_table_name
  courses_table_arn        = module.data.courses_table_arn
  courses_zip_path         = "${local.lambda_dir}/courses.zip"
  files_bucket_name        = module.data.files_bucket_name
  files_bucket_arn         = module.data.files_bucket_arn
  shared_bucket_name       = module.data.shared_bucket_name
  shared_bucket_arn        = module.data.shared_bucket_arn
  permissions_boundary_arn = local.permissions_boundary_arn
}

# Daily copies of the people and courses data for the owner's SQL questions (ADR 0023).
module "analytics" {
  source = "../../modules/analytics"

  name_prefix = local.name_prefix
  environment = local.environment
  # Dev can be torn down completely, including its copies (FR-014).
  force_destroy = true
  copied_tables = {
    people  = { name = module.data.people_table_name, arn = module.data.people_table_arn }
    courses = { name = module.data.courses_table_name, arn = module.data.courses_table_arn }
  }
  zip_path                 = "${local.lambda_dir}/analytics.zip"
  permissions_boundary_arn = local.permissions_boundary_arn
  alert_topic_arn          = module.monitoring.alerts_topic_arn
}

module "monitoring" {
  source = "../../modules/monitoring"

  name_prefix                     = local.name_prefix
  alert_email                     = var.alert_email
  environment                     = local.environment
  probe_zip_path                  = "${local.lambda_dir}/probe.zip"
  permissions_boundary_arn        = local.permissions_boundary_arn
  site_url                        = module.web.site_url
  auth_origin                     = module.auth.auth_origin
  user_pool_id                    = module.auth.user_pool_id
  client_id                       = module.auth.client_id
  post_confirmation_function_name = module.auth.post_confirmation_function_name
  api_id                          = module.api.api_id
}
