# The settings this module sends, built from hosted-settings.json and the variables. tests/settings.tftest.hcl checks that they keep their types and hold the JSON's values.
#
# hosted-settings.json holds every hosted value that is compared with the local configuration. The HCL adds only what depends on the environment: the site address, the redirect allow list built from the public origin and the tenant zone, the rate limits, and the SMTP settings.
#
# A type trap: a conditional whose other branch is an empty object makes Terraform unify both branches into a map of strings, so booleans and numbers arrive as "true" and "100" and still validate. Optional groups are therefore filtered key by key with a `for` expression, or are `cond ? object : null` inside `merge`, which skips a null argument.

locals {
  hosted = jsondecode(file("${path.module}/hosted-settings.json"))

  # The access-token hook keys, sent only while that hook is switched on.
  auth_hook = { for k, v in local.hosted.auth_hook : k => v if var.enable_access_token_hook }

  # The send-email hook keys, sent only while that hook is switched on: a switch of its own, outside the access-token hook's. While this hook is on, the auth service sends no mail of its own (the hook's function takes every mail and sends none; the application's own function sends the mails).
  auth_send_email_hook = { for k, v in local.hosted.auth_send_email_hook : k => v if var.enable_send_email_hook }

  # Whether the auth service's own SMTP settings are sent: only while `smtp` is set and the send-email hook is off. While the hook is on, those settings would govern no mail, so neither they, the SMTP user name and password, nor the mail rate limit are sent, and their hosted values stay as they are. `smtp` still configures the Edge Functions' mail in function-secrets.tf either way.
  auth_smtp_sent = var.smtp != null && !var.enable_send_email_hook

  # The rate limits. The mail limit applies to mail the auth service sends itself, so it is sent only together with the SMTP settings.
  auth_rate_limits = {
    for k, v in var.auth_rate_limits : k => v
    if local.auth_smtp_sent || k != "rate_limit_email_sent"
  }

  # The origins a sign-in link may redirect to: the public origin and, with a tenant zone, any one label under it. The wildcard entry is matched as text and is not the boundary of a tenant host.
  redirect_origins = concat([var.public_origin], [for zone in [var.tenant_zone] : "https://*.${zone}" if zone != null])

  # The site address is the public origin. The redirect allow list is each redirect origin followed by each callback path, the public origin's entries first.
  auth_origin = {
    site_url = var.public_origin
    uri_allow_list = join(",", flatten([
      for origin in local.redirect_origins : [for p in local.hosted.redirect_callback_paths : "${origin}${p}"]
    ]))
  }

  # The SMTP settings without the user name and the password, which a settings resource of its own sends.
  auth_smtp = local.auth_smtp_sent ? {
    smtp_host        = var.smtp.host
    smtp_port        = var.smtp.port
    smtp_admin_email = var.smtp.admin_email
    smtp_sender_name = var.smtp.sender_name
  } : null

  # Whether the bot check is on. The flag says nothing of the secret's value, so it carries no sensitive mark and the settings' diff stays readable.
  bot_check_on = nonsensitive(var.bot_check_secret != null)

  # The auth service's own bot check, without its secret, which a settings resource of its own sends. The provider is named also while the check is off, where it decides nothing.
  auth_captcha = {
    security_captcha_enabled  = local.bot_check_on
    security_captcha_provider = "turnstile"
  }

  auth = merge(
    local.hosted.auth,
    local.auth_hook,
    local.auth_send_email_hook,
    local.auth_rate_limits,
    local.auth_origin,
    local.auth_smtp,
    local.auth_captcha,
  )

  api = local.hosted.api
}
