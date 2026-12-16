---
created: 2026-12-11
title: "The production conformance probe failed rows.read-whole while the project is closed to voters: run it again once the project opens"
area: deployment
severity: minor
requirement: OPS-04
tags: [queued-v2.19, deployment, supabase, probe, launch]
keywords: [ops-04, probe-hosted, rows.read-whole, max-rows, open-for-voters, phase-210]
source: "Phase 210 sitting, production step 7 (record lines PROBE_EXIT=1, PROBE_PASSED=22, PROBE_FAILED=rows.read-whole)"
files:
  - .planning/workstreams/contestant-production/phases/210-launch-runbook/evidence/210-session.md
  - infra/scripts/probe/checks.mjs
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
  prod_risk: M
  user_visible: no
  needs_decision: no
  possibly_stale: no
  worked_on_elsewhere: "none"
  note: "Ops check at voter launch; row limit unverified until then"
---

# The production conformance probe failed `rows.read-whole`

## Problem

On 2026-12-11 the probe passed 22 checks on the production project and failed one, `rows.read-whole`. It is not
version skew: the check names no function or migration. It reads the project's nominations with the publishable key
and needs more than 1000 of them, read whole, to show that the API's row limit is above the hosted default page. The
project was closed to voters (`LAUNCH_OPEN_FOR_VOTERS=false`), so the key reads no nomination; the finding's text,
which names the case, was not recorded. Until the check passes, the production project's raised row limit is
unverified by a read.

## What to do

Once the production project is open to voters with its nominations imported (more than 1000), run the probe again
from a checkout at the downstream deploy's upstream commit (runbook check 1) and record the result with its date.
Expected: every check `PASS`, exit 0.

## Queued for v2.19 (operator, 2026-12-12)

Queued for milestone v2.19, the first production release of Akita, from the v2.18 close (`v2.18-MILESTONE-AUDIT.md`).
