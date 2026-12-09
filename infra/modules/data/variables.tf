variable "name_prefix" {
  description = "Prefix for table names, such as hs-ssom-dev."
  type        = string

  validation {
    condition     = can(regex("^[a-z0-9-]{1,30}$", var.name_prefix))
    error_message = "name_prefix must be 1 to 30 lower-case letters, digits, or hyphens."
  }
}

variable "parameter_path" {
  description = "Parameter Store path for this environment, such as /hs-ssom/dev."
  type        = string

  validation {
    condition     = can(regex("^/hs-ssom/[a-z0-9-]+$", var.parameter_path))
    error_message = "parameter_path must be /hs-ssom/<environment>."
  }
}

variable "deletion_protection" {
  description = <<-EOT
    Refuse to delete the tables. On unless an environment turns it off: dev does, so that
    teardown removes everything (FR-017).
  EOT
  type        = bool
  default     = true
}

variable "files_force_destroy" {
  description = <<-EOT
    Allow teardown to delete the course files bucket while it holds files. Off unless an
    environment turns it on: dev does, so that teardown removes everything (FR-017).
  EOT
  type        = bool
  default     = false
}

variable "files_cors_origins" {
  description = "Site addresses whose pages may send files to the bucket and fetch them."
  type        = list(string)

  validation {
    condition     = length(var.files_cors_origins) > 0 && alltrue([for origin in var.files_cors_origins : can(regex("^https://[a-z0-9.-]+$", origin))])
    error_message = "Give at least one origin, each as https://host, with no path or wildcard."
  }
}
