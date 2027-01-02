# Tracked on purpose: the public record of this root's inputs. Nothing secret belongs here.
#
# The two values the task reads from the parameter store, the Supabase publishable key and the PostHog key, are named in the module's task-environment.json and created by the operator under parameter_path, never here. environment_overrides, omit_environment and debug_ingress_cidrs are given on the command line for one observation and never in this file. alert_email is given as TF_VAR_alert_email from the operator's shell. The image's digest is given per plan as -var image_digest= and is never written here.
aws_account_id = "471112560111"
aws_region     = "eu-north-1"
environment    = "staging"

name_prefix        = "openvaa"
domain             = "staging.openvaa.org"
registry_url       = "471112560111.dkr.ecr.eu-north-1.amazonaws.com/openvaa-frontend"
execution_role_arn = "arn:aws:iam::471112560111:role/openvaa/openvaa-staging-frontend-execution"
parameter_path     = "/openvaa/staging/frontend"

task_cpu           = 512
task_memory        = 1024
task_floor         = 1
task_ceiling       = 2
log_retention_days = 90

# SHUTDOWN_TIMEOUT 25, plus the 10-second analytics forward, plus 5: enough for the analytics shutdown flush, which forwards the whole queue in one request bounded by the analytics forward timeout, to complete or time out before the kill.
stop_timeout_seconds = 40

# The inputs that need `hardening` in this deployment's entry of the bootstrap root's map, applied first. The managed rules only count until their metrics have been read.
managed_rules                  = "count"
security_event_alarm_threshold = 20
log_bucket                     = "openvaa-audit-logs-471112560111"

# Deletion protection stays off: this deployment is destroyed and rebuilt for evidence runs.
deletion_protection = false

# The AI features of the Admin App call this EU inference profile of Amazon Bedrock with the task role the bootstrap root makes for the same llm_model in this deployment's entry of its map, applied first.
llm = {
  model         = "eu.anthropic.claude-haiku-4-5-20251001-v1:0"
  task_role_arn = "arn:aws:iam::471112560111:role/openvaa/openvaa-staging-frontend-task"
}

# Bank authentication through Idura's test environment. The three secrets it adds, IDENTITY_PROVIDER_DECRYPTION_JWKS, IDENTITY_CALLBACK_SERVER_SECRET and IDURA_SIGNING_JWKS, are parameters under parameter_path, never here. The Supabase root sets identity_provider with the same type, client id, jwks_uri and issuer.
identity_provider_type = "idura-ftn"

# One line per entry of task-environment.json whose source is "value".
environment_values = {
  PUBLIC_SUPABASE_URL = "https://cofbsatfrdysyphajsky.supabase.co"
  PUBLIC_PROJECT_ID   = "00000000-0000-0000-0000-000000000001"
  ORIGIN              = "https://staging.openvaa.org"
  ADDRESS_HEADER      = "x-forwarded-for"
  # Two proxies stand in front of the server, CloudFront and then the load balancer, and each appends the address it received the request from. The forwarding headers recorded on the running deployment are what confirm this number.
  XFF_DEPTH          = "2"
  KEEP_ALIVE_TIMEOUT = "65"
  HEADERS_TIMEOUT    = "66"
  BODY_SIZE_LIMIT    = "16M"
  SHUTDOWN_TIMEOUT   = "25"
  PUBLIC_LOG_LEVEL   = "warn"
  # The site key of the bot check's Turnstile widget, a public identifier. Empty leaves the check off; set it together with the Supabase root's captcha_secret.
  PUBLIC_CAPTCHA_SITE_ID           = ""
  ANALYTICS_PROVIDER               = "posthog"
  ANALYTICS_CONSENT_MODE           = "gated"
  ANALYTICS_VISIT_ID_MODE          = "memory"
  ANALYTICS_POSTHOG_HOST           = "https://eu.i.posthog.com"
  ANALYTICS_FLUSH_INTERVAL_MS      = "2000"
  ANALYTICS_RESEARCH_PRIOR_CONSENT = "false"
  DEPLOYMENT_DIAGNOSTICS           = "false"
  CONNECTED_PROGRAMS               = "false"
  # The two URLs verbatim from https://openvaa.test.idura.broker/.well-known/openid-configuration.
  PUBLIC_IDENTITY_PROVIDER_CLIENT_ID = "urn:my:application:identifier:498295"
  IDENTITY_PROVIDER_JWKS_URI         = "https://openvaa.test.idura.broker/.well-known/jwks"
  IDENTITY_PROVIDER_ISSUER           = "https://openvaa.test.idura.broker"
  IDURA_DOMAIN                       = "openvaa.test.idura.broker"
  # The kid of this deployment's own signing key, the one in IDURA_SIGNING_JWKS, whose public half is registered in the Idura dashboard. Not a kid of Idura's own keys at IDENTITY_PROVIDER_JWKS_URI.
  IDURA_SIGNING_KEY_KID = "openvaa-signing-1"
}
