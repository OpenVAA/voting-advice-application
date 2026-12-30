terraform {
  required_version = "~> 1.17"

  required_providers {
    aws = {
      source  = "hashicorp/aws"
      version = "~> 6.60"
    }
  }
}

# The account's record of who called which AWS API, and the store for the network records of a deployment: a private, encrypted, versioned bucket that expires each object after retention_days and deletes the expired or replaced version noncurrent_days later, and one trail of management events in every region that writes to it. The bucket also admits the load balancer's access logs and the VPC flow logs a frontend-service root sends when its log_bucket names it. Those records hold network addresses, which are personal data: name the bucket and its retention in the record of processing.

data "aws_caller_identity" "current" {}

data "aws_partition" "current" {}

data "aws_region" "current" {}

# The regional account Elastic Load Balancing writes access logs from in the regions that predate its log delivery service principal.
data "aws_elb_service_account" "current" {}

locals {
  account_id = data.aws_caller_identity.current.account_id
  trail_arn  = "arn:${data.aws_partition.current.partition}:cloudtrail:${data.aws_region.current.region}:${local.account_id}:trail/${var.trail_name}"
}

resource "aws_s3_bucket" "this" {
  bucket = var.bucket_name
}

# SSE-S3, the only encryption the load balancer's log delivery writes with.
resource "aws_s3_bucket_server_side_encryption_configuration" "this" {
  bucket = aws_s3_bucket.this.id

  rule {
    apply_server_side_encryption_by_default {
      sse_algorithm = "AES256"
    }
  }
}

resource "aws_s3_bucket_public_access_block" "this" {
  bucket = aws_s3_bucket.this.id

  block_public_acls       = true
  block_public_policy     = true
  ignore_public_acls      = true
  restrict_public_buckets = true
}

resource "aws_s3_bucket_ownership_controls" "this" {
  bucket = aws_s3_bucket.this.id

  rule {
    object_ownership = "BucketOwnerEnforced"
  }
}

# A replaced object stays as an earlier version for noncurrent_days more, so a record a writer of the bucket writes over can be read for that long. An object the expiry rule removes becomes an earlier version in the same way, so a record leaves the bucket at most retention_days plus noncurrent_days after it was written.
resource "aws_s3_bucket_versioning" "this" {
  bucket = aws_s3_bucket.this.id

  versioning_configuration {
    status = "Enabled"
  }
}

resource "aws_s3_bucket_lifecycle_configuration" "this" {
  bucket = aws_s3_bucket.this.id

  rule {
    id     = "expire"
    status = "Enabled"

    filter {}

    expiration {
      days = var.retention_days
    }

    noncurrent_version_expiration {
      noncurrent_days = var.noncurrent_days
    }

    abort_incomplete_multipart_upload {
      days_after_initiation = 1
    }
  }
}

data "aws_iam_policy_document" "bucket" {
  statement {
    sid     = "DenyInsecureTransport"
    effect  = "Deny"
    actions = ["s3:*"]

    principals {
      type        = "*"
      identifiers = ["*"]
    }

    resources = [aws_s3_bucket.this.arn, "${aws_s3_bucket.this.arn}/*"]

    condition {
      test     = "Bool"
      variable = "aws:SecureTransport"
      values   = ["false"]
    }
  }

  # CloudTrail, for this account's one trail only.
  statement {
    sid       = "TrailReadsAcl"
    effect    = "Allow"
    actions   = ["s3:GetBucketAcl"]
    resources = [aws_s3_bucket.this.arn]

    principals {
      type        = "Service"
      identifiers = ["cloudtrail.amazonaws.com"]
    }

    condition {
      test     = "StringEquals"
      variable = "aws:SourceArn"
      values   = [local.trail_arn]
    }
  }

  statement {
    sid       = "TrailWrites"
    effect    = "Allow"
    actions   = ["s3:PutObject"]
    resources = ["${aws_s3_bucket.this.arn}/AWSLogs/${local.account_id}/*"]

    principals {
      type        = "Service"
      identifiers = ["cloudtrail.amazonaws.com"]
    }

    condition {
      test     = "StringEquals"
      variable = "aws:SourceArn"
      values   = [local.trail_arn]
    }
  }

  # VPC flow logs of this account.
  statement {
    sid       = "FlowLogsReadAcl"
    effect    = "Allow"
    actions   = ["s3:GetBucketAcl"]
    resources = [aws_s3_bucket.this.arn]

    principals {
      type        = "Service"
      identifiers = ["delivery.logs.amazonaws.com"]
    }

    condition {
      test     = "StringEquals"
      variable = "aws:SourceAccount"
      values   = [local.account_id]
    }
  }

  statement {
    sid       = "FlowLogsWrite"
    effect    = "Allow"
    actions   = ["s3:PutObject"]
    resources = ["${aws_s3_bucket.this.arn}/network/AWSLogs/${local.account_id}/*"]

    principals {
      type        = "Service"
      identifiers = ["delivery.logs.amazonaws.com"]
    }

    condition {
      test     = "StringEquals"
      variable = "aws:SourceAccount"
      values   = [local.account_id]
    }
  }

  # The load balancer's access logs, by the service principal and by the regional account, whichever the region uses.
  statement {
    sid       = "LoadBalancerWrites"
    effect    = "Allow"
    actions   = ["s3:PutObject"]
    resources = ["${aws_s3_bucket.this.arn}/requests/AWSLogs/${local.account_id}/*"]

    principals {
      type        = "Service"
      identifiers = ["logdelivery.elasticloadbalancing.amazonaws.com"]
    }

    principals {
      type        = "AWS"
      identifiers = [data.aws_elb_service_account.current.arn]
    }
  }
}

