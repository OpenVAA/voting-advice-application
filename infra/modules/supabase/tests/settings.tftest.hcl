# The settings the module sends keep their types, and what they hold is hosted-settings.json.
#
# A conditional whose other branch is an empty object makes Terraform unify both branches into a map of strings: booleans and numbers then arrive as "true" and "3600", `validate` still passes, and the hosted API refuses or misreads the value. The assertions compare the decoded settings with `==`, which is type-strict, so a quoted value fails them. The provider is mocked: no run needs credentials, state or network beyond `init`.
#
# The rate-limit override run sets one limit as a root does and checks that it is sent as a bare number while the other limits keep the module's defaults.
#
# The SMTP runs cover both sides of the send-email hook: with the hook on, `smtp` configures only the Edge Functions' mail, and no SMTP key, credential or mail rate limit reaches the auth settings; with it off, the auth service's SMTP settings are sent too, the user name and the password through their own settings resource.
#
# The identity-provider runs cover both sides of `identity_provider`: null sends no identity-provider secret, and set sends the six `identity-callback` reads, each with its variable's value. `identity_provider.identity_match_mask` is sent as IDENTITY_MATCH_MASK only when set, and a value the function would not read in full (not a JSON object, a key other than keepStart, keepEnd and mask, or a field of the wrong type) fails the plan on the variable.
#
# Every run sends ASSETS_URL: the project's API origin built on its ref, unless `assets_url` sets another.
#
# The key-name runs cover FUNCTIONS_SECRET_KEY_NAME and FUNCTIONS_PUBLISHABLE_KEY_NAME: every run sends both, with `default` unless a run sets another name, a rotated name is sent as given, and a name the platform would refuse fails the plan on its variable.
#
# Run with `terraform -chdir=infra/modules/supabase init -backend=false -lockfile=readonly` and then `terraform -chdir=infra/modules/supabase test`.

mock_provider "supabase" {}

# The project's ref is known at plan time, so ASSETS_URL, which is built on it, can be compared with its expected value.
override_resource {
  target          = supabase_project.this
  override_during = plan
  values = {
    id = "exampleref"
  }
}

variables {
  organization_id   = "example-org"
  project_name      = "example-project"
  region            = "eu-north-1"
  database_password = "unused-placeholder"
  public_origin     = "https://staging.example.org"
  public_project_id = "00000000-0000-0000-0000-000000000001"

  identity_callback_server_secret = "0123456789abcdef0123456789abcdef"
}

