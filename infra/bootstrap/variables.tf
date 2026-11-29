# Values are passed at run time (TF_VAR_<name>). Never commit them.

variable "alert_email" {
  description = "Address that receives budget alerts. Pass as TF_VAR_alert_email."
  type        = string
  sensitive   = true

  validation {
    condition     = can(regex("^[^@\\s]+@[^@\\s]+\\.[^@\\s]+$", var.alert_email))
    error_message = "alert_email must be a single email address."
  }
}

variable "github_subject_prefix" {
  description = <<-EOT
    The start of the repository's GitHub OIDC token subject, up to but not including the
    next colon: "repo:OWNER/REPO", or "repo:OWNER@ID/REPO@ID" for the immutable format.
    Read "sub_claim_prefix" for the repository from GitHub; do not guess it.
  EOT
  type        = string

  # No wildcards: every trust rule must name one exact subject.
  validation {
    condition     = can(regex("^repo:[A-Za-z0-9_.-]+(@[0-9]+)?/[A-Za-z0-9_.-]+(@[0-9]+)?$", var.github_subject_prefix))
    error_message = "github_subject_prefix must look like repo:OWNER/REPO or repo:OWNER@ID/REPO@ID, with no wildcards."
  }
}
