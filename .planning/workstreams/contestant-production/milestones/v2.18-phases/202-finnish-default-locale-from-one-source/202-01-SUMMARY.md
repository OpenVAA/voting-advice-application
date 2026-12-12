---
phase: 202-finnish-default-locale-from-one-source
plan: 01
subsystem: database
tags: [supabase, pgtap, rpc, i18n]
requires: []
provides:
  - "public.project_default_locale(uuid) RPC (anon + authenticated)"
  - "generated type project_default_locale in @openvaa/supabase-types"
affects: [202-03, 202-04]
tech-stack:
  added: []
  patterns: ["narrow SECURITY DEFINER read of one project column, modelled on project_open_for_voters"]
key-files:
  created:
    - apps/supabase/supabase/tests/database/62-project-default-locale.test.sql
    - apps/supabase/supabase/migrations/00008_project_default_locale.sql
    - .planning/workstreams/contestant-production/phases/202-finnish-default-locale-from-one-source/evidence/202-01-db.md
  modified:
    - apps/supabase/supabase/schema/301-auth-functions.sql
    - apps/supabase/supabase/migrations.manifest.json
    - apps/supabase/supabase/tests/database/07-rpc-security.test.sql
    - packages/supabase-types/src/database.ts
    - .claude/skills/database/SKILL.md
    - .claude/skills/database/schema-reference.md
decisions:
  - "D-202-01: a narrow definer function rather than an anon SELECT policy on public.projects"
  - "D-202-02: NULL for a missing project; answers for closed projects too"
metrics:
  completed: 2026-12-01
  tasks: 3
---

# Phase 202 Plan 01: project_default_locale RPC Summary

`public.project_default_locale(uuid)` — a STABLE SECURITY DEFINER SQL function with an empty search_path that answers `projects.default_locale` to anon and authenticated (NULL for a missing project, also for a closed project), proven red-first by pgTAP and shipped as appended migration 00008.

## Numbering

- Migration: **`00008_project_default_locale.sql`** (highest on the branch, 00007, + 1). The wave-B merge renumbers migrations in wave order 201, 202, 203 and recomputes the manifest sha256.
- pgTAP: **`62-project-default-locale.test.sql`** — prefix 62 used directly (orchestrator instruction); the GRANT comment in `301-auth-functions.sql` already names `62-…`.

## Tasks

| # | Task | Commit |
|---|------|--------|
| 1 | pgTAP file, red on today's schema | `e02ce1d3a` test(202-01): add failing pgTAP for project_default_locale |
| 2+3 | Schema, migration + manifest, census, skill docs; applied, types, lint, green | `9e6b725d8` feat(db): [db] project_default_locale … |

Tasks 2 and 3 share one commit, as Task 3 instructs ("commit the regenerated types with the schema change").

## Census change

`07-rpc-security.test.sql` § 8c: `project_default_locale` inserted before `project_open_for_voters` in both strings; descriptions "six" → "seven" (anon) and "the same six plus" → "the same seven plus" (authenticated, twelve in all). Siblings 201/203 may add names: resolve by the alphabetical union.

## Verification

- RED: file 62 items 1-7 `not ok`, abort at item 8 (missing function), 66 other files ok (`Files=67, Tests=3065`).
- GREEN: `test:db` PASS `Files=67, Tests=3072`; `db:lint:sql` 0 errors (3 pre-existing FK-index warnings); `check:schema-equivalence` EQUAL; `assert:migrations-frozen` 8 migrations OK; `db:types` regenerated (`Returns: string` though NULL is possible — handled by the frontend).
- Applied migrations equalled the tree's in both locked shells (recorded in evidence).

## Test-count deltas

pgTAP files +1 (67), planned assertions +14 (on-disk sum 3063); E2E 0.

## Deviations from Plan

- No `PUBLIC` EXECUTE assertion: 07 has no PUBLIC-privilege form to copy; omitted as the plan allows.
- The skill's planned-assertion total was 3042 before this plan but the on-disk sum without file 62 is 3049; the skill now records the re-measured 3063 rather than 3042 + 14.
- The DB run used the wave-B locked form (`yarn db:reset` inside `flock`, no `openvaa-stack-up`) per the execution rules.

## Deferred E2E

None — no frontend or test file changes.

Evidence: `.planning/workstreams/contestant-production/phases/202-finnish-default-locale-from-one-source/evidence/202-01-db.md`

## Self-Check: PASSED
