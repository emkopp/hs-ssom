# Values are passed at run time (TF_VAR_<name>). Never commit them.

variable "alert_email" {
  description = "Address that receives alarm notifications. Pass as TF_VAR_alert_email."
  type        = string
  sensitive   = true
}

variable "domain_stage" {
  description = <<-EOT
    How far the move to app.hs-ssom.org has gone: "attached", where the name also serves the
    site and sign-in works at both, or "main", where the name is the site's address. Change it
    one step at a time, through a pull request.
  EOT
  type        = string
  default     = "attached"

  validation {
    condition     = contains(["attached", "main"], var.domain_stage)
    error_message = "domain_stage must be \"attached\" or \"main\"."
  }
}

variable "amazon" {
  description = "Offer \"Continue with Amazon\". Off until the owner has stored production's entries."
  type        = bool
  default     = false
}

variable "preview_only" {
  description = <<-EOT
    Plan with stand-ins for the certificate and the Amazon entries, from an empty state, as a
    pull request does. Such a plan must never be applied; the release's guard refuses it.
  EOT
  type        = bool
  default     = false
}
