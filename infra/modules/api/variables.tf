variable "name_prefix" {
  description = "Prefix for resource names, such as hs-ssom-dev."
  type        = string
}

variable "environment" {
  description = "Environment name, used to label metrics."
  type        = string
}

variable "token_issuer" {
  description = "The user pool whose tokens the API accepts."
  type        = string
}

variable "client_id" {
  description = "The app client whose tokens the API accepts."
  type        = string
}

variable "user_pool_id" {
  description = "The user pool, which the account function asks about accounts."
  type        = string
}

variable "user_pool_arn" {
  type = string
}

variable "notes_table_name" {
  type = string
}

variable "notes_table_arn" {
  type = string
}

variable "notes_zip_path" {
  description = "The bundle made by \"npm run build\"."
  type        = string
}

variable "permissions_boundary_arn" {
  type = string
}

variable "people_table_name" {
  type = string
}

variable "people_table_arn" {
  type = string
}

variable "admin_zip_path" {
  description = "The bundle made by \"npm run build\"."
  type        = string
}

variable "class_delete_zip_path" {
  description = "The bundle made by \"npm run build\"."
  type        = string
}

variable "people_zip_path" {
  description = "The bundle made by \"npm run build\"."
  type        = string
}

variable "courses_table_name" {
  type = string
}

variable "courses_table_arn" {
  type = string
}

variable "courses_zip_path" {
  description = "The bundle made by \"npm run build\"."
  type        = string
}

variable "files_bucket_name" {
  description = "The private bucket of course documents."
  type        = string
}

variable "files_bucket_arn" {
  type = string
}

variable "shared_bucket_name" {
  description = "The private bucket of shared content, with people's pictures (ADR 0032)."
  type        = string
}

variable "shared_bucket_arn" {
  type = string
}
