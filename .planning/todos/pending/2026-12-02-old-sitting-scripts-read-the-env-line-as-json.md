---
created: 2026-12-02T00:00:00.000Z
title: Four finished sitting scripts read the served env line as JSON and would fail on a SvelteKit 3 page
area: operations / planning scripts
severity: minor
milestone: current
source: phase 190.1.1 plan 31 (evidence/190.1.1-31-smoke-ref-kit3.md, "Other readers of the served env line")
files:
  - .planning/workstreams/deployment/phases/189.1.2-move-the-deployment-to-supabase-publishable-and-secret-keys/evidence/189.1.2-14-switch-keys-sitting.sh
  - .planning/workstreams/deployment/phases/189.1.2-move-the-deployment-to-supabase-publishable-and-secret-keys/evidence/189.1.2-15-disable-legacy-sitting.sh
  - .planning/workstreams/deployment/phases/190.1-address-tech-debt-key-rotation-security-advisories/evidence/190.1-05-rotate-keys-sitting.sh
  - .planning/workstreams/deployment/phases/190.1-address-tech-debt-key-rotation-security-advisories/evidence/190.1-11-names-sitting.sh
tags: [supabase, infra, tooling, bug]
keywords: [sveltekit-3, devalue, served-key, sitting, key-rotation]
triage:
  date: 2026-12-13
  package: "planning scripts"
  app: "-"
  type: "bug"
  type2: "tooling"
  size: XS
  prod_risk: L
  user_visible: no
  needs_decision: no
  possibly_stale: no
  worked_on_elsewhere: "none"
  note: "Finished one-off sitting scripts; only matters if one is re-run"
audit_acknowledged:
  milestone: v2.23
  at: 2026-12-23
---

## Problem

SvelteKit 3 writes a page's `env:` line with devalue's `uneval`: bare keys and `void 0`, not JSON. The four scripts above cut the
line out with `sed` and read the publishable key with `jq`, which fails on that shape and gives an empty key. Their self-tests
write JSON fixtures, so they stay green. Staging has served SvelteKit 3 since 2026-12-02.

`189.1-07-deploy.md`'s inline `node` read does `JSON.parse` on the same line and would fail the same way.

The sittings are finished, and the scripts are records of what ran, so nothing is broken today. The risk is a rerun:
`190.1-05-rotate-keys-sitting.sh` is the one a later key rotation, here or on another deployment, would start from.

Two scripts of phase 190.1.1 had the same reader and are fixed, red first: `190.1.1-15-staging-secrets-sitting.sh`
(`211ca7e05`) and `190.1.1-17-observe-sitting.sh` (`5de383c09`).

## Solution

When one of the four is used again, copy it into that plan's own evidence with `served_key` as in
`190.1.1-15-staging-secrets-sitting.sh`, and give its self-test a SvelteKit 3 page fixture, seen red first. If key rotation
becomes a regular procedure, move the script out of `.planning/` into `infra/scripts/`.
