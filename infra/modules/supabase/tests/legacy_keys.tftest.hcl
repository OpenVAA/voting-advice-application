# The legacy-keys switch reaches the project resource only when `legacy_api_keys_enabled` is set: false and true are planned on `supabase_project.this` as given, and the default leaves the module's input null, so the attribute is not managed and nothing is written.
#
# The provider is mocked: no run needs credentials, state or network beyond `init`. Run with `terraform -chdir=infra/modules/supabase init -backend=false -lockfile=readonly` and then `terraform -chdir=infra/modules/supabase test`.

mock_provider "supabase" {}

variables {
  organization_id   = "example-org"
  project_name      = "example-project"
  region            = "eu-north-1"
  database_password = "unused-placeholder"
  public_origin     = "https://staging.example.org"
  public_project_id = "00000000-0000-0000-0000-000000000001"
}

run "disabled" {
  command = plan

  variables {
    legacy_api_keys_enabled = false
  }

  assert {
    condition     = supabase_project.this.legacy_api_keys_enabled == false
    error_message = "legacy_api_keys_enabled = false is not planned as false on the project resource."
  }
}

run "enabled" {
  command = plan

  variables {
    legacy_api_keys_enabled = true
  }

  assert {
    condition     = supabase_project.this.legacy_api_keys_enabled == true
    error_message = "legacy_api_keys_enabled = true is not planned as true on the project resource."
  }
}

run "unset_leaves_the_switch_unmanaged" {
  command = plan

  assert {
    condition     = var.legacy_api_keys_enabled == null
    error_message = "The default of legacy_api_keys_enabled is not null, so the module would write the legacy-keys switch unasked."
  }
}
