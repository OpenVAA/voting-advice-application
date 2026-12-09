---
phase: "212"
slug: "ranking-questions-in-the-database-and-bulk-import"
status: draft
nyquist_compliant: false
wave_0_complete: false
created: "2026-12-09"
---

# Phase 212 — Validation Strategy

> Per-phase validation contract. Source: `212-RESEARCH.md` § Validation Architecture (requirement → test map and negative controls).

## Test Infrastructure

| Property | Value |
|----------|-------|
| **Framework** | pgTAP via `supabase test db`; vitest; Playwright for E2E |
| **Config file** | `apps/supabase/supabase/config.toml`; package `vitest.config.ts`; `tests/playwright.config.ts` |
| **Quick run command** | `cd apps/supabase && npx supabase test db supabase/tests/database/00-helpers.test.sql supabase/tests/database/76-preference-order-questions.test.sql` |
| **Full suite command** | `cd apps/supabase && npx supabase test db`; `yarn test:unit`; gates `yarn db:lint:sql`, `yarn check:schema-equivalence`, `yarn assert:migrations-frozen`, `yarn lint:check` |
| **Estimated runtime** | quick pgTAP < 30 s; full DB suite a few minutes; E2E full ~60 min |

## Sampling Rate

- **After every task commit:** the quick pgTAP run or the touched package's unit tests
- **After every plan:** the full DB suite, `yarn test:unit`, the gates, and the plan's targeted E2E (212-CONTEXT D-14: `yarn db:reset` before the first run)
- **Before `/gsd-verify-work`:** everything green, including the phase's full E2E run
- **Max feedback latency:** 30 seconds

## Per-Task Verification Map

See `212-RESEARCH.md` § Phase Requirements → Test Map; every refusal asserts its exact message; the file is seen wholly red at `00025` before the migration.

## Wave 0 Requirements

- [ ] `apps/supabase/supabase/tests/database/76-preference-order-questions.test.sql`
- [ ] New cases in dev-seed emitter/latent/generator tests, `storedAnswers.schema.test.ts`, `supabaseDataProvider.test.ts`

## Manual-Only Verifications

All phase behaviors have automated verification.

## Validation Sign-Off

- [ ] All tasks have `<automated>` verify or Wave 0 dependencies
- [ ] Sampling continuity: no 3 consecutive tasks without automated verify
- [ ] Wave 0 covers all MISSING references
- [ ] No watch-mode flags
- [ ] `nyquist_compliant: true` set in frontmatter

**Approval:** pending