run "defaults" {
  command = plan

  assert {
    condition = length([
      for k, v in jsondecode(supabase_settings.this.auth) : k
      if try(v == tostring(v), false) && can(regex("^(true|false|-?[0-9]+(\\.[0-9]+)?)$", v))
    ]) == 0
    error_message = "An auth setting holds a quoted boolean or number."
  }

  assert {
    condition = length([
      for k, v in jsondecode(supabase_settings.this.api) : k
      if try(v == tostring(v), false) && can(regex("^(true|false|-?[0-9]+(\\.[0-9]+)?)$", v))
    ]) == 0
    error_message = "An API setting holds a quoted boolean or number."
  }

  assert {
    condition     = jsondecode(supabase_settings.this.auth).hook_custom_access_token_enabled == true && jsondecode(supabase_settings.this.auth).hook_send_email_enabled == true
    error_message = "An enabled key of a hook is missing or is not a bare true."
  }

  assert {
    condition     = try(jsondecode(supabase_settings.this.auth).jwt_exp == tonumber(jsondecode(supabase_settings.this.auth).jwt_exp), false)
    error_message = "jwt_exp is missing or is not a bare number."
  }

  assert {
    condition = alltrue([
      for k in ["rate_limit_otp", "rate_limit_verify", "rate_limit_token_refresh", "rate_limit_anonymous_users", "rate_limit_sms_sent", "rate_limit_web3"] :
      try(jsondecode(supabase_settings.this.auth)[k] == tonumber(jsondecode(supabase_settings.this.auth)[k]), false)
    ])
    error_message = "A rate limit is missing or is not a bare number."
  }

  assert {
    condition = length(setintersection(
      keys(jsondecode(supabase_settings.this.auth)),
      ["rate_limit_email_sent", "smtp_host", "smtp_port", "smtp_user", "smtp_admin_email", "smtp_sender_name", "smtp_pass"],
    )) == 0
    error_message = "The mail rate limit or an SMTP key is sent although smtp is null."
  }

  assert {
    condition     = length(supabase_settings.smtp_secret) == 0 && sort([for s in supabase_edge_function_secrets.this.secrets : s.name]) == sort(["PUBLIC_PROJECT_ID", "SITE_URL", "ASSETS_URL", "FUNCTIONS_SECRET_KEY_NAME", "FUNCTIONS_PUBLISHABLE_KEY_NAME", "IDENTITY_CALLBACK_SERVER_SECRET"])
    error_message = "An SMTP credential or an SMTP function secret is sent although smtp is null, or a key-name secret is missing."
  }

  assert {
    condition     = output.managed_function_secret_names == sort([for s in supabase_edge_function_secrets.this.secrets : s.name])
    error_message = "managed_function_secret_names does not name the function secrets that are sent."
  }

  assert {
    condition = {
      for s in supabase_edge_function_secrets.this.secrets : s.name => nonsensitive(s.value)
      if contains(["FUNCTIONS_SECRET_KEY_NAME", "FUNCTIONS_PUBLISHABLE_KEY_NAME"], s.name)
      } == {
      FUNCTIONS_SECRET_KEY_NAME      = "default"
      FUNCTIONS_PUBLISHABLE_KEY_NAME = "default"
    }
    error_message = "A key-name secret is missing or does not hold the default name `default`."
  }

  assert {
    condition = alltrue([
      for group in ["auth", "auth_hook", "auth_send_email_hook"] :
      { for k, v in jsondecode(file("${path.module}/hosted-settings.json"))[group] : k => try(jsondecode(supabase_settings.this.auth)[k], null) } == jsondecode(file("${path.module}/hosted-settings.json"))[group]
    ])
    error_message = "A key of the JSON's auth, auth_hook or auth_send_email_hook group is missing from the auth settings or encoded with another value or type."
  }

  assert {
    condition     = jsondecode(supabase_settings.this.api) == jsondecode(file("${path.module}/hosted-settings.json")).api
    error_message = "The API settings are not the JSON's api group, with its values and types."
  }

  assert {
    condition     = jsondecode(supabase_settings.this.auth).site_url == var.public_origin
    error_message = "site_url is not the public origin."
  }

  assert {
    condition     = length(jsondecode(file("${path.module}/hosted-settings.json")).redirect_callback_paths) > 0
    error_message = "The JSON holds no redirect path."
  }

  assert {
    condition     = jsondecode(supabase_settings.this.auth).uri_allow_list == "https://staging.example.org/auth/confirm,https://staging.example.org/*/auth/confirm"
    error_message = "With tenant_zone unset uri_allow_list must be the public origin's two confirm-page entries and nothing else."
  }

  assert {
    condition     = tolist(output.redirect_allow_list) == tolist(["https://staging.example.org/auth/confirm", "https://staging.example.org/*/auth/confirm"])
    error_message = "redirect_allow_list is not the two entries of uri_allow_list, in order."
  }
}

run "tenant_zone" {
  command = plan

  variables {
    tenant_zone = "vaa.staging.example.org"
  }

  assert {
    condition     = jsondecode(supabase_settings.this.auth).uri_allow_list == "https://staging.example.org/auth/confirm,https://staging.example.org/*/auth/confirm,https://*.vaa.staging.example.org/auth/confirm,https://*.vaa.staging.example.org/*/auth/confirm"
    error_message = "With tenant_zone set uri_allow_list must be the public origin's two confirm-page entries followed by the same two paths on https://*.<tenant_zone>."
  }

  assert {
    condition = tolist(output.redirect_allow_list) == tolist([
      "https://staging.example.org/auth/confirm",
      "https://staging.example.org/*/auth/confirm",
      "https://*.vaa.staging.example.org/auth/confirm",
      "https://*.vaa.staging.example.org/*/auth/confirm",
    ])
    error_message = "redirect_allow_list is not the four entries of uri_allow_list, in order."
  }

  assert {
    condition     = jsondecode(supabase_settings.this.auth).site_url == "https://staging.example.org"
    error_message = "A tenant zone must leave site_url the public origin."
  }

  assert {
    condition = length([
      for k, v in jsondecode(supabase_settings.this.auth) : k
      if try(v == tostring(v), false) && can(regex("^(true|false|-?[0-9]+(\\.[0-9]+)?)$", v))
    ]) == 0
    error_message = "An auth setting holds a quoted boolean or number."
  }

  assert {
    condition = alltrue([
      for group in ["auth", "auth_hook", "auth_send_email_hook"] :
      { for k, v in jsondecode(file("${path.module}/hosted-settings.json"))[group] : k => try(jsondecode(supabase_settings.this.auth)[k], null) } == jsondecode(file("${path.module}/hosted-settings.json"))[group]
    ])
    error_message = "A key of the JSON's auth, auth_hook or auth_send_email_hook group is missing from the auth settings or encoded with another value or type."
  }

  assert {
    condition     = { for s in supabase_edge_function_secrets.this.secrets : s.name => nonsensitive(s.value) if s.name == "SITE_URL" } == { SITE_URL = "https://staging.example.org" }
    error_message = "A tenant zone must leave the Edge Functions' SITE_URL the public origin."
  }
}

