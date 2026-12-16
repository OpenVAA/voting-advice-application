---
created: 2026-11-29
title: State or undo the narrowed matching of the indexed account lookups
area: database
tags: [database, supabase, auth, docs, improvement]
keywords: [account-lookup, btrim, instance-id, gotrue-index, migration-00006]
source: "Phases 197-200 code review, IN-05"
files:
  - apps/supabase/supabase/schema/506-invitation-rpcs.sql
  - apps/supabase/supabase/schema/301-auth-functions.sql
  - apps/supabase/supabase/migrations/00006_account_lookup_indexes.sql
audit_acknowledged:
  milestone: v2.18
  at: 2026-12-12
triage:
  date: 2026-12-13
  package: "supabase"
  app: "none"
  type: "docs"
  type2: "tech-debt"
  size: XS
  prod_risk: L
  user_visible: no
  needs_decision: yes
  possibly_stale: no
  worked_on_elsewhere: "none"
  note: "Doc the btrim/instance_id narrowing or restore; info-level review finding"
---

# State or undo the narrowed matching of the indexed account lookups

## Origin

Finding IN-05 (info) of the phases 197-200 code review, `.planning/workstreams/contestant-production/phases/200-accessible-component-patterns-and-scan-coverage/197-200-REVIEW.md`, filed as a todo on 2026-11-29 rather than fixed in the review-fix pass.

## Problem

Migration `00006` moved `email_holds_grant_in_project` and `caller_pending_email_taken` onto indexes. The stored address is no longer `btrim`'d, and rows whose `instance_id` is not the nil UUID are now excluded. That matches the GoTrue index, and the test helpers insert the nil instance id, but the migration header says the lookups keep "the same ... answers". An account inserted by hand with a NULL `instance_id` or a padded address now silently stops matching: for recovery links, for identity placeholders and for the pending-email-taken check.

## Solution

Either state the narrowed semantics in the function comments and the migration header, or keep `btrim` as a residual filter: `AND lower(u.email) = p_email` already uses the index, and the trim can be applied to the probe side only. A change to the schema needs a new appended migration and a `[db]` commit tag.
