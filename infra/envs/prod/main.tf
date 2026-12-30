# The production environment (docs/specs/014-production), using the same modules as dev (IX.6). It
# wires shared modules together and holds only production's settings. Every pull request plans
# it from an empty state, with preview_only, which reads nothing of production's (research R5).
# Production has no analytics module.

data "aws_caller_identity" "current" {}

locals {
  environment = "prod"
  name_prefix = "hs-ssom-${local.environment}"

  # Made by infra/bootstrap. CI can create a role only when it carries this limit. The
  # name is built here, so no account number is written in the repository.
  permissions_boundary_arn = "arn:aws:iam::${data.aws_caller_identity.current.account_id}:policy/${local.name_prefix}-boundary"

  # The bundles made by "npm run build". The path is relative, so that a saved plan also
  # works where the release applies it.
  lambda_dir = "${path.module}/../../../dist/lambda"

  # Production's own name. var.domain_stage says how far the move to it has gone.
  domain_name = "app.hs-ssom.org"

  # A preview has no certificate to look up, so it uses a stand-in of the right shape.
  certificate_arn = (var.preview_only
    ? "arn:aws:acm:us-east-1:000000000000:certificate/preview-only"
    : one(data.aws_acm_certificate.prod[*].arn)
  )

  # Whether people may make their own accounts, "open" or "closed"
  # (docs/specs/014-production/contracts/sign-up.md). Open since spec 015; "closed" is the way
  # back. The school still approves each person.
  sign_up = "open"
}

# The certificate that infra/bootstrap requests. Looked up by name, because its identifier
# holds the account number. Only an issued one is accepted, so a plan fails clearly until the
# owner has added its validation record.
data "aws_acm_certificate" "prod" {
  count = var.preview_only ? 0 : 1

  region      = "us-east-1"
  domain      = local.domain_name
  statuses    = ["ISSUED"]
  most_recent = true
}

module "data" {
  source = "../../modules/data"

  name_prefix    = local.name_prefix
  parameter_path = "/hs-ssom/${local.environment}"
  # Nothing production stores can be deleted by teardown.
  deletion_protection = true
  files_force_destroy = false
  # Kept history, from which data can be restored (ADR 0028; data-model.md).
  file_history_days = 31
  backup_days       = 31
  # The end-to-end and load tests do not run against production.
  test_users = false
  # The pages that send files to the bucket and fetch them.
  files_cors_origins = compact(distinct([module.web.assigned_url, module.web.domain_url]))
}

module "web" {
  source = "../../modules/web"

  name_prefix = local.name_prefix
  # Prod keeps its bucket from being deleted while it holds files.
  force_destroy = false
  api_origin    = { domain_name = module.api.domain_name }
  auth_origins  = [module.auth.auth_origin]
  files_origins = [module.data.files_origin]
  # Pictures of the site's people, shown by signed links (ADR 0032).
  shared_origins = [module.data.shared_origin]
  domain = {
    name            = local.domain_name
    certificate_arn = local.certificate_arn
  }
  domain_is_main = var.domain_stage == "main"
}

# "auth" needs the web address, and "web" needs the sign-in address. This is not a
# circle: OpenTofu orders the individual resources, not whole modules.
module "auth" {
  source = "../../modules/auth"

  name_prefix = local.name_prefix
  environment = local.environment
  site_url    = module.web.site_url
  # While the name is only attached, people sign in at either address.
  additional_sites = var.domain_stage == "attached" ? ["https://${local.domain_name}"] : []
  # Closed until a later feature opens it (ADR 0029).
  sign_up                    = local.sign_up
  amazon                     = var.amazon
  amazon_stand_in            = var.preview_only
  allow_localhost            = false
  deletion_protection        = true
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
  # Notes are hidden in production.
  note_alarms = false
  # While sign-up is closed, a refused sign-up is not a failure (research R14), so the alarm
  # for new records follows the setting (docs/specs/015-open-sign-up, plan D6).
  sign_up_alarm = local.sign_up == "open"
}
