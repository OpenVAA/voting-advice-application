---
created: 2026-12-02T00:00:00.000Z
title: The state bucket keeps every noncurrent state version forever
area: infra / aws
severity: minor
milestone: current
source: 183-REVIEW.md IN-06, triaged in phase 190.1.1
files:
  - infra/modules/state-bucket/main.tf
  - infra/bootstrap/README.md
tags: [security, terraform, aws, state]
keywords: [state-bucket, lifecycle, noncurrent-versions, multipart, tls]
audit_acknowledged:
  milestone: v2.18
  at: 2026-12-12
triage:
  date: 2026-12-13
  package: "infra"
  app: "none"
  type: "security"
  size: S
  prod_risk: M
  user_visible: no
  needs_decision: no
  possibly_stale: no
  worked_on_elsewhere: "none"
  note: "Old state versions keep cleartext secrets forever; no lifecycle config yet"
---

## Problem

`infra/modules/state-bucket/main.tf` turns versioning on and has no `aws_s3_bucket_lifecycle_configuration`. Every
superseded state object is kept indefinitely, each with the secrets the state held in clear text at the time (old SMTP
keys, the database password a scratch apply sent), and so are incomplete multipart uploads. The TLS-only statement of
the bucket policy refuses plain HTTP but sets no minimum TLS version.

Measured on 2026-12-02 (phase 190.1.1 plan 06): the only `lifecycle` in the module is the bucket's
`prevent_destroy`.

## Fix

As the review states it:

1. Add an `aws_s3_bucket_lifecycle_configuration` on the state bucket that expires noncurrent versions after N days
   while keeping the newest few (`noncurrent_version_expiration { noncurrent_days, newer_noncurrent_versions }`), for
   recovery, and aborts incomplete multipart uploads after a few days.
2. Optionally add a deny statement with `NumericLessThan` on `s3:TlsVersion` `1.2`.

This is a change to the account root `infra/bootstrap`: it is planned and applied by hand in an AWS sitting by the
operator's peer, with the bootstrap runbook's plan checks (the plan must show only the added lifecycle configuration
and, if taken, the changed bucket policy). Choose N against the restore needs of the state (the newest few versions
must survive any expiry), and record the plan and the read-back in the runbook's Observations.
