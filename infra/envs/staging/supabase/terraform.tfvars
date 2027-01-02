# Non-secret inputs of the persistent staging project's root. This file is tracked and public.
#
# The project ref, the organisation slug, the project name and the region are the persistent project's, as its import read them. A value in this file takes precedence over a TF_VAR_ value of the same name.
#
# The smtp object is set, with the port measured from a hosted function; with the send-email hook on it configures the Edge Functions' mail only. Because this file sets smtp, a plan without TF_VAR_smtp_user and TF_VAR_smtp_password fails.
#
# The access token (SUPABASE_ACCESS_TOKEN), the database password (TF_VAR_database_password), the SMTP user name (TF_VAR_smtp_user, the access key id of the SES SMTP user) and the SMTP password (TF_VAR_smtp_password) are never written to this file.

public_origin            = "https://staging.openvaa.org"
enable_access_token_hook = true
enable_send_email_hook   = true

project_ref     = "cofbsatfrdysyphajsky"
organization_id = "gulgrbzofwnwepdnrgrl"
project_name    = "openvaa-staging"
region          = "eu-north-1"

smtp = {
  host = "email-smtp.eu-north-1.amazonaws.com"
  # The port a hosted Edge Function can send mail through.
  port        = "2587"
  admin_email = "noreply@staging.openvaa.org"
  sender_name = "OpenVAA"
}

# The password sign-ins and the session refreshes of every candidate reach the auth service from the frontend task's address, so one per-address token budget serves them all. 600 in five minutes (120 a minute, bursts of 30) covers a peak of 50 sign-ins a minute, each with a refresh after an invitation is claimed, and the hourly refreshes of the first hour's sessions. Every other limit keeps the module's default. See phase 207.
auth_rate_limits = {
  rate_limit_token_refresh = 600
}

# The id of the project the bootstrap creates by default, the same on the throwaway and the persistent project. It is sent to the Edge Functions as PUBLIC_PROJECT_ID.
public_project_id = "00000000-0000-0000-0000-000000000001"

# Bank authentication through Idura's test environment, the same values as the AWS root's. The decryption keys are TF_VAR_identity_provider_decryption_jwks from the operator's shell, never here, as is the server's secret every deployment has, TF_VAR_identity_callback_server_secret.
identity_provider = {
  type      = "idura-ftn"
  client_id = "urn:my:application:identifier:498295"
  jwks_uri  = "https://openvaa.test.idura.broker/.well-known/jwks"
  issuer    = "https://openvaa.test.idura.broker"
}

# The project's legacy anon and service_role keys are disabled: the deployment runs on the publishable and secret keys. Setting this to true and applying enables the legacy keys again.
legacy_api_keys_enabled = false

# The API keys the Edge Functions read, by name: the entries of SUPABASE_PUBLISHABLE_KEYS and SUPABASE_SECRET_KEYS sent to them as FUNCTIONS_PUBLISHABLE_KEY_NAME and FUNCTIONS_SECRET_KEY_NAME. A rotation creates a key under a new name and changes these to it before the old key is deleted. Apply only a name that a key of that kind on the project has: a name no key of that kind has makes the functions throw an error naming the variable and the entry.
functions_publishable_key_name = "publishable_2026_11"
functions_secret_key_name      = "secret_2026_11"
