---
created: 2026-12-10
title: "D-85: read the Supabase plan, compute and pool sizes from the dashboard for the load-test configuration record"
area: deployment
severity: minor
tags: [deployment, supabase, load-test, configuration, launch]
keywords: [d-85, SUPABASE_PLAN, SUPABASE_COMPUTE, POSTGREST_DB_POOL, POOLER_DEFAULT_POOL_SIZE, POOLER_MAX_CLIENT_CONN, load-05, phase-210]
source: "Phase 207 verification, human item 3 (207-VERIFICATION.md); routed to phase 210 by operator decision 207-15-A"
files:
  - .planning/workstreams/contestant-production/phases/207-portrait-caching-and-election-scale-load/evidence/207-09-session-1.md
  - .planning/workstreams/contestant-production/phases/207-portrait-caching-and-election-scale-load/evidence/207-12-session-2.md
audit_acknowledged:
  milestone: v2.18
  at: 2026-12-12
triage:
  date: 2026-12-13
  package: "infra"
  app: "none"
  type: "docs"
  size: XS
  prod_risk: L
  user_visible: no
  needs_decision: no
  possibly_stale: maybe
  worked_on_elsewhere: "none"
  note: "Routed to phase 210 (launch); may have been done there"
---

# D-85: read the Supabase plan, compute and pool sizes from the dashboard

## Problem

LOAD-05 records the measured limits "with the stack's configuration" (D-85). Both load sessions recorded ECS,
autoscaling, the Auth limits, the pooler mode, max rows and the build SHA, but five Supabase values read
`unknown source=api-unset`, because the Management API returns them unset (decision 207-09-A):

- `SUPABASE_PLAN`
- `SUPABASE_COMPUTE`
- `POSTGREST_DB_POOL`
- `POOLER_DEFAULT_POOL_SIZE`
- `POOLER_MAX_CLIENT_CONN`

Only the Supabase dashboard shows them.

## Do in phase 210, before launch

Read the five values from the dashboard (Settings: billing and compute, Database: connection pooling, API: PostgREST)
for the staging project the sessions ran on, and for the production project, and add them beside
`evidence/207-12-session-2.md` (staging) and to phase 210's launch record (production). This reads the dashboard only
and writes nothing.

## Done when

Each of the five names has a real value for both projects, with the date it was read.
