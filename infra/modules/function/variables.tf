variable "name" {
  description = "Name of the function, its role, and its log group, such as hs-ssom-dev-notes."
  type        = string
}

variable "zip_path" {
  description = "The bundle made by \"npm run build\"."
  type        = string
}

variable "memory_size" {
  description = "Memory in MB. Lambda gives CPU in proportion to it."
  type        = number
}

variable "timeout" {
  description = "Seconds before Lambda stops a run."
  type        = number
}

variable "environment" {
  description = "Environment variables. Never secrets (VI.2)."
  type        = map(string)
  # Not secret, but they hold names and IDs that public plan logs must not print (ADR 0024).
  sensitive = true
}

variable "statements" {
  description = "What the function may do beyond writing its own logs and traces."
  type = list(object({
    Sid      = string
    Effect   = string
    Action   = list(string)
    Resource = string
    # Named here because OpenTofu silently drops a field that a type does not name.
    Condition = optional(map(map(string)))
  }))
  default = []
}

variable "permissions_boundary_arn" {
  description = "The most this role may ever do. CI cannot create a role without it."
  type        = string
}

variable "reserved_concurrency" {
  description = "Most copies that may run at once. -1 sets no limit of its own."
  type        = number
  default     = -1
}
