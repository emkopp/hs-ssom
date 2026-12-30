variable "name_prefix" {
  description = "Prefix for resource names, such as hs-ssom-dev."
  type        = string

  validation {
    # S3 bucket_prefix is limited to 37 characters, including "-web-".
    condition     = can(regex("^[a-z0-9-]{1,30}$", var.name_prefix))
    error_message = "name_prefix must be 1 to 30 lower-case letters, digits, or hyphens."
  }
}

variable "api_origin" {
  description = <<-EOT
    The API that serves /api/*. Leave null until the API exists. An object, so that whether
    it is set is known at plan time even when the domain name is not.
  EOT
  type = object({
    domain_name = string
  })
  default = null
}

variable "auth_origins" {
  description = <<-EOT
    HTTPS origins of the sign-in service that the app may connect to, added to the Content
    Security Policy. Empty until sign-in exists.
  EOT
  type        = list(string)
  default     = []

  validation {
    condition     = alltrue([for origin in var.auth_origins : can(regex("^https://[a-z0-9.-]+$", origin))])
    error_message = "Each auth origin must be https://host, with no path or wildcard."
  }
}

variable "files_origins" {
  description = <<-EOT
    HTTPS origins of the bucket of course files that the app may connect to, added to the
    Content Security Policy. Empty until the bucket exists.
  EOT
  type        = list(string)
  default     = []

  validation {
    condition     = alltrue([for origin in var.files_origins : can(regex("^https://[a-z0-9.-]+$", origin))])
    error_message = "Each files origin must be https://host, with no path or wildcard."
  }
}

variable "shared_origins" {
  description = <<-EOT
    HTTPS origins of the bucket of shared content, whose pictures the app may show. Added to
    "img-src" only: the browser connects to it for nothing else (ADR 0032).
  EOT
  type        = list(string)
  default     = []

  validation {
    condition     = alltrue([for origin in var.shared_origins : can(regex("^https://[a-z0-9.-]+$", origin))])
    error_message = "Each shared origin must be https://host, with no path or wildcard."
  }
}

variable "force_destroy" {
  description = "Allow teardown to delete the bucket while it still holds files."
  type        = bool
  default     = false
}

variable "domain" {
  description = <<-EOT
    A name of the site's own, and an issued certificate for it from us-east-1. Leave null
    to use only the address that CloudFront assigns.
  EOT
  type = object({
    name            = string
    certificate_arn = string
  })
  default = null

  validation {
    condition     = var.domain == null ? true : can(regex("^[a-z0-9-]+([.][a-z0-9-]+)+$", var.domain.name))
    error_message = "domain.name must be a host name, such as dev.example.org."
  }
}

variable "domain_is_main" {
  description = "Make the domain the site's main address, instead of the assigned one."
  type        = bool
  default     = false
}