run "tenant_zone_refuses_a_wildcard" {
  command = plan

  variables {
    tenant_zone = "*.vaa.example.org"
  }

  expect_failures = [var.tenant_zone]
}

run "tenant_zone_refuses_a_scheme" {
  command = plan

  variables {
    tenant_zone = "https://vaa.example.org"
  }

  expect_failures = [var.tenant_zone]
}

run "tenant_zone_refuses_upper_case" {
  command = plan

  variables {
    tenant_zone = "Vaa.Example.org"
  }

  expect_failures = [var.tenant_zone]
}

run "tenant_zone_refuses_a_trailing_dot" {
  command = plan

  variables {
    tenant_zone = "vaa.example.org."
  }

  expect_failures = [var.tenant_zone]
}

run "tenant_zone_refuses_a_single_label" {
  command = plan

  variables {
    tenant_zone = "vaa"
  }

  expect_failures = [var.tenant_zone]
}

run "auth_rate_limit_override_is_sent" {
  command = plan

  variables {
    auth_rate_limits = {
      rate_limit_token_refresh = 600
    }
  }

  assert {
    condition     = jsondecode(supabase_settings.this.auth).rate_limit_token_refresh == 600
    error_message = "The overridden token limit is missing or is not the bare number 600."
  }

  assert {
    condition     = jsondecode(supabase_settings.this.auth).rate_limit_otp == 30 && jsondecode(supabase_settings.this.auth).rate_limit_verify == 30
    error_message = "Overriding one rate limit changed another: the OTP and verify limits are not their defaults of 30."
  }
}

run "hook_off" {
  command = plan

  variables {
    enable_access_token_hook = false
  }

  assert {
    condition = length([
      for k, v in jsondecode(supabase_settings.this.auth) : k
      if try(v == tostring(v), false) && can(regex("^(true|false|-?[0-9]+(\\.[0-9]+)?)$", v))
    ]) == 0
    error_message = "An auth setting holds a quoted boolean or number."
  }

  assert {
    condition = length(setintersection(
      keys(jsondecode(supabase_settings.this.auth)),
      ["hook_custom_access_token_enabled", "hook_custom_access_token_uri"],
    )) == 0
    error_message = "An access-token hook key is sent although that hook is off."
  }

  assert {
    condition     = jsondecode(supabase_settings.this.auth).hook_send_email_enabled == true && can(jsondecode(supabase_settings.this.auth).hook_send_email_uri)
    error_message = "The send-email hook keys are missing, or its enabled key is not a bare true."
  }
}

run "send_email_hook_off" {
  command = plan

  variables {
    enable_send_email_hook = false
  }

  assert {
    condition = length([
      for k, v in jsondecode(supabase_settings.this.auth) : k
      if try(v == tostring(v), false) && can(regex("^(true|false|-?[0-9]+(\\.[0-9]+)?)$", v))
    ]) == 0
    error_message = "An auth setting holds a quoted boolean or number."
  }

  assert {
    condition = length(setintersection(
      keys(jsondecode(supabase_settings.this.auth)),
      ["hook_send_email_enabled", "hook_send_email_uri"],
    )) == 0
    error_message = "A send-email hook key is sent although that hook is off."
  }

  assert {
    condition     = jsondecode(supabase_settings.this.auth).hook_custom_access_token_enabled == true && can(jsondecode(supabase_settings.this.auth).hook_custom_access_token_uri)
    error_message = "The access-token hook keys are missing, or its enabled key is not a bare true."
  }

  assert {
    condition = length(setintersection(
      keys(jsondecode(supabase_settings.this.auth)),
      ["rate_limit_email_sent", "smtp_host", "smtp_port", "smtp_user", "smtp_admin_email", "smtp_sender_name", "smtp_pass"],
    )) == 0 && length(supabase_settings.smtp_secret) == 0
    error_message = "The mail rate limit or an SMTP key is sent although smtp is null."
  }
}

