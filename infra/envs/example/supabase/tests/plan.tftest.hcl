# Plans the whole template root offline. The provider is a mock, so no access token is read, and no backend is read. The test loads the root's own terraform.tfvars, so the assert checks values a forker copies.

mock_provider "supabase" {}

# A mock provider cannot import, and the root imports the project, so the project's id is given here.
override_resource {
  target = module.supabase.supabase_project.this
  values = {
    id = "abcdefghijklmnopqrst"
  }
}

# Stand-ins for the sensitive inputs that the operator's shell gives. None is a real secret.
variables {
  database_password = "stand-in-password-0000"
  smtp_user         = "stand-in-user"
  smtp_password     = "stand-in-password-0000"
}

run "example_supabase_plans" {
  command = plan

  assert {
    condition = (
      contains(output.managed_function_secret_names, "PUBLIC_PROJECT_ID")
      && contains(output.managed_function_secret_names, "SMTP_HOST")
    )
    error_message = "With public_project_id and smtp set, the Edge Function secrets must include the project id and the SMTP settings."
  }

  assert {
    condition     = !contains(output.managed_function_secret_names, "MAIL_REPLY_TO")
    error_message = "With mail_reply_to unset, as in the root's terraform.tfvars, MAIL_REPLY_TO must not be sent."
  }

  assert {
    condition     = !contains(output.managed_auth_keys, "smtp_host") && !contains(output.managed_auth_keys, "rate_limit_email_sent")
    error_message = "With the send-email hook on, the auth settings must hold no SMTP key and no mail rate limit: the hook sends the mail."
  }

  # The root exposes only the secrets' names, so the values are read from the root variables the module sends them from; the module's own test asserts that each secret holds its variable's value.
  assert {
    condition = (
      contains(output.managed_function_secret_names, "FUNCTIONS_SECRET_KEY_NAME")
      && contains(output.managed_function_secret_names, "FUNCTIONS_PUBLISHABLE_KEY_NAME")
      && var.functions_secret_key_name == "default"
      && var.functions_publishable_key_name == "default"
    )
    error_message = "With no key name set, the Edge Function secrets must include FUNCTIONS_SECRET_KEY_NAME and FUNCTIONS_PUBLISHABLE_KEY_NAME, each naming the API key `default` that every function reads until a rotation sets another name."
  }
}

run "example_supabase_plans_a_tenant_zone" {
  command = plan

  variables {
    tenant_zone = "tenants.vaa.example.org"
  }

  assert {
    condition = tolist(module.supabase.redirect_allow_list) == tolist([
      "https://vaa.example.org/auth/confirm",
      "https://vaa.example.org/*/auth/confirm",
      "https://*.tenants.vaa.example.org/auth/confirm",
      "https://*.tenants.vaa.example.org/*/auth/confirm",
    ])
    error_message = "With tenant_zone set the redirect allow list must be the public origin's two confirm-page entries, then the same two paths on https://*.<tenant_zone>."
  }
}

run "example_supabase_plans_a_reply_to" {
  command = plan

  variables {
    mail_reply_to = "contact@vaa.example.org"
  }

  assert {
    condition     = contains(output.managed_function_secret_names, "MAIL_REPLY_TO")
    error_message = "With mail_reply_to set, the Edge Function secrets must include MAIL_REPLY_TO."
  }
}
