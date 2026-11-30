# The dev environment. It wires shared modules together and holds only dev's settings.

locals {
  name_prefix = "hs-ssom-dev"
}

module "web" {
  source = "../../modules/web"

  name_prefix = local.name_prefix
  # Dev can be torn down completely, including its web files (FR-017).
  force_destroy = true
}

module "monitoring" {
  source = "../../modules/monitoring"

  name_prefix = local.name_prefix
  alert_email = var.alert_email
}
