---
created: 2026-11-29
title: Document, and consider guarding, the project trigger on auth.users
area: database
tags: [database, supabase, auth, docs, improvement]
keywords: [auth-users-trigger, identity-match-values, gotrue, security-definer, resilience]
source: "Phases 197-200 code review, IN-06"
files:
  - apps/supabase/supabase/schema/506-invitation-rpcs.sql
  - apps/supabase/supabase/migrations/00006_account_lookup_indexes.sql
  - apps/supabase/README.md
  - .claude/skills/database/schema-reference.md
audit_acknowledged:
  milestone: v2.18
  at: 2026-12-12
triage:
  date: 2026-12-13
  package: "supabase"
  app: "none"
  type: "docs"
  type2: "security"
  size: S
  prod_risk: M
  user_visible: no
  needs_decision: yes
  possibly_stale: no
  worked_on_elsewhere: "none"
  note: "Trigger failure would break auth writes; doc in README + maybe exception guard"
---

# Document, and consider guarding, the project trigger on auth.users

## Origin

Finding IN-06 (info) of the phases 197-200 code review, `.planning/workstreams/contestant-production/phases/200-accessible-component-patterns-and-scan-coverage/197-200-REVIEW.md`, filed as a todo on 2026-11-29 rather than fixed in the review-fix pass.

## Problem

The trigger that keeps `private.identity_match_values` in sync is correctly hardened (`SECURITY DEFINER`, `search_path = ''`, EXECUTE revoked), but it is the only object of the project that runs inside the auth service's own transactions. Any later change to `private.identity_match_values` (a constraint, a revoked privilege on the owner, a lock held by a long migration) would turn every sign-up and every app-metadata write into a 500. Nothing in the test suite exercises a GoTrue-originated write through it, only direct SQL updates.

## Solution

Note in `apps/supabase/README.md` or the database skill that the table is on the auth write path. Consider an `EXCEPTION WHEN others THEN RETURN NULL` guard (with a log), so that the index degrades instead of breaking sign-in, with the lookup falling back to the metadata scan when no row exists.
