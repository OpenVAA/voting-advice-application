---
created: 2026-12-13
title: "lint-schema.mjs silently defaults an unset DATABASE_URL to the local Postgres"
area: apps/supabase — schema linter
severity: low
source: "Split from 2026-08-29-dev-seed-silent-supabase-url-defaults by phase 252 (its DATABASE_URL half, merged in 2026-11-28)"
files:
  - apps/supabase/scripts/lint-schema.mjs
resolves_phase: 254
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

## Resolution (phase 254, 2026-12-14)

Plan 254-03 Task 1, commits `880f93857` (resolver, notice and blank-value error) and `748ea37fd` (the cannot-connect message names the target, not the whole URL).

- `apps/supabase/scripts/lib/databaseUrl.mjs` exports `resolveDatabaseUrl(env)`, which returns `{ url, notice }`. `lint-schema.mjs` calls it in place of the old `||` default and prints the notice on stderr before the first query.
- **Unset:** the script lints the local stack's database (`127.0.0.1:54322/postgres`) and prints `DATABASE_URL is unset; linting the local stack's database at 127.0.0.1:54322/postgres`.
- **Set but blank** (empty or whitespace): the script exits 1 with a message that names `DATABASE_URL`, and it contacts no database. Checked by hand with `DATABASE_URL= node apps/supabase/scripts/lint-schema.mjs`, which exits 1.
- **Set:** the URL is used unchanged, and the notice names its `host:port/database`. The user and password never appear in the notice or in the cannot-connect message, which printed the whole URL before.
- **Red then green:** `apps/supabase/scripts/databaseUrl.test.ts` (5 cases: unset, three blank values, set) was red with the module missing and is green.
- **Why the default stays:** CLAUDE.md documents `yarn db:lint:sql` as connecting to `127.0.0.1:54322` by default. `scripts/stack-slot.sh exec` exports `DATABASE_URL` only when the checkout has a slot, so CI and the shared stack run with it unset. Warning with the target's name fits that use better than throwing, so CLAUDE.md and the CI step are unchanged.
- **Branch overlap:** v2.21 and multi-tenant change this file at the allow-lists (around line 46). This edit touches only the import block and the old line 28.

Closed at the phase's end (2026-12-15): the full run `tests/e2e-runs/254-final` (head `885457405`) is green, 1034/1034 in 139 projects, with the same test identities as `253-final`.