# A bucket policy is a resource policy, not an IAM identity policy, so the rule that keeps inline policies off roles and users does not apply to it.
resource "aws_s3_bucket_policy" "this" {
  bucket = aws_s3_bucket.this.id
  policy = data.aws_iam_policy_document.bucket.json

  depends_on = [aws_s3_bucket_public_access_block.this]
}

# Management events only, which the first trail of an account records at no charge; the files carry digests, so a changed or deleted file is detectable.
resource "aws_cloudtrail" "this" {
  name                          = var.trail_name
  s3_bucket_name                = aws_s3_bucket.this.id
  is_multi_region_trail         = true
  include_global_service_events = true
  enable_log_file_validation    = true

  depends_on = [aws_s3_bucket_policy.this]
}

# The role of the scheduled job that copies the Supabase project's logs into the bucket. Only the named GitHub Actions subjects may assume it, and it may only put objects under supabase/. Every named subject can put an object under any key there, another deployment's included; the bucket keeps the replaced object as an earlier version.
data "aws_iam_policy_document" "log_copy_trust" {
  count = var.log_copy == null ? 0 : 1

  statement {
    effect  = "Allow"
    actions = ["sts:AssumeRoleWithWebIdentity"]

    principals {
      type        = "Federated"
      identifiers = [var.log_copy.oidc_provider_arn]
    }

    condition {
      test     = "StringEquals"
      variable = "token.actions.githubusercontent.com:aud"
      values   = ["sts.amazonaws.com"]
    }

    condition {
      test     = "StringEquals"
      variable = "token.actions.githubusercontent.com:sub"
      values   = var.log_copy.subjects
    }
  }
}

resource "aws_iam_role" "log_copy" {
  count = var.log_copy == null ? 0 : 1

  name               = "${var.trail_name}-log-copy"
  path               = var.iam_path
  assume_role_policy = data.aws_iam_policy_document.log_copy_trust[0].json
}

# With an empty list, the next apply removes any inline policy someone adds to the role by hand.
resource "aws_iam_role_policies_exclusive" "log_copy" {
  count = var.log_copy == null ? 0 : 1

  role_name    = aws_iam_role.log_copy[0].name
  policy_names = []
}

data "aws_iam_policy_document" "log_copy" {
  count = var.log_copy == null ? 0 : 1

  statement {
    sid       = "AddSupabaseLogs"
    effect    = "Allow"
    actions   = ["s3:PutObject"]
    resources = ["${aws_s3_bucket.this.arn}/supabase/*"]
  }
}

resource "aws_iam_policy" "log_copy" {
  count = var.log_copy == null ? 0 : 1

  name   = "${var.trail_name}-log-copy"
  path   = var.iam_path
  policy = data.aws_iam_policy_document.log_copy[0].json
}

resource "aws_iam_role_policy_attachment" "log_copy" {
  count = var.log_copy == null ? 0 : 1

  role       = aws_iam_role.log_copy[0].name
  policy_arn = aws_iam_policy.log_copy[0].arn
}