run "smtp_with_send_email_hook" {
  command = plan

  variables {
    smtp = {
      host        = "smtp.example.org"
      port        = "587"
      admin_email = "noreply@example.org"
      sender_name = "Example"
    }
    smtp_user     = "example-user"
    smtp_password = "unused-placeholder"
  }

  assert {
    condition = length([
      for k, v in jsondecode(supabase_settings.this.auth) : k
      if try(v == tostring(v), false) && can(regex("^(true|false|-?[0-9]+(\\.[0-9]+)?)$", v))
    ]) == 0
    error_message = "An auth setting holds a quoted boolean or number."
  }

  assert {
    condition     = jsondecode(supabase_settings.this.auth).hook_send_email_enabled == true
    error_message = "The send-email hook is not switched on."
  }

  assert {
    condition = length(setintersection(
      keys(jsondecode(supabase_settings.this.auth)),
      ["rate_limit_email_sent", "smtp_host", "smtp_port", "smtp_user", "smtp_admin_email", "smtp_sender_name", "smtp_pass"],
    )) == 0
    error_message = "The mail rate limit or an auth SMTP key is sent although the send-email hook is on."
  }

  assert {
    condition     = length(supabase_settings.smtp_secret) == 0
    error_message = "The SMTP credential is sent to the auth settings although the send-email hook is on."
  }

  assert {
    condition     = sort([for s in supabase_edge_function_secrets.this.secrets : s.name]) == sort(["PUBLIC_PROJECT_ID", "SITE_URL", "ASSETS_URL", "FUNCTIONS_SECRET_KEY_NAME", "FUNCTIONS_PUBLISHABLE_KEY_NAME", "IDENTITY_CALLBACK_SERVER_SECRET", "SMTP_HOST", "SMTP_PORT", "SMTP_FROM", "SMTP_USER", "SMTP_PASS"])
    error_message = "The Edge Function secrets are not the project id, the site address, the two key names and the five SMTP secrets."
  }

  assert {
    condition     = output.managed_function_secret_names == sort([for s in supabase_edge_function_secrets.this.secrets : s.name])
    error_message = "managed_function_secret_names does not name the function secrets that are sent."
  }

  assert {
    condition = alltrue([
      for s in supabase_edge_function_secrets.this.secrets :
      nonsensitive(s.value) == lookup({
        PUBLIC_PROJECT_ID               = "00000000-0000-0000-0000-000000000001"
        SITE_URL                        = "https://staging.example.org"
        ASSETS_URL                      = "https://exampleref.supabase.co"
        FUNCTIONS_SECRET_KEY_NAME       = "default"
        FUNCTIONS_PUBLISHABLE_KEY_NAME  = "default"
        IDENTITY_CALLBACK_SERVER_SECRET = "0123456789abcdef0123456789abcdef"
        SMTP_HOST                       = "smtp.example.org"
        SMTP_PORT                       = "587"
        SMTP_FROM                       = "noreply@example.org"
        SMTP_USER                       = "example-user"
        SMTP_PASS                       = "unused-placeholder"
      }, s.name, null)
    ])
    error_message = "A function secret does not hold its variable's value."
  }
}

run "assets_url_replaces_the_projects_own_origin" {
  command = plan

  variables {
    assets_url = "https://api.example.org"
  }

  assert {
    condition     = one([for s in supabase_edge_function_secrets.this.secrets : nonsensitive(s.value) if s.name == "ASSETS_URL"]) == "https://api.example.org"
    error_message = "ASSETS_URL does not hold the assets_url variable's value."
  }
}

