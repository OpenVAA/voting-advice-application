variable "name_prefix" {
  description = "Prefix of the names of the role and the policy this module creates."
  type        = string
}

variable "iam_path" {
  description = "IAM path of the role and the customer-managed policy."
  type        = string
}

variable "environment" {
  description = "Name of the environment whose frontend task uses the role. The role reads the parameters under /openvaa/<environment>/frontend only."
  type        = string
}

variable "aws_account_id" {
  description = "The AWS account that holds the frontend's parameters, used in their ARN."
  type        = string
}

variable "aws_region" {
  description = "The AWS region that holds the frontend's parameters, used in their ARN and in the condition that limits decryption to calls made through SSM."
  type        = string
}

variable "llm_model" {
  description = "Id of the EU inference profile of Amazon Bedrock the frontend's AI features call, such as eu.anthropic.claude-haiku-5-5. Set, the module makes a task role that may invoke that profile and nothing else. Null, the default, makes no task role."
  type        = string
  default     = null
  nullable    = true

  validation {
    condition     = var.llm_model == null ? true : can(regex("^eu\\.[a-z0-9.:-]+$", var.llm_model))
    error_message = "llm_model must be an EU inference profile id: eu. followed by lower-case letters, digits, dots, colons and hyphens."
  }
}
