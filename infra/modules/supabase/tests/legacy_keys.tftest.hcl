# The legacy-keys switch is planned on `supabase_project.this` as given: `legacy_api_keys_enabled = false` is planned as false and `true` as true.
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

  identity_callback_server_secret = "0123456789abcdef0123456789abcdef"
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