run "smtp_without_send_email_hook" {
  command = plan

  variables {
    enable_send_email_hook = false
    smtp = {
      host        = "smtp.example.org"
      port        = "587"
      admin_email = "noreply@example.org"
      sender_name = "Example"
    }
    smtp_user     = "example-user"
    smtp_password = "unused-placeholder"
  }

  assert {
    condition = length([
      for k, v in jsondecode(supabase_settings.this.auth) : k
      if k != "smtp_port" && try(v == tostring(v), false) && can(regex("^(true|false|-?[0-9]+(\\.[0-9]+)?)$", v))
    ]) == 0
    error_message = "An auth setting other than smtp_port holds a quoted boolean or number."
  }

  assert {
    condition     = try(jsondecode(supabase_settings.this.auth).rate_limit_email_sent == tonumber(jsondecode(supabase_settings.this.auth).rate_limit_email_sent), false)
    error_message = "The mail rate limit is missing or is not a bare number."
  }

  assert {
    condition = (
      try(jsondecode(supabase_settings.this.auth).smtp_host, null) == "smtp.example.org" &&
      try(jsondecode(supabase_settings.this.auth).smtp_admin_email, null) == "noreply@example.org" &&
      try(jsondecode(supabase_settings.this.auth).smtp_sender_name, null) == "Example"
    )
    error_message = "An SMTP key is missing or does not hold the smtp object's value."
  }

  assert {
    condition     = try(jsondecode(supabase_settings.this.auth).smtp_port, null) == "587"
    error_message = "smtp_port is missing or is not the string the hosted API takes."
  }

  assert {
    condition = length(setintersection(
      keys(jsondecode(supabase_settings.this.auth)),
      ["smtp_user", "smtp_pass"],
    )) == 0
    error_message = "smtp_user or smtp_pass is sent in the main auth settings."
  }

  assert {
    condition     = length(supabase_settings.smtp_secret) == 1
    error_message = "The SMTP credential's settings resource is not planned although smtp is set and the send-email hook is off."
  }

  assert {
    condition     = nonsensitive(jsondecode(supabase_settings.smtp_secret[0].auth)) == { smtp_user = "example-user", smtp_pass = "unused-placeholder" }
    error_message = "The SMTP credential's settings resource does not send exactly smtp_user and smtp_pass."
  }
}

run "identity_provider_set" {
  command = plan

  variables {
    identity_provider = {
      type      = "idura-ftn"
      client_id = "example-client"
      jwks_uri  = "https://example.idura.broker/.well-known/jwks"
      issuer    = "https://example.idura.broker"
    }
    identity_provider_decryption_jwks = "[{\"kty\":\"RSA\"}]"
    identity_callback_server_secret   = "0123456789abcdef0123456789abcdef"
  }

  assert {
    condition     = sort([for s in supabase_edge_function_secrets.this.secrets : s.name]) == sort(["PUBLIC_PROJECT_ID", "SITE_URL", "ASSETS_URL", "FUNCTIONS_SECRET_KEY_NAME", "FUNCTIONS_PUBLISHABLE_KEY_NAME", "IDENTITY_PROVIDER_TYPE", "IDENTITY_PROVIDER_CLIENT_ID", "IDENTITY_PROVIDER_JWKS_URI", "IDENTITY_PROVIDER_ISSUER", "IDENTITY_PROVIDER_DECRYPTION_JWKS", "IDENTITY_CALLBACK_SERVER_SECRET"])
    error_message = "The Edge Function secrets are not the project id, the site address, the two key names and the six identity-provider secrets."
  }

  assert {
    condition     = output.managed_function_secret_names == sort([for s in supabase_edge_function_secrets.this.secrets : s.name])
    error_message = "managed_function_secret_names does not name the function secrets that are sent."
  }

  assert {
    condition = alltrue([
      for s in supabase_edge_function_secrets.this.secrets :
      nonsensitive(s.value) == lookup({
        PUBLIC_PROJECT_ID                 = "00000000-0000-0000-0000-000000000001"
        SITE_URL                          = "https://staging.example.org"
        ASSETS_URL                        = "https://exampleref.supabase.co"
        FUNCTIONS_SECRET_KEY_NAME         = "default"
        FUNCTIONS_PUBLISHABLE_KEY_NAME    = "default"
        IDENTITY_PROVIDER_TYPE            = "idura-ftn"
        IDENTITY_PROVIDER_CLIENT_ID       = "example-client"
        IDENTITY_PROVIDER_JWKS_URI        = "https://example.idura.broker/.well-known/jwks"
        IDENTITY_PROVIDER_ISSUER          = "https://example.idura.broker"
        IDENTITY_PROVIDER_DECRYPTION_JWKS = "[{\"kty\":\"RSA\"}]"
        IDENTITY_CALLBACK_SERVER_SECRET   = "0123456789abcdef0123456789abcdef"
      }, s.name, null)
    ])
    error_message = "A function secret does not hold its variable's value."
  }
}

