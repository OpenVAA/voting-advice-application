output "bucket_name" {
  description = "Name of the log bucket: the value of a frontend-service root's log_bucket."
  value       = aws_s3_bucket.this.bucket
}

output "bucket_arn" {
  description = "ARN of the log bucket."
  value       = aws_s3_bucket.this.arn
}

output "trail_arn" {
  description = "ARN of the account's trail."
  value       = aws_cloudtrail.this.arn
}

output "log_copy_role_arn" {
  description = "ARN of the role the scheduled log copy assumes: the repository variable LOG_COPY_ROLE_ARN. Null without log_copy."
  value       = one(aws_iam_role.log_copy[*].arn)
}
