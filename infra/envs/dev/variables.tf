# Values are passed at run time (TF_VAR_<name>). Never commit them.

variable "alert_email" {
  description = "Address that receives alarm notifications. Pass as TF_VAR_alert_email."
  type        = string
  sensitive   = true
}
