variable "name_prefix" {
  description = "Prefix for resource names, such as hs-ssom-dev."
  type        = string

  validation {
    condition     = can(regex("^[a-z0-9-]{1,30}$", var.name_prefix))
    error_message = "name_prefix must be 1 to 30 lower-case letters, digits, or hyphens."
  }
}

variable "force_destroy" {
  description = "Whether teardown may delete the bucket with its copies and query results, and the workgroup with its saved queries."
  type        = bool
}

variable "environment" {
  description = "Environment name, used to label metrics."
  type        = string
}

variable "copied_tables" {
  description = "The people and courses tables, whose data is copied each day."
  type = object({
    people  = object({ name = string, arn = string })
    courses = object({ name = string, arn = string })
  })
}

variable "zip_path" {
  description = "The job's bundle, made by \"npm run build\"."
  type        = string
}

variable "permissions_boundary_arn" {
  description = "The boundary every role CI creates must carry."
  type        = string
}

variable "alert_topic_arn" {
  description = "Where the failure alarm sends its email."
  type        = string
}
