---
created: 2026-12-11
title: "The production frontend's start-up log was not read: check for the base-locale line"
area: deployment
severity: minor
requirement: OPS-04
tags: [queued-v2.19, deployment, logs, cloudwatch, default-locale, launch]
keywords: [ops-04, log-read, base-locale, cloudwatch, nuorten-2027, phase-202]
source: "Phase 210 sitting, production step 10 (record lines LOG_READ=failed, BASE_LOCALE_LINES_30D=not-read)"
files:
  - .planning/workstreams/contestant-production/phases/210-launch-runbook/evidence/210-session.md
  - .planning/todos/pending/2026-12-02-nuorten-2027-default-locale-fi.md
milestone: v2.19
audit_acknowledged:
  milestone: v2.18
  at: 2026-12-12
triage:
  date: 2026-12-13
  package: "infra"
  app: "none"
  type: "test"
  size: XS
  prod_risk: L
  user_visible: no
  needs_decision: no
  possibly_stale: no
  worked_on_elsewhere: "none"
  note: "Ops check needing log access"
---

# The production frontend's start-up log was not read

## Problem

On 2026-12-11 the runbook's check 6, the Logs Insights count of `but this build's base locale is` on the
deployment's log group, could not be made: the AWS session reached the account (`AWS_REACHABLE=yes`), but the read
of the log group failed (`LOG_READ=failed`, `BASE_LOCALE_LINES_30D=not-read`). Whether the session lacked access
to the group or the group's name differs from `/openvaa/nuorten-2027/frontend` is not on record. The project's
`default_locale` read `fi` the same day.

## What to do

With a session that can read the production account's logs, take the group's name from
`terraform output -raw log_group_name` of the downstream AWS root, run the query of runbook check 6, and record the
count with its date. Expected: no row, or `n` 0. If the name differs from the runbook's, correct the runbook.

## Queued for v2.19 (operator, 2026-12-12)

Queued for milestone v2.19, the first production release of Akita, from the v2.18 close (`v2.18-MILESTONE-AUDIT.md`).
