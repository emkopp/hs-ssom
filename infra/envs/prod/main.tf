# The prod environment, using the same modules as dev (IX.6). CI validates it, but this
# feature does not plan or apply it. Its permissions boundary does not exist yet
# (ADR 0011).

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
}

module "data" {
  source = "../../modules/data"

  name_prefix    = local.name_prefix
  parameter_path = "/hs-ssom/${local.environment}"
  # Prod keeps its tables from being deleted.
  deletion_protection = true
  # The pages that send files to the bucket and fetch them.
  files_cors_origins = [module.web.site_url]
}

module "web" {
  source = "../../modules/web"

  name_prefix = local.name_prefix
  # Prod keeps its bucket from being deleted while it holds files.
  force_destroy = false
  api_origin    = { domain_name = module.api.domain_name }
  auth_origins  = [module.auth.auth_origin]
  files_origins = [module.data.files_origin]
}

# "auth" needs the web address, and "web" needs the sign-in address. This is not a
# circle: OpenTofu orders the individual resources, not whole modules.
module "auth" {
  source = "../../modules/auth"

  name_prefix                = local.name_prefix
  environment                = local.environment
  site_url                   = module.web.site_url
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
}
