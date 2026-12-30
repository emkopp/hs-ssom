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
    Allow teardown to delete the course files bucket and the bucket of shared content while
    they hold files. Off unless an environment turns it on: dev does, so that teardown removes
    everything (FR-017).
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

variable "backup_days" {
  description = <<-EOT
    Days of continuous backup of the people and courses tables, 1 to 35. Null leaves AWS's
    default of 35.
  EOT
  type        = number
  default     = null

  validation {
    condition     = var.backup_days == null ? true : var.backup_days >= 1 && var.backup_days <= 35
    error_message = "backup_days must be 1 to 35."
  }
}

variable "file_history_days" {
  description = <<-EOT
    Days an old version of a course file or of shared content is kept. Above 0, those two
    buckets keep versions and the recovery bucket is made. 0 keeps no history.
  EOT
  type        = number
  default     = 0

  validation {
    condition     = var.file_history_days >= 0
    error_message = "file_history_days must be 0 or more."
  }
}

variable "test_users" {
  description = "Make the entries for the two test users of the end-to-end and load tests."
  type        = bool
  default     = true
}
