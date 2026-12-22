variable "environment" {
  description = "The environment that the CI roles manage."
  type        = string

  validation {
    condition     = contains(["dev", "prod"], var.environment)
    error_message = "environment must be dev or prod."
  }
}

variable "project" {
  description = "The beginning of every name."
  type        = string
}

variable "region" {
  description = "The project's Region."
  type        = string
}

variable "account_id" {
  description = "The AWS account, looked up by the caller and never written down."
  type        = string
}

variable "state_bucket_arn" {
  description = "The bucket that holds OpenTofu state."
  type        = string
}

variable "github_subject_prefix" {
  description = "The start of the repository's GitHub OIDC token subject. The caller validates it."
  type        = string
}
