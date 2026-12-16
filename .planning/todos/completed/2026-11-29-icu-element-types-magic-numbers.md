---
created: 2026-11-29
title: Use the ICU parser's TYPE enum instead of magic numbers in the override formatter
area: frontend
resolves_phase: 254
tags: [frontend, translations, improvement]
keywords: [icu, intl-messageformat, overrides, magic-numbers, type-enum]
source: "Phases 197-200 code review, IN-02"
files:
  - apps/frontend/src/lib/i18n/overrides.ts
audit_acknowledged:
  milestone: v2.18
  at: 2026-12-12
triage:
  date: 2026-12-13
  package: "frontend"
  app: "none"
  type: "tech-debt"
  size: XS
  prod_risk: L
  user_visible: no
  needs_decision: no
  possibly_stale: no
  worked_on_elsewhere: "none"
  note: "Quick win; pair with the warn-level override todo (same file)"
---

# Use the ICU parser's TYPE enum instead of magic numbers in the override formatter

## Origin

Finding IN-02 (info) of the phases 197-200 code review, `.planning/workstreams/contestant-production/phases/200-accessible-component-patterns-and-scan-coverage/197-200-REVIEW.md`, filed as a todo on 2026-11-29 rather than fixed in the review-fix pass.

## Problem

`ARGUMENT_TYPES = new Set([1, 2, 3, 4, 5, 6])` and `REQUIRED_TYPES = new Set([2, 3, 4, 6])` repeat the `TYPE` enum of `@formatjs/icu-messageformat-parser` as bare numbers, and would drift silently if the enum changed.

## Solution

`import { TYPE } from '@formatjs/icu-messageformat-parser'` (add it as a direct dependency of `@openvaa/frontend` if it is only transitive through `intl-messageformat`) and spell the sets with `TYPE.argument`, `TYPE.number`, `TYPE.date`, `TYPE.time`, `TYPE.select` and `TYPE.plural`.

## Deferred by phase 252 (2026-12-14)

Not taken. `TYPE` is exported only by `@formatjs/icu-messageformat-parser`; `intl-messageformat` 12.2.1 does not re-export it, so the fix adds a direct dependency to `apps/frontend/package.json`, which v2.20 (`origin/feat/voter-production-readiness`) changes. Take it up after the v2.20 restack.

## Resolution (phase 254, 2026-12-14)

Fixed by plan 254-08. `ARGUMENT_TYPES` and `REQUIRED_TYPES` in `apps/frontend/src/lib/i18n/overrides.ts` are spelled with `TYPE.argument`, `TYPE.number`, `TYPE.date`, `TYPE.time`, `TYPE.select` and `TYPE.plural` (read from the installed 3.5.23 enum: 1 to 6) and exported for a pin in `tests/overrides.test.ts`, which also asserts the numeric sets they replaced. `@formatjs/icu-messageformat-parser` is a direct dependency at `3.5.23`, the exact descriptor `yarn.lock` held through `intl-messageformat`; one lock entry, `yarn dedupe --check` clean. Commits: `a2ef4337f` (red: the sets were not exported), `b9db41a11` (green). The formatter's 22 existing cases pass unchanged.

Closed at the phase's end (2026-12-15): the full run `tests/e2e-runs/254-final` (head `885457405`) is green, 1034/1034 in 139 projects, with the same test identities as `253-final`.
