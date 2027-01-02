# The Edge Functions' mode, their central origin and their default contact.
#
# PROJECT_RESOLUTION and ADMIN_ORIGIN are sent exactly when tenant_zone is set, the rule the frontend-service module applies to the task, so the frontend and the functions are in the same mode and agree on the central host: ADMIN_ORIGIN is https://<central_host_label>.<tenant_zone>, with central_host_label defaulting to admin as it does there. MAIL_REPLY_TO is sent exactly when mail_reply_to is set. managed_function_secret_names names what is sent, and a value either variable refuses fails the plan on it. The provider is mocked: no run needs credentials, state or network beyond `init`.
#
# Run with `terraform -chdir=infra/modules/supabase init -backend=false -lockfile=readonly` and then `terraform -chdir=infra/modules/supabase test`.

mock_provider "supabase" {}

variables {
  organization_id   = "example-org"
  project_name      = "example-project"
  region            = "eu-north-1"
  database_password = "unused-placeholder"
  public_origin     = "https://staging.example.org"
  public_project_id = "00000000-0000-0000-0000-000000000001"

  identity_callback_server_secret = "0123456789abcdef0123456789abcdef"
}

run "neither" {
  command = plan

  assert {
    condition     = length(setintersection(output.managed_function_secret_names, ["PROJECT_RESOLUTION", "ADMIN_ORIGIN", "MAIL_REPLY_TO"])) == 0
    error_message = "With neither tenant_zone nor mail_reply_to set, PROJECT_RESOLUTION, ADMIN_ORIGIN or MAIL_REPLY_TO is sent."
  }

  assert {
    condition     = output.managed_function_secret_names == sort([for s in supabase_edge_function_secrets.this.secrets : s.name])
    error_message = "managed_function_secret_names does not name the function secrets that are sent."
  }
}

run "tenant_zone" {
  command = plan

  variables {
    tenant_zone = "vaa.staging.example.org"
  }

  assert {
    condition = {
      for s in supabase_edge_function_secrets.this.secrets : s.name => nonsensitive(s.value)
      if contains(["PROJECT_RESOLUTION", "ADMIN_ORIGIN", "MAIL_REPLY_TO"], s.name)
      } == {
      PROJECT_RESOLUTION = "host"
      ADMIN_ORIGIN       = "https://admin.vaa.staging.example.org"
    }
    error_message = "With tenant_zone set, PROJECT_RESOLUTION must be host and ADMIN_ORIGIN the default central host, and MAIL_REPLY_TO must not be sent."
  }

  assert {
    condition     = output.managed_function_secret_names == sort([for s in supabase_edge_function_secrets.this.secrets : s.name])
    error_message = "managed_function_secret_names does not name the function secrets that are sent."
  }
}

run "tenant_zone_with_a_central_host_label" {
  command = plan

  variables {
    tenant_zone        = "vaa.staging.example.org"
    central_host_label = "central"
  }

  assert {
    condition     = { for s in supabase_edge_function_secrets.this.secrets : s.name => nonsensitive(s.value) if s.name == "ADMIN_ORIGIN" } == { ADMIN_ORIGIN = "https://central.vaa.staging.example.org" }
    error_message = "ADMIN_ORIGIN must be https://<central_host_label>.<tenant_zone>."
  }
}

run "central_host_label_without_tenant_zone" {
  command = plan

  variables {
    central_host_label = "central"
  }

  assert {
    condition     = length(setintersection(output.managed_function_secret_names, ["PROJECT_RESOLUTION", "ADMIN_ORIGIN"])) == 0
    error_message = "central_host_label alone must send neither PROJECT_RESOLUTION nor ADMIN_ORIGIN."
  }
}

run "mail_reply_to" {
  command = plan

  variables {
    mail_reply_to = "contact@example.org"
  }

  assert {
    condition = {
      for s in supabase_edge_function_secrets.this.secrets : s.name => nonsensitive(s.value)
      if contains(["PROJECT_RESOLUTION", "ADMIN_ORIGIN", "MAIL_REPLY_TO"], s.name)
    } == { MAIL_REPLY_TO = "contact@example.org" }
    error_message = "With mail_reply_to set, MAIL_REPLY_TO must be its value, and neither PROJECT_RESOLUTION nor ADMIN_ORIGIN is sent."
  }

  assert {
    condition     = output.managed_function_secret_names == sort([for s in supabase_edge_function_secrets.this.secrets : s.name])
    error_message = "managed_function_secret_names does not name the function secrets that are sent."
  }
}

run "both" {
  command = plan

  variables {
    tenant_zone   = "vaa.staging.example.org"
    mail_reply_to = "contact@example.org"
  }

  assert {
    condition = {
      for s in supabase_edge_function_secrets.this.secrets : s.name => nonsensitive(s.value)
      if contains(["PROJECT_RESOLUTION", "ADMIN_ORIGIN", "MAIL_REPLY_TO"], s.name)
      } == {
      PROJECT_RESOLUTION = "host"
      ADMIN_ORIGIN       = "https://admin.vaa.staging.example.org"
      MAIL_REPLY_TO      = "contact@example.org"
    }
    error_message = "With tenant_zone and mail_reply_to set, all three must be sent with their values."
  }

  assert {
    condition     = output.managed_function_secret_names == sort([for s in supabase_edge_function_secrets.this.secrets : s.name])
    error_message = "managed_function_secret_names does not name the function secrets that are sent."
  }
}

run "mail_reply_to_refuses_a_non_address" {
  command = plan

  variables {
    mail_reply_to = "not an address"
  }

  expect_failures = [var.mail_reply_to]
}

run "central_host_label_refuses_a_dotted_or_upper_case_label" {
  command = plan

  variables {
    central_host_label = "Admin.x"
  }

  expect_failures = [var.central_host_label]
}
