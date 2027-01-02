# The Edge Functions' secrets. This resource is the only writer of them: on apply the provider deletes a remote secret that is in its state but no longer listed here, and leaves alone one it never managed, so a secret set by any other means is neither tracked nor removed.
#
# ASSETS_URL is the browser-facing origin of the Supabase API, on which `account-access` and `contestant-admin` build a mailed logo's public Storage URL. It is the `assets_url` variable, set for a project served through a custom API domain, else the project's own API origin, `https://<ref>.supabase.co`; it is always sent.
#
# FUNCTIONS_SECRET_KEY_NAME and FUNCTIONS_PUBLISHABLE_KEY_NAME, from the `functions_secret_key_name` and `functions_publishable_key_name` variables, name the entry of the SUPABASE_SECRET_KEYS and SUPABASE_PUBLISHABLE_KEYS dictionaries each function reads; both are always sent, with the value `default` unless a rotation has set another name.
#
# The functions' SMTP host, port and sender come from the `smtp` object, and their user name and password from the `smtp_user` and `smtp_password` variables. They are sent whenever `smtp` is set, whichever way the send-email hook is switched: with the hook on, the mailing functions send every mail and these are its only SMTP settings; the auth service's own SMTP settings are then not sent (see settings.tf). The six secrets `identity-callback` reads come from the `identity_provider` object and the `identity_provider_decryption_jwks` and `identity_callback_server_secret` variables, and are sent only when `identity_provider` is set; with it null, as by default, no identity-provider secret is sent and the function refuses every call. IDENTITY_MATCH_MASK, the mask `contestant-admin` shows a matched identifier under, is sent only when `identity_provider.identity_match_mask` is set; unset, the function uses its default mask. IDENTITY_CALLBACK_SERVER_SECRET must equal the frontend task's parameter of that name: the operator generates it once and gives it to both roots, neither of which reads the other. PROJECT_RESOLUTION and ADMIN_ORIGIN are sent only when `tenant_zone` is set, as the frontend-service module puts its task in host mode only then: with them the functions serve every project with a verified primary host and start its Contestant App links on that host, and start every Admin App link on the central host, https://<central_host_label>.<tenant_zone>, which `central_host_label` names as the AWS root's does; the auth service admits it through the https://*.<tenant_zone> redirect entries settings.tf writes. Without a tenant zone neither is sent and the functions serve the one project PUBLIC_PROJECT_ID names, every link on SITE_URL's origin. MAIL_REPLY_TO, the Reply-To of a project's mail when the project has no explicit contact, is sent only when `mail_reply_to` is set, and DAILY_MAIL_ALLOWANCE, the mails a project can send to many in a day, only when `daily_mail_allowance` is. The values are stored in state in plain text, which is why the persistent root keeps its state in the encrypted bucket.

locals {
  # Null unless the identity_provider object sets it; try() reads a null object as null.
  identity_match_mask = try(var.identity_provider.identity_match_mask, null)

  # The names only, built from literals and the same condition as the secrets, so they carry no sensitive mark and can be output.
  function_secret_names = concat(
    ["PUBLIC_PROJECT_ID", "SITE_URL", "ASSETS_URL", "FUNCTIONS_SECRET_KEY_NAME", "FUNCTIONS_PUBLISHABLE_KEY_NAME", "IDENTITY_CALLBACK_SERVER_SECRET"],
    var.smtp == null ? [] : ["SMTP_HOST", "SMTP_PORT", "SMTP_FROM", "SMTP_USER", "SMTP_PASS"],
    var.identity_provider == null ? [] : ["IDENTITY_PROVIDER_TYPE", "IDENTITY_PROVIDER_CLIENT_ID", "IDENTITY_PROVIDER_JWKS_URI", "IDENTITY_PROVIDER_ISSUER", "IDENTITY_PROVIDER_DECRYPTION_JWKS"],
    local.identity_match_mask == null ? [] : ["IDENTITY_MATCH_MASK"],
    var.tenant_zone == null ? [] : ["PROJECT_RESOLUTION", "ADMIN_ORIGIN"],
    var.mail_reply_to == null ? [] : ["MAIL_REPLY_TO"],
    var.daily_mail_allowance == null ? [] : ["DAILY_MAIL_ALLOWANCE"],
    local.bot_check_on ? ["BOT_CHECK_SECRET"] : [],
  )
}

resource "supabase_edge_function_secrets" "this" {
  project_ref = supabase_project.this.id
  secrets = concat(
    [
      { name = "PUBLIC_PROJECT_ID", value = var.public_project_id },
      { name = "SITE_URL", value = var.public_origin },
      { name = "ASSETS_URL", value = coalesce(var.assets_url, "https://${supabase_project.this.id}.supabase.co") },
      { name = "FUNCTIONS_SECRET_KEY_NAME", value = var.functions_secret_key_name },
      { name = "FUNCTIONS_PUBLISHABLE_KEY_NAME", value = var.functions_publishable_key_name },
      { name = "IDENTITY_CALLBACK_SERVER_SECRET", value = var.identity_callback_server_secret },
    ],
    var.smtp == null ? [] : [
      { name = "SMTP_HOST", value = var.smtp.host },
      { name = "SMTP_PORT", value = var.smtp.port },
      { name = "SMTP_FROM", value = var.smtp.admin_email },
      { name = "SMTP_USER", value = var.smtp_user },
      { name = "SMTP_PASS", value = var.smtp_password },
    ],
    var.identity_provider == null ? [] : [
      { name = "IDENTITY_PROVIDER_TYPE", value = var.identity_provider.type },
      { name = "IDENTITY_PROVIDER_CLIENT_ID", value = var.identity_provider.client_id },
      { name = "IDENTITY_PROVIDER_JWKS_URI", value = var.identity_provider.jwks_uri },
      { name = "IDENTITY_PROVIDER_ISSUER", value = var.identity_provider.issuer },
      { name = "IDENTITY_PROVIDER_DECRYPTION_JWKS", value = var.identity_provider_decryption_jwks },
    ],
    local.identity_match_mask == null ? [] : [
      { name = "IDENTITY_MATCH_MASK", value = local.identity_match_mask },
    ],
    var.tenant_zone == null ? [] : [
      { name = "PROJECT_RESOLUTION", value = "host" },
      { name = "ADMIN_ORIGIN", value = "https://${var.central_host_label}.${var.tenant_zone}" },
    ],
    var.mail_reply_to == null ? [] : [
      { name = "MAIL_REPLY_TO", value = var.mail_reply_to },
    ],
    var.daily_mail_allowance == null ? [] : [
      { name = "DAILY_MAIL_ALLOWANCE", value = tostring(var.daily_mail_allowance) },
    ],
    local.bot_check_on ? [
      { name = "BOT_CHECK_SECRET", value = var.bot_check_secret },
    ] : [],
  )
}

moved {
  from = supabase_edge_function_secrets.this[0]
  to   = supabase_edge_function_secrets.this
}
