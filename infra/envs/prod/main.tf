# The prod environment, using the same modules as dev (IX.6). CI validates it, but this
# feature does not plan or apply it.

locals {
  name_prefix = "hs-ssom-prod"
}

module "web" {
  source = "../../modules/web"

  name_prefix = local.name_prefix
  # Prod keeps its bucket from being deleted while it holds files.
  force_destroy = false
}

module "monitoring" {
  source = "../../modules/monitoring"

  name_prefix = local.name_prefix
  alert_email = var.alert_email
}
