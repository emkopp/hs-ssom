variable "name_prefix" {
  description = "Prefix for resource names, such as hs-ssom-dev."
  type        = string

  validation {
    condition     = can(regex("^[a-z0-9-]{1,30}$", var.name_prefix))
    error_message = "name_prefix must be 1 to 30 lower-case letters, digits, or hyphens."
  }

  validation {
    # The sign-in address begins with this, and Cognito refuses these words in it.
    condition     = !can(regex("aws|amazon|cognito", var.name_prefix))
    error_message = "name_prefix must not contain aws, amazon, or cognito."
  }
}

variable "environment" {
  description = "Environment name, used to label metrics."
  type        = string
}

variable "site_url" {
  description = "The web app's address, without a final slash."
  type        = string

  validation {
    condition     = can(regex("^https://[a-z0-9.-]+$", var.site_url))
    error_message = "site_url must be https://host, with no path."
  }
}

variable "allow_localhost" {
  description = "Also allow sign-in from the local development server. Dev only."
  type        = bool
  default     = false
}

variable "deletion_protection" {
  description = "Refuse to delete the user pool. On unless an environment turns it off."
  type        = bool
  default     = true
}

variable "permissions_boundary_arn" {
  type = string
}

variable "additional_sites" {
  description = <<-EOT
    Other addresses of the web app, without a final slash, whose sign-in and sign-out
    return addresses are also accepted.
  EOT
  type        = list(string)
  default     = []

  validation {
    condition     = alltrue([for site in var.additional_sites : can(regex("^https://[a-z0-9.-]+$", site))])
    error_message = "Each additional site must be https://host, with no path or wildcard."
  }
}

variable "people_table_name" {
  type = string
}

variable "people_table_arn" {
  type = string
}

variable "post_confirmation_zip_path" {
  description = "The bundle made by \"npm run build\"."
  type        = string
}

variable "amazon_client_id_parameter" {
  description = "Name of the Parameter Store entry holding the ID Amazon gave the site."
  type        = string
}

variable "amazon_client_secret_parameter" {
  description = "Name of the Parameter Store entry holding the secret Amazon gave the site."
  type        = string
}

variable "sign_up" {
  description = <<-EOT
    Whether people may make their own accounts, "open" or "closed"
    (docs/specs/014-production/contracts/sign-up.md).
  EOT
  type        = string
  default     = "open"

  validation {
    condition     = contains(["open", "closed"], var.sign_up)
    error_message = "sign_up must be \"open\" or \"closed\"."
  }
}

variable "amazon" {
  description = "Offer \"Continue with Amazon\"."
  type        = bool
  default     = true
}

variable "amazon_stand_in" {
  description = <<-EOT
    Use made-up values instead of reading the stored Amazon entries. Only for a preview
    plan, made before the entries exist. Such a plan is never applied.
  EOT
  type        = bool
  default     = false
}
