output "project_ref" {
  description = "Reference of the imported project."
  value       = supabase_project.this.id
}

output "managed_auth_keys" {
  description = "Names of the auth settings this module sends, sorted. Key names only, no values."
  value       = sort(keys(local.auth))
}

output "redirect_allow_list" {
  description = "The redirect allow list the module sends, one entry per element, in the order sent."
  value       = split(",", local.auth_origin.uri_allow_list)
}

output "managed_api_keys" {
  description = "Names of the API settings this module sends, sorted. Key names only, no values."
  value       = sort(keys(local.api))
}

output "managed_function_secret_names" {
  description = "Names of the Edge Function secrets this module sets, sorted. Names only, no values."
  value       = sort(local.function_secret_names)
}