run "identity_provider_without_a_module_is_refused" {
  command = plan

  variables {
    identity_provider = {
      type      = "signicat-ftn"
      client_id = "example-client"
      jwks_uri  = "https://example.org/.well-known/jwks"
      issuer    = "https://example.org"
    }
    identity_provider_decryption_jwks = "[{\"kty\":\"RSA\"}]"
    identity_callback_server_secret   = "0123456789abcdef0123456789abcdef"
  }

  expect_failures = [var.identity_provider]
}

run "daily_mail_allowance_is_sent_only_when_set" {
  command = plan

  variables {
    daily_mail_allowance = 2500
  }

  assert {
    condition     = [for s in supabase_edge_function_secrets.this.secrets : nonsensitive(s.value) if s.name == "DAILY_MAIL_ALLOWANCE"] == ["2500"]
    error_message = "DAILY_MAIL_ALLOWANCE is not sent once with daily_mail_allowance's value."
  }

  assert {
    condition     = contains(output.managed_function_secret_names, "DAILY_MAIL_ALLOWANCE")
    error_message = "managed_function_secret_names does not name DAILY_MAIL_ALLOWANCE although it is sent."
  }
}

run "the_bot_check_is_off_without_a_secret" {
  command = plan

  assert {
    condition     = jsondecode(supabase_settings.this.auth).security_captcha_enabled == false
    error_message = "The auth service's bot check is not switched off although bot_check_secret is null."
  }

  assert {
    condition     = length(supabase_settings.bot_check_secret) == 0 && !contains(output.managed_function_secret_names, "BOT_CHECK_SECRET")
    error_message = "A bot check secret is sent although bot_check_secret is null."
  }
}

run "the_bot_check_is_on_with_a_secret" {
  command = plan

  variables {
    bot_check_secret = "unused-placeholder"
  }

  assert {
    condition     = jsondecode(supabase_settings.this.auth).security_captcha_enabled == true && jsondecode(supabase_settings.this.auth).security_captcha_provider == "turnstile"
    error_message = "The auth service's bot check is not switched on with Turnstile although bot_check_secret is set."
  }

  assert {
    condition     = !contains(keys(jsondecode(supabase_settings.this.auth)), "security_captcha_secret") && nonsensitive(jsondecode(supabase_settings.bot_check_secret[0].auth)) == { security_captcha_secret = "unused-placeholder" }
    error_message = "The bot check's secret is not sent in its own settings resource alone."
  }

  assert {
    condition     = [for s in supabase_edge_function_secrets.this.secrets : nonsensitive(s.value) if s.name == "BOT_CHECK_SECRET"] == ["unused-placeholder"] && contains(output.managed_function_secret_names, "BOT_CHECK_SECRET")
    error_message = "BOT_CHECK_SECRET is not sent to the functions once, or is not named among the managed secrets."
  }
}

run "daily_mail_allowance_refuses_a_fraction" {
  command = plan

  variables {
    daily_mail_allowance = 0.5
  }

  expect_failures = [var.daily_mail_allowance]
}

run "identity_match_mask_is_sent_only_when_set" {
  command = plan

  variables {
    identity_provider = {
      type                = "idura-ftn"
      client_id           = "example-client"
      jwks_uri            = "https://example.idura.broker/.well-known/jwks"
      issuer              = "https://example.idura.broker"
      identity_match_mask = "{\"keepStart\":4,\"keepEnd\":2,\"mask\":\"***\"}"
    }
    identity_provider_decryption_jwks = "[{\"kty\":\"RSA\"}]"
    identity_callback_server_secret   = "0123456789abcdef0123456789abcdef"
  }

  assert {
    condition     = [for s in supabase_edge_function_secrets.this.secrets : nonsensitive(s.value) if s.name == "IDENTITY_MATCH_MASK"] == ["{\"keepStart\":4,\"keepEnd\":2,\"mask\":\"***\"}"]
    error_message = "IDENTITY_MATCH_MASK is not sent once with identity_provider.identity_match_mask's value."
  }

  assert {
    condition     = contains(output.managed_function_secret_names, "IDENTITY_MATCH_MASK")
    error_message = "managed_function_secret_names does not name IDENTITY_MATCH_MASK although it is sent."
  }
}

