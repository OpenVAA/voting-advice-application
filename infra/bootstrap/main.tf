terraform {
  required_version = "~> 1.17"

  required_providers {
    aws = {
      source  = "hashicorp/aws"
      version = "~> 6.60"
    }
  }

  # The backend is in backend.tf, kept apart so that the first apply can run with local state.
}

provider "aws" {
  region = var.aws_region

  # A shell signed in to any other account is refused before anything is read or changed.
  allowed_account_ids = [var.aws_account_id]

  default_tags {
    tags = {
      Project     = "openvaa"
      Environment = "shared"
      Root        = "bootstrap"
      ManagedBy   = "terraform"
    }
  }
}

# The account-level root. Its account-wide part is what every other root rests on: the bucket their state lives in, the monthly cost budget, the account's GitHub OIDC provider and, when var.audit_logging names a bucket, the account's log bucket and trail. Its per-deployment part comes from var.deployments: for each entry, the image registry, the execution role of the frontend's ECS task, and the plan and deploy roles GitHub Actions assumes. Every IAM resource of this layer comes from the github_oidc_provider, pipeline_roles, frontend_task_role and audit_logging modules, and this root is applied by hand only, so no workflow role can create or change IAM. The root declares no resource of its own and reads no other root's state.

locals {
  registry_names      = { for k, d in var.deployments : k => coalesce(d.registry_name, "${var.name_prefix}-${k}-frontend") }
  iam_name_prefixes   = { for k, d in var.deployments : k => coalesce(d.iam_name_prefix, "${var.name_prefix}-${k}") }
  pipeline_state_keys = { for k in keys(var.deployments) : k => "pipeline/${k}/aws/terraform.tfstate" }

  # The plan role trusts the repository's pull requests. The deploy role trusts the entry's two GitHub Environments when it names them, and otherwise each of its deploy branches by ref.
  plan_subjects = { for k, d in var.deployments : k => ["${d.subject_prefix}:pull_request"] }
  deploy_subjects = {
    for k, d in var.deployments : k => d.github_environment != null ? [
      for e in [d.github_environment, d.github_destroy_environment] : "${d.subject_prefix}:environment:${e}"
    ] : [for b in d.deploy_branches : "${d.subject_prefix}:ref:refs/heads/${b}"]
  }
}

module "state_bucket" {
  source = "../modules/state-bucket"

  bucket_name = var.state_bucket_name
}

module "budget" {
  source = "../modules/budget"

  name        = "${var.name_prefix}-monthly"
  limit_usd   = var.budget_limit_usd
  alert_email = var.alert_email
}

module "github_oidc_provider" {
  source = "../modules/github-oidc-provider"
}

module "audit_logging" {
  source = "../modules/audit-logging"
  count  = var.audit_logging == null ? 0 : 1

  bucket_name    = var.audit_logging.bucket_name
  trail_name     = "${var.name_prefix}-audit"
  retention_days = var.audit_logging.retention_days
  iam_path       = var.iam_path
  log_copy = length(var.audit_logging.log_copy_subjects) == 0 ? null : {
    oidc_provider_arn = module.github_oidc_provider.oidc_provider_arn
    subjects          = var.audit_logging.log_copy_subjects
  }
}

module "registry" {
  source   = "../modules/registry"
  for_each = var.deployments

  repository_name = local.registry_names[each.key]
}

module "frontend_task_role" {
  source   = "../modules/frontend-task-role"
  for_each = var.deployments

  name_prefix    = var.name_prefix
  iam_path       = var.iam_path
  environment    = each.key
  aws_account_id = var.aws_account_id
  aws_region     = var.aws_region
  llm_model      = each.value.llm_model
}

module "pipeline_roles" {
  source   = "../modules/pipeline-roles"
  for_each = var.deployments

  name_prefix                = var.name_prefix
  iam_name_prefix            = local.iam_name_prefixes[each.key]
  iam_path                   = var.iam_path
  environment                = each.key
  oidc_provider_arn          = module.github_oidc_provider.oidc_provider_arn
  plan_subjects              = local.plan_subjects[each.key]
  deploy_subjects            = local.deploy_subjects[each.key]
  github_repository_id       = each.value.github_repository_id
  github_repository_owner_id = each.value.github_repository_owner_id
  pipeline_state_key         = local.pipeline_state_keys[each.key]
  state_bucket_arn           = module.state_bucket.bucket_arn
  registry_arn               = module.registry[each.key].repository_arn

  aws_account_id              = var.aws_account_id
  aws_region                  = var.aws_region
  frontend_execution_role_arn = module.frontend_task_role[each.key].execution_role_arn
  frontend_task_role_arn      = module.frontend_task_role[each.key].task_role_arn
  hardening                   = each.value.hardening
  hosted_zone_id              = each.value.hosted_zone_id
  domain                      = each.value.domain
  tenant_zone                 = each.value.tenant_zone
}
