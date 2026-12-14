---
created: 2026-12-13
title: "lint-schema.mjs silently defaults an unset DATABASE_URL to the local Postgres"
area: apps/supabase — schema linter
severity: low
source: "Split from 2026-08-29-dev-seed-silent-supabase-url-defaults by phase 252 (its DATABASE_URL half, merged in 2026-11-28)"
files:
  - apps/supabase/scripts/lint-schema.mjs
resolves_phase: null
tags: [supabase, tooling, improvement]
keywords: [database-url, silent-default, lint-schema, loopback, fail-loudly]
triage:
  date: 2026-12-14
  package: "supabase"
  app: "none"
  type: "tech-debt"
  size: XS
  prod_risk: L
  user_visible: no
  needs_decision: no
  possibly_stale: no
  worked_on_elsewhere: "v2.21:lint-schema.mjs"
  note: "Same class as the dev-seed SUPABASE_URL default closed in phase 252; take after the v2.21 restack"
---

# lint-schema.mjs silently defaults an unset DATABASE_URL

## Problem

`apps/supabase/scripts/lint-schema.mjs` reads `process.env.DATABASE_URL || 'postgresql://postgres:postgres@127.0.0.1:54322/postgres'`. With the variable unset, `yarn db:lint:sql` lints the local database without saying so, so an operator who meant another database gets a green result for the wrong target. The embedded `postgres:postgres` credentials are the Supabase CLI's local defaults and are not a concern.

## Solution

Throw naming `DATABASE_URL` when it is unset or blank, as phase 252 did for dev-seed's `SUPABASE_URL`, or warn loudly naming the target used. The local default is convenient for `yarn db:lint:sql`, which CLAUDE.md documents as connecting to `127.0.0.1:54322` by default, so warning naming the target may be the better fit; whichever is chosen, update the CLAUDE.md line and the CI step that runs it.

## Why it was split off (phase 252, 2026-12-13)

v2.21 (`origin/feat/admin-content-editing`) changes `lint-schema.mjs`. Phase 252 closed the SUPABASE_URL part of the original todo (now in `completed/2026-08-29-dev-seed-silent-supabase-url-defaults.md`) and left this site for after the v2.21 restack.
