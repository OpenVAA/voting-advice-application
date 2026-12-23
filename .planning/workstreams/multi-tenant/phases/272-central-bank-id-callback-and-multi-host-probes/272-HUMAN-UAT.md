---
status: pending
phase: 272-central-bank-id-callback-and-multi-host-probes
source: [272-VERIFICATION.md]
started: 2026-12-21T04:40:00Z
updated: 2026-12-21T04:40:00Z
audit_acknowledged:
  milestone: v2.23
  at: 2026-12-23
  gap_snapshot: "pending::scenarios=4"
---

## Current Test

[awaiting the operator]

## Tests

### 1. Idura registration and a hosted bank-ID sign-in on a third subdomain (SC3 hosted proof)
expected: After the Phase 264 Terraform applies and the hosted push of migration 00046, `https://<central_host_label>.<tenant_zone>/api/oidc/central-callback` is registered once with Idura; a bank-ID sign-in on a third staging subdomain returns through the central host to that subdomain and is signed in there, with no provider or Supabase setting changed for it. Settles A6 (Idura matches `redirect_uri` exactly) and A7 (Idura accepts a state of about 260-275 characters).
result: [pending] (2026-12-22: hosted, after the Phase 264 applies; a Known Gap of the milestone)

### 2. Hosted smoke over smoke_hosts and probe-hosted.mjs --host
expected: With `smoke_hosts` set in the deployment's entry of `infra/bootstrap/deployments.auto.tfvars.json`, the deploy pipeline's smoke gate prints and passes one host gate per listed host and the served-build re-read checks `/api/health` on each; `node infra/scripts/probe-hosted.mjs --root <dir> --host <tenant host>` prints `PASS hosts.project <host>` per host (use `--check hosts.project` for a tenant with 1000 or fewer nominations, which `rows.read-whole` fails by design).
result: [pending] (2026-12-22: hosted, after the Phase 264 applies; a Known Gap of the milestone)

### 3. Hosted multi-project load run
expected: `infra/scripts/load-check.sh` with two https tenant `--base-url`/`--confirm-target` pairs and a journey recorded on each prints the run's figure lines and one `host=<h> step=<i> …` line per host and step.
result: [pending] (2026-12-22: hosted, after the Phase 264 applies; a Known Gap of the milestone)

### 4. Operator review of Phase 272's reversible executor choices
expected: Each item of 272-16-SUMMARY § Pending operator review (272-02 .. 272-15) accepted or sent back, notably the relay's unlogged 404 refusals; an empty `IDENTITY_CALLBACK_SERVER_SECRET` answered as `configuration_error`/500; the central recovery's unreturned day slot and accepted daily-budget denial of service; the layout hydration fix for projectless `constituencyData`; the per-host `rows.read-whole` threshold; one constant-arrival-rate scenario per journey and step.
result: [pending] (2026-12-22: left for the milestone close, no answer in the Phase 274 round)

## Summary

total: 4
passed: 0
issues: 0
pending: 4
skipped: 0
blocked: 0

## Gaps
