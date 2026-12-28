variable "bucket_name" {
  description = "Name of the log bucket. S3 bucket names are global across all accounts, so the name carries the account id to stay unique."
  type        = string
}

variable "trail_name" {
  description = "Name of the account's trail."
  type        = string
  default     = "openvaa-audit"
}

variable "retention_days" {
  description = "Days after which the bucket deletes a log object. The records hold network addresses, so keep them no longer than the deployment's record of processing says."
  type        = number
  default     = 365

  validation {
    condition     = var.retention_days >= 30 && var.retention_days <= 3650 && floor(var.retention_days) == var.retention_days
    error_message = "retention_days must be a whole number from 30 to 3650."
  }
}
