---
created: 2026-12-02T00:00:00.000Z
title: The scratch Supabase root points the throwaway project's auth at the staging origin
area: infra / supabase
severity: minor
milestone: current
source: 183-REVIEW.md IN-12, triaged in phase 190.1.1
files:
  - infra/envs/scratch/supabase/terraform.tfvars
  - infra/envs/scratch/supabase/main.tf
tags: [terraform, supabase, auth]
keywords: [scratch-root, throwaway-project, public_origin, site_url, redirect-allow-list]
audit_acknowledged:
  milestone: v2.18
  at: 2026-12-12
triage:
  date: 2026-12-13
  package: "infra"
  app: "none"
  type: "tech-debt"
  size: XS
  prod_risk: L
  user_visible: no
  needs_decision: no
  possibly_stale: no
  worked_on_elsewhere: "none"
  note: "Rehearsal-only; tfvars still staging origin"
---

## Problem

`infra/envs/scratch/supabase/terraform.tfvars` sets `public_origin = "https://staging.openvaa.org"`, which becomes the
throwaway project's `site_url` and redirect allow list. That origin serves the staging frontend, which talks to a
different project, so while a throwaway project exists its sign-in links land on an app that cannot complete them.

The review's second half, the root outliving its removal condition, is settled: the root's header now describes a
reusable rehearsal root, one throwaway project per rehearsal, deleted with its local state when the rehearsal ends.

Measured on 2026-12-02 (phase 190.1.1 plan 06). The tfvars file is changed by the restore drill of phase 190.1.1
(plans 16 and 22), which uses a throwaway project, so the origin was not changed beside it.

## Fix

Give the scratch root a dedicated stand-in origin of its own (an origin that serves no other project's frontend) in
`terraform.tfvars`, once the restore drill has finished with the file, and confirm that the parity guard and the
scratch root's `terraform test` accept it. When a rehearsal ends, record in the runbook's Observations that its
throwaway project and the root's local state were deleted.
