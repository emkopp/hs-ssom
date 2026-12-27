# Values are passed at run time (TF_VAR_<name>). Never commit them.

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

variable "state_bucket" {
  description = "The name of the state bucket, which is the shared root's output \"state_bucket\"."
  type        = string

  validation {
    condition     = can(regex("^hs-ssom-tfstate-[0-9a-f]{10}$", var.state_bucket))
    error_message = "state_bucket must be the name of the project's state bucket."
  }
}

# The five things of an environment that a fence names (contracts/access.md "How the IDs
# are found"). All five or none: the type requires each, and null means none yet. A plain
# ID only, so that no wildcard can widen or empty what a fence names.

variable "dev_ids" {
  description = "Dev's IDs, for the fence around dev. Null makes no fence."
  type = object({
    api            = string
    user_pool      = string
    distribution   = string
    access_control = string
    header_policy  = string
  })
  default = null

  validation {
    condition     = var.dev_ids == null ? true : alltrue([for id in values(var.dev_ids) : can(regex("^[A-Za-z0-9_-]+$", id))])
    error_message = "Each of dev_ids must be a plain ID."
  }
}

variable "prod_ids" {
  description = "Production's IDs, for the fence around production. Null makes no fence."
  type = object({
    api            = string
    user_pool      = string
    distribution   = string
    access_control = string
    header_policy  = string
  })
  default = null

  validation {
    condition     = var.prod_ids == null ? true : alltrue([for id in values(var.prod_ids) : can(regex("^[A-Za-z0-9_-]+$", id))])
    error_message = "Each of prod_ids must be a plain ID."
  }
}
