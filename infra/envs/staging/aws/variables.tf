variable "aws_account_id" {
  description = "The AWS account this root may act on. The provider refuses credentials for any other account."
  type        = string
}

variable "aws_region" {
  description = "The AWS region of the resources of this root."
  type        = string
}

variable "environment" {
  description = "The environment name, applied to every resource as the Environment tag."
  type        = string
}

variable "name_prefix" {
  description = "Prefix of every resource name, joined with the environment name."
  type        = string
}

variable "domain" {
  description = "The domain the deployment serves, the name of the public hosted zone of the dns-mail root. The origin is served at origin.<domain>."
  type        = string
}

variable "tenant_zone" {
  description = "The zone whose every subdomain the deployment also serves, domain itself or a name under it; the frontend-service module holds its rule. Null for a deployment that serves domain alone. The deployment's Supabase root and its entry in the bootstrap root's deployment map take the same value."
  type        = string
  default     = null
}

variable "registry_url" {
  description = "URL of the image repository the bootstrap root creates, without a tag."
  type        = string
}

variable "image_digest" {
  description = "Digest of the image the service runs. Given per plan as -var image_digest=, never written to terraform.tfvars: the pipeline passes the digest it pushed, a hand plan the digest the service runs now."
  type        = string
}

variable "execution_role_arn" {
  description = "ARN of the frontend's execution role, which the bootstrap root creates and outputs as frontend_execution_role_arn."
  type        = string
}

variable "parameter_path" {
  description = "Path in the parameter store under which the task reads the entries of the module's task-environment.json whose source is \"parameter\"."
  type        = string
}

variable "environment_values" {
  description = "The value of every entry of the module's task-environment.json whose source is \"value\", by name."
  type        = map(string)
}

variable "environment_overrides" {
  description = "Values that replace entries of environment_values for one observation. Given on the command line for that apply and never in terraform.tfvars."
  type        = map(string)
  default     = {}
}

variable "omit_environment" {
  description = "Names of task-environment.json entries the task does not receive, for one observation of a rollout with a variable missing. Given on the command line for that apply and never in terraform.tfvars."
  type        = list(string)
  default     = []
}

variable "identity_provider_type" {
  description = "The identity provider of bank authentication, idura-ftn, or null, the default, for none. Set, the task receives the entries of the module's task-environment.json that name it: their values in environment_values, and their parameters created under parameter_path before the apply. The Supabase root of the same deployment then sets identity_provider with the same values."
  type        = string
  default     = null
}

variable "task_cpu" {
  description = "CPU units of one task."
  type        = number
}

variable "task_memory" {
  description = "Memory of one task, in MiB."
  type        = number
}

variable "task_floor" {
  description = "Number of tasks the service starts with."
  type        = number
}

variable "log_retention_days" {
  description = "Days the task's log lines are kept."
  type        = number
}

variable "debug_ingress_cidrs" {
  description = "Single IPv4 addresses, as /32 blocks, that may reach the load balancer directly during one observation from outside the CDN. Given on the command line for that apply and never in terraform.tfvars."
  type        = list(string)
  default     = []
}

variable "task_ceiling" {
  description = "Most tasks the service's scaling may run."
  type        = number
}

variable "relay_rate_limit" {
  description = "Opt-in rate rule on /api/usage at the CDN, as limit requests per window_seconds per viewer address. Null, the default, creates no web ACL; what switching it on needs and costs is stated on the frontend-service module's variable of the same name."
  type = object({
    limit          = number
    window_seconds = number
  })
  default  = null
  nullable = true
}

variable "managed_rules" {
  description = "How the web ACL treats a request that matches AWS's managed common or known-bad-inputs rule group: \"count\" or \"block\". The common group's body-size rule only counts in both, so the server's BODY_SIZE_LIMIT stays the one limit on a body's size. Null, the default, adds neither group. Needs hardening in the deployment's entry of the bootstrap root's map, applied first."
  type        = string
  default     = null
  nullable    = true
}

variable "security_event_alarm_threshold" {
  description = "Number of security events (failed, throttled or disallowed sign-ins and failed or throttled second factors) within five minutes above which the operator is mailed. Null, the default, creates no alarm. Needs hardening in the deployment's entry of the bootstrap root's map, applied first."
  type        = number
  default     = null
  nullable    = true
}

variable "log_bucket" {
  description = "Name of the account's log bucket, the bootstrap root's account_logs output. Set, the load balancer's access logs and the network's flow logs are written there; both hold network addresses, which are personal data. Null, the default, writes neither. Needs hardening in the deployment's entry of the bootstrap root's map, applied first."
  type        = string
  default     = null
  nullable    = true
}

variable "deletion_protection" {
  description = "Whether the load balancer refuses to be deleted. On, a destroy of this root fails until it is switched off and applied."
  type        = bool
  default     = false
}

variable "hsts_include_subdomains" {
  description = "Whether the Strict-Transport-Security header also binds every subdomain of the site's name to HTTPS for a year. Set it only when every subdomain is served over HTTPS and will stay so: a browser that has seen the header refuses plain HTTP there until the year has passed."
  type        = bool
  default     = false
}

variable "llm" {
  description = "Switches the AI features of the Admin App to Amazon Bedrock: model is the EU inference profile's id, the llm_model of the deployment's entry of the bootstrap root's map, and task_role_arn that root's frontend_task_role_arn output. infra/scripts/bootstrap-tfvars.test.ts holds the model and the role equal to that entry: llm is set exactly when the entry names llm_model. Null, the default, gives the task no role and no AI settings."
  type = object({
    model         = string
    task_role_arn = string
  })
  default  = null
  nullable = true
}

variable "stop_timeout_seconds" {
  description = "Seconds between the stop signal and the kill of the container. The frontend-service module refuses a value below SHUTDOWN_TIMEOUT plus 15 seconds."
  type        = number
  default     = 45
}

variable "scheduled_floor_changes" {
  description = "Timed changes of the scaling bounds, one scheduled action each. Given on the command line for a timed observation, or written in terraform.tfvars ahead of a known peak."
  type = list(object({
    name         = string
    schedule     = string
    min_capacity = number
    max_capacity = number
  }))
  default = []
}

variable "alert_email" {
  description = "Address the deployment alert is mailed to. Given as TF_VAR_alert_email, and never in terraform.tfvars unless it is a role address that may be public."
  type        = string
  sensitive   = true
}
