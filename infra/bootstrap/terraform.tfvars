# Tracked on purpose: the public record of this root's account inputs. Nothing secret belongs here. The budget alert address is not set here: it is given per session as TF_VAR_alert_email. The deployments the account hosts are in deployments.auto.tfvars.json.
aws_account_id = "471112560111"
aws_region     = "eu-north-1"
name_prefix    = "openvaa"
iam_path       = "/openvaa/"

# Must equal the bucket named in backend.tf and in every other root's backend block.
state_bucket_name = "openvaa-tfstate-471112560111"

# The standing monthly limit. A first apply may override it on the command line, for example -var budget_limit_usd=1, to see an alert arrive, and is then applied again with this value.
budget_limit_usd = 200

# The account's log bucket and trail. Each object is deleted after a year. A deployment's AWS root names the bucket as log_bucket.
audit_logging = {
  bucket_name    = "openvaa-audit-logs-471112560111"
  retention_days = 365

  # The default branch of each repository whose scheduled job copies its Supabase project's logs into the bucket.
  log_copy_subjects = [
    "repo:OpenVAA/voting-advice-application:ref:refs/heads/main",
    "repo:OpenVAA@115159211/deploy-nuortenvaalikone@1468971368:ref:refs/heads/main",
    "repo:OpenVAA@115159211/vaa-saas@1494952626:ref:refs/heads/main",
  ]
}
