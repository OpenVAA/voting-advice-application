# The persistent staging Supabase project. The project is created by hand and imported into this root; Terraform never creates or deletes it. A plan of this root that shows a creation, a destroy or a replacement of the project is never applied. This root is applied by hand from an operator's shell, and its state key sits under the hand/ prefix, which the pipeline's roles cannot read.
terraform {
  required_version = "~> 1.17"

  required_providers {
    # Exact: the runbook's stop rules on decoding and import rest on a reading of this version's source. Raise it together with a new reading of those paths.
    supabase = {
      source  = "supabase/supabase"
      version = "= 1.11.0"
    }
  }

  # Literal on purpose: no variable, no partial configuration and no -backend-config, so that this root can never be paired with another root's state key. The S3 backend reads AWS credentials from the operator's shell by itself, so this root declares no AWS provider.
  backend "s3" {
    bucket       = "openvaa-tfstate-471112560111"
    key          = "hand/staging/supabase/terraform.tfstate"
    region       = "eu-north-1"
    encrypt      = true
    use_lockfile = true
  }
}

# The provider reads SUPABASE_ACCESS_TOKEN from the environment of the operator's shell.
provider "supabase" {}

# The project already exists and is only ever imported. Against a state that lacks it, this block plans an import instead of a creation, and a ref that names no project fails the plan. Once the project is in state, the block plans nothing.
import {
  to = module.supabase.supabase_project.this
  id = var.project_ref
}

module "supabase" {
  source = "../../../modules/supabase"

  organization_id          = var.organization_id
  project_name             = var.project_name
  region                   = var.region
  database_password        = var.database_password
  public_origin            = var.public_origin
  assets_url               = var.assets_url
  tenant_zone              = var.tenant_zone
  enable_access_token_hook = var.enable_access_token_hook
  enable_send_email_hook   = var.enable_send_email_hook
  auth_rate_limits         = var.auth_rate_limits
  smtp                     = var.smtp
  smtp_user                = var.smtp_user
  smtp_password            = var.smtp_password
  mail_reply_to            = var.mail_reply_to
  daily_mail_allowance     = var.daily_mail_allowance
  bot_check_secret         = var.bot_check_secret
  public_project_id        = var.public_project_id

  identity_provider                 = var.identity_provider
  identity_provider_decryption_jwks = var.identity_provider_decryption_jwks
  identity_callback_server_secret   = var.identity_callback_server_secret

  legacy_api_keys_enabled = var.legacy_api_keys_enabled

  functions_secret_key_name      = var.functions_secret_key_name
  functions_publishable_key_name = var.functions_publishable_key_name
}

output "project_ref" {
  description = "Reference of the imported project."
  value       = module.supabase.project_ref
}

output "managed_auth_keys" {
  description = "Names of the auth settings the module sends, sorted."
  value       = module.supabase.managed_auth_keys
}

output "managed_api_keys" {
  description = "Names of the API settings the module sends, sorted."
  value       = module.supabase.managed_api_keys
}

output "managed_function_secret_names" {
  description = "Names of the Edge Function secrets the module sets, sorted; names only."
  value       = module.supabase.managed_function_secret_names
}
