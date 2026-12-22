variable "name_prefix" {
  description = "Prefix for resource names, such as hs-ssom-dev."
  type        = string

  validation {
    condition     = can(regex("^[a-z0-9-]{1,30}$", var.name_prefix))
    error_message = "name_prefix must be 1 to 30 lower-case letters, digits, or hyphens."
  }
}

variable "alert_email" {
  description = "Address that receives alarm notifications."
  type        = string
  sensitive   = true

  validation {
    condition     = can(regex("^[^@\\s]+@[^@\\s]+\\.[^@\\s]+$", var.alert_email))
    error_message = "alert_email must be a single email address."
  }
}

variable "environment" {
  description = "Environment name, used to label metrics."
  type        = string
}

variable "probe_zip_path" {
  description = "The bundle made by \"npm run build\"."
  type        = string
}

variable "permissions_boundary_arn" {
  description = "The most a role made here may ever do."
  type        = string
}

variable "site_url" {
  description = "The web app's address, without a final slash."
  type        = string
}

variable "auth_origin" {
  description = "The sign-in address."
  type        = string
}

variable "client_id" {
  description = "The web app client, for the probe and the sign-in alarm."
  type        = string
}

variable "user_pool_id" {
  description = "For the sign-in alarm."
  type        = string
}

variable "post_confirmation_function_name" {
  description = "For the sign-up alarm."
  type        = string
}

variable "api_id" {
  description = "For the server error alarm."
  type        = string
}

variable "note_alarms" {
  description = "Make the three alarms for notes. Off where notes are hidden."
  type        = bool
  default     = true
}

variable "sign_up_alarm" {
  description = <<-EOT
    Make the alarm for failed sign-up records. Off while sign-up is closed, when each refused
    stranger counts as an error of that function.
  EOT
  type        = bool
  default     = true
}
