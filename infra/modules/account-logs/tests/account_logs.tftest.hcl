mock_provider "aws" {
  mock_data "aws_caller_identity" {
    defaults = {
      account_id = "000000000000"
    }
  }

  mock_data "aws_partition" {
    defaults = {
      partition = "aws"
    }
  }

  mock_data "aws_region" {
    defaults = {
      region = "eu-north-1"
    }
  }

  mock_data "aws_elb_service_account" {
    defaults = {
      arn = "arn:aws:iam::897822967062:root"
    }
  }

  mock_data "aws_iam_policy_document" {
    defaults = {
      json = "{\"Version\":\"2012-10-17\",\"Statement\":[]}"
    }
  }

  mock_resource "aws_s3_bucket" {
    defaults = {
      arn = "arn:aws:s3:::openvaa-logs-000000000000"
    }
  }
}

variables {
  bucket_name = "openvaa-logs-000000000000"
}

run "defaults" {
  command = apply

  assert {
    condition = (
      aws_cloudtrail.this.is_multi_region_trail
      && aws_cloudtrail.this.include_global_service_events
      && aws_cloudtrail.this.enable_log_file_validation
      && aws_cloudtrail.this.s3_bucket_name == aws_s3_bucket.this.id
    )
    error_message = "The trail must cover every region and the global services, write digests and write to the log bucket."
  }

  assert {
    condition     = one(aws_s3_bucket_lifecycle_configuration.this.rule).expiration[0].days == 365
    error_message = "The bucket must expire a log object after retention_days, 365 by default."
  }

  assert {
    condition = (
      aws_s3_bucket_versioning.this.bucket == aws_s3_bucket.this.id
      && one(aws_s3_bucket_versioning.this.versioning_configuration).status == "Enabled"
    )
    error_message = "The bucket must keep a replaced object as an earlier version."
  }

  assert {
    condition     = one(one(aws_s3_bucket_lifecycle_configuration.this.rule).noncurrent_version_expiration).noncurrent_days == 30
    error_message = "An earlier version must be deleted noncurrent_days after it was replaced or expired, 30 by default."
  }

  assert {
    condition = (
      aws_s3_bucket_public_access_block.this.block_public_acls
      && aws_s3_bucket_public_access_block.this.block_public_policy
      && aws_s3_bucket_public_access_block.this.ignore_public_acls
      && aws_s3_bucket_public_access_block.this.restrict_public_buckets
    )
    error_message = "The log bucket must refuse every public access."
  }

  assert {
    condition     = one(one(aws_s3_bucket_server_side_encryption_configuration.this.rule).apply_server_side_encryption_by_default).sse_algorithm == "AES256"
    error_message = "The log bucket must be encrypted with SSE-S3."
  }
}

run "bucket_policy" {
  command = plan

  override_data {
    target = data.aws_iam_policy_document.bucket
    values = {
      json = "{}"
    }
  }

  assert {
    condition = (
      sort([for s in data.aws_iam_policy_document.bucket.statement : s.sid])
      == tolist(["DenyInsecureTransport", "FlowLogsReadAcl", "FlowLogsWrite", "LoadBalancerWrites", "TrailReadsAcl", "TrailWrites"])
    )
    error_message = "The bucket policy must hold the six statements and no other."
  }

  assert {
    condition = alltrue([
      for s in data.aws_iam_policy_document.bucket.statement :
      length(s.condition) == 1 if s.effect == "Allow" && s.sid != "LoadBalancerWrites"
    ])
    error_message = "Every grant to CloudTrail or to log delivery must be bound to this account or its trail."
  }
}

run "retention_refuses_a_short_period" {
  command = plan

  variables {
    retention_days = 7
  }

  expect_failures = [var.retention_days]
}

run "earlier_versions_follow_noncurrent_days" {
  command = plan

  variables {
    retention_days  = 90
    noncurrent_days = 7
  }

  assert {
    condition = (
      one(aws_s3_bucket_lifecycle_configuration.this.rule).expiration[0].days == 90
      && one(one(aws_s3_bucket_lifecycle_configuration.this.rule).noncurrent_version_expiration).noncurrent_days == 7
    )
    error_message = "An object must expire after retention_days and its earlier version after noncurrent_days, each on its own."
  }
}

run "noncurrent_days_refuses_zero" {
  command = plan

  variables {
    noncurrent_days = 0
  }

  expect_failures = [var.noncurrent_days]
}

run "no_log_copy_role_by_default" {
  command = apply

  assert {
    condition     = length(aws_iam_role.log_copy) == 0 && output.log_copy_role_arn == null
    error_message = "Without log_copy the module must make no role."
  }
}

run "log_copy_role" {
  command = plan

  variables {
    log_copy = {
      oidc_provider_arn = "arn:aws:iam::000000000000:oidc-provider/token.actions.githubusercontent.com"
      subjects          = ["repo:example/deployment:ref:refs/heads/main"]
    }
  }

  assert {
    condition = (
      one(data.aws_iam_policy_document.log_copy[0].statement).actions == toset(["s3:PutObject"])
      && one(data.aws_iam_policy_document.log_copy[0].statement).resources == toset(["arn:aws:s3:::openvaa-logs-000000000000/supabase/*"])
    )
    error_message = "The role may only put objects under supabase/ in the log bucket."
  }

  assert {
    condition = (
      one(data.aws_iam_policy_document.log_copy_trust[0].statement).actions == toset(["sts:AssumeRoleWithWebIdentity"])
      && contains([for c in one(data.aws_iam_policy_document.log_copy_trust[0].statement).condition : c.values if endswith(c.variable, ":sub")], tolist(["repo:example/deployment:ref:refs/heads/main"]))
    )
    error_message = "Only the named subjects may assume the role, through the OIDC provider."
  }

  assert {
    condition     = length(aws_iam_role_policies_exclusive.log_copy[0].policy_names) == 0
    error_message = "The role must hold no inline policy."
  }
}

run "log_copy_refuses_a_wildcard_subject" {
  command = plan

  variables {
    log_copy = {
      oidc_provider_arn = "arn:aws:iam::000000000000:oidc-provider/token.actions.githubusercontent.com"
      subjects          = ["repo:example/*"]
    }
  }

  expect_failures = [var.log_copy]
}
