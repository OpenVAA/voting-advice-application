---
created: 2026-11-29
title: Log a translation override that cannot be formatted at warn level
area: frontend
tags: [frontend, translations, admin, improvement]
keywords: [overrides, logging, icu, customization, log-level]
source: "Phases 197-200 code review, IN-03"
files:
  - apps/frontend/src/lib/i18n/overrides.ts
resolves_phase: 252
audit_acknowledged:
  milestone: v2.18
  at: 2026-12-12
triage:
  date: 2026-12-13
  package: "frontend"
  app: "admin"
  type: "tech-debt"
  size: XS
  prod_risk: L
  user_visible: no
  needs_decision: no
  possibly_stale: no
  worked_on_elsewhere: "none"
  note: "Quick win: overrides.ts still log.debug; include key not params"
---

# Log a translation override that cannot be formatted at warn level

## Origin

Finding IN-03 (info) of the phases 197-200 code review, `.planning/workstreams/contestant-production/phases/200-accessible-component-patterns-and-scan-coverage/197-200-REVIEW.md`, filed as a todo on 2026-11-29 rather than fixed in the review-fix pass.

## Problem

An override that an administrator saved with invalid ICU silently falls back to the compiled message, logged only at `debug` in `getOverride`'s catch. Production log levels hide that, so a broken customisation is never noticed.

## Solution

Log at `warn` and include the key, but not the params, which may carry user data. Consider whether the Admin App should validate ICU on save as well.

## Resolution (phase 252, 2026-12-14)

252-03, `eee6ec4ed`. `getOverride` in `apps/frontend/src/lib/i18n/overrides.ts` logs at warn with the key. A parse error logs its message (it describes the template alone); a format error logs only its name and code, because its message may quote an argument value. Params are never logged.

Red, then green: three cases in `i18n/tests/overrides.test.ts` (parse error, format error, a format error whose message carries the value) all red at HEAD, 21/21 after.

Not done here: validating ICU when the Admin App saves an override. That is an Admin App feature and stays a note.