run "identity_match_mask_refuses_a_value_that_is_not_a_json_object" {
  command = plan

  variables {
    identity_provider = {
      type                = "idura-ftn"
      client_id           = "example-client"
      jwks_uri            = "https://example.idura.broker/.well-known/jwks"
      issuer              = "https://example.idura.broker"
      identity_match_mask = "[7, 1]"
    }
    identity_provider_decryption_jwks = "[{\"kty\":\"RSA\"}]"
    identity_callback_server_secret   = "0123456789abcdef0123456789abcdef"
  }

  expect_failures = [var.identity_provider]
}

run "identity_match_mask_refuses_a_misspelt_key" {
  command = plan

  variables {
    identity_provider = {
      type                = "idura-ftn"
      client_id           = "example-client"
      jwks_uri            = "https://example.idura.broker/.well-known/jwks"
      issuer              = "https://example.idura.broker"
      identity_match_mask = "{\"keepstart\":0}"
    }
    identity_provider_decryption_jwks = "[{\"kty\":\"RSA\"}]"
    identity_callback_server_secret   = "0123456789abcdef0123456789abcdef"
  }

  expect_failures = [var.identity_provider]
}

run "identity_match_mask_refuses_a_string_count" {
  command = plan

  variables {
    identity_provider = {
      type                = "idura-ftn"
      client_id           = "example-client"
      jwks_uri            = "https://example.idura.broker/.well-known/jwks"
      issuer              = "https://example.idura.broker"
      identity_match_mask = "{\"keepStart\":\"0\"}"
    }
    identity_provider_decryption_jwks = "[{\"kty\":\"RSA\"}]"
    identity_callback_server_secret   = "0123456789abcdef0123456789abcdef"
  }

  expect_failures = [var.identity_provider]
}

run "identity_provider_null_sends_the_server_secret_alone" {
  command = plan

  variables {
    identity_provider_decryption_jwks = "[{\"kty\":\"RSA\"}]"
    identity_callback_server_secret   = "0123456789abcdef0123456789abcdef"
  }

  assert {
    condition     = [for s in supabase_edge_function_secrets.this.secrets : s.name if startswith(s.name, "IDENTITY_")] == ["IDENTITY_CALLBACK_SERVER_SECRET"]
    error_message = "With identity_provider null, the server's secret alone is sent of the IDENTITY_ secrets."
  }
}

run "identity_provider_without_its_secrets_fails" {
  command = plan

  variables {
    identity_provider = {
      type      = "idura-ftn"
      client_id = "urn:example:client"
      jwks_uri  = "https://example.idura.broker/.well-known/jwks"
      issuer    = "https://example.idura.broker"
    }
    identity_callback_server_secret = "too-short"
  }

  expect_failures = [var.identity_provider_decryption_jwks, var.identity_callback_server_secret]
}

run "identity_provider_refuses_an_unknown_type" {
  command = plan

  variables {
    identity_provider = {
      type      = "bankid"
      client_id = "example-client"
      jwks_uri  = "https://example.org/jwks"
      issuer    = "https://example.org"
    }
    identity_provider_decryption_jwks = "[]"
    identity_callback_server_secret   = "0123456789abcdef0123456789abcdef"
  }

  expect_failures = [var.identity_provider]
}

run "key_names_rotated" {
  command = plan

  variables {
    functions_secret_key_name      = "rotated_2026_12"
    functions_publishable_key_name = "rotated_2026_12"
  }

  assert {
    condition = {
      for s in supabase_edge_function_secrets.this.secrets : s.name => nonsensitive(s.value)
      if contains(["FUNCTIONS_SECRET_KEY_NAME", "FUNCTIONS_PUBLISHABLE_KEY_NAME"], s.name)
      } == {
      FUNCTIONS_SECRET_KEY_NAME      = "rotated_2026_12"
      FUNCTIONS_PUBLISHABLE_KEY_NAME = "rotated_2026_12"
    }
    error_message = "A key-name secret does not hold the name its variable sets."
  }
}

run "functions_secret_key_name_refuses_an_invalid_name" {
  command = plan

  variables {
    functions_secret_key_name = "Default-1"
  }

  expect_failures = [var.functions_secret_key_name]
}

run "functions_publishable_key_name_refuses_an_invalid_name" {
  command = plan

  variables {
    functions_publishable_key_name = "Default-1"
  }

  expect_failures = [var.functions_publishable_key_name]
}
