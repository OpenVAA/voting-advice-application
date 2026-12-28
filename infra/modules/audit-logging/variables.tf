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

variable "iam_path" {
  description = "Path of the log copy role and its policy."
  type        = string
  default     = "/openvaa/"
}

variable "log_copy" {
  description = "Who may copy the Supabase project's logs into the bucket: the account's GitHub OIDC provider and the token subjects of the repository's scheduled job, such as \"repo:<owner>/<repository>:ref:refs/heads/main\". Null, the default, makes no role."
  type = object({
    oidc_provider_arn = string
    subjects          = list(string)
  })
  default  = null
  nullable = true

  validation {
    condition     = var.log_copy == null ? true : length(var.log_copy.subjects) > 0 && alltrue([for s in var.log_copy.subjects : startswith(s, "repo:") && !strcontains(s, "*")])
    error_message = "log_copy.subjects must name at least one subject, each starting with \"repo:\" and holding no wildcard."
  }
}
