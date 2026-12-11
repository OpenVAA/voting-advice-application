---
phase: "212"
slug: "ranking-questions-in-the-database-and-bulk-import"
status: validated
nyquist_compliant: true
wave_0_complete: true
created: "2026-12-09"
validated: "2026-12-11"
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

From `212-RESEARCH.md` § Phase Requirements → Test Map; every refusal asserts its exact message; the pgTAP file was seen wholly red at `00025` before the migration (`evidence/`).

| Req | Behavior | Type | File / command | Status |
|-----|----------|------|----------------|--------|
| DB-01 | The `preferenceOrder` label exists | pgTAP | `76-preference-order-questions.test.sql` § 1 | ✅ green |
| DB-01 | Accepted settings: no bounds, min only, max only, both, explicit nulls, min = max = n | pgTAP `lives_ok` | `76-…` § 2 | ✅ green |
| DB-01 | Refused settings: no/object choices, < 2 choices, non-object choice, missing/object/boolean/null/numeric/empty/blank id, repeated id, fractional or string bound, bound 0, bound > n, min > max (CR-01 made ids strings, so the research's `1` vs `"1"` case is refused as a numeric id) | pgTAP `throws_ok` exact | `76-…` § 2 | ✅ green |
| DB-02 | Accepted answers: complete, ordered, with info, partial in bounds (min, max), null, organization | pgTAP `lives_ok` + `is` | `76-…` § 3 | ✅ green |
| DB-02 | Refused answers: non-array, `[]`, numeric/object/boolean/null item, unknown id, repeated id, < min, > max, partial with no bounds, organization | pgTAP `throws_ok` exact | `76-…` § 4 | ✅ green |
| DB-02 / D-06 | Edit guard: raise min, lower max (candidate and organization), add a choice under a complete ranking, remove a ranked choice refused; widening accepted; adding a choice with max set to the former count accepted (IN-03 remedy, added 2026-12-11) | pgTAP `throws_like` / `lives_ok` | `76-…` § 6 | ✅ green |
| DB-02 | Existing types unchanged; one `validate_answer_value`, pinned search path | pgTAP | `08-triggers.test.sql`, `60-function-hardening.test.sql`, `76-…` § 1, full suite | ✅ green |
| DB-03 | `bulk_import` stores a ranking question, refuses bad bounds, an answer to it is stored and read back | pgTAP | `76-…` § 7 | ✅ green |
| DB-03 | `StoredAnswersSchema` accepts a ranking | vitest | `packages/app-shared/src/data/schemas/storedAnswers.schema.test.ts` | ✅ green |
| DB-03 | Generated types know the label and the fourth argument | gate | `yarn db:types` leaves `packages/supabase-types` unchanged; `preferenceOrder` in `database.ts` | ✅ green |
| DB-03 (D-07) | dev-seed emits valid rankings, `choicesForType` gives choices | vitest | `packages/dev-seed/tests/emitters/answers.test.ts`, `tests/latent/project.test.ts`, `tests/generators/QuestionsGenerator.test.ts` | ✅ green |
| DB-03 (D-08) | Provider lifts bounds for ranking rows | vitest | `apps/frontend/src/lib/api/adapters/supabase/dataProvider/supabaseDataProvider.test.ts` | ✅ green |
| criterion 4 | One appended migration; schema equivalence; lint | gates | `yarn assert:migrations-frozen`, `yarn check:schema-equivalence`, `yarn db:lint:sql` (exit 0) | ✅ green |

*Status: ⬜ pending · ✅ green · ❌ red · ⚠️ flaky*

## Wave 0 Requirements

- [x] `apps/supabase/supabase/tests/database/76-preference-order-questions.test.sql`
- [x] New cases in dev-seed emitter/latent/generator tests, `storedAnswers.schema.test.ts`, `supabaseDataProvider.test.ts`

## Manual-Only Verifications

All phase behaviors have automated verification.

## Validation Sign-Off

- [x] All tasks have `<automated>` verify or Wave 0 dependencies
- [x] Sampling continuity: no 3 consecutive tasks without automated verify
- [x] Wave 0 covers all MISSING references
- [x] No watch-mode flags
- [x] `nyquist_compliant: true` set in frontmatter

**Approval:** approved 2026-12-11 (retroactive `/gsd-validate-phase 212`; operator away, recommended options taken)

## Validation Audit 2026-12-11

Retroactive audit (State A) at the v2.19 milestone audit's tech-debt pass. Run green on 2026-12-11 after `yarn db:reset`: the full pgTAP suite 85 files, 3867 assertions (76 holds 62, 77 holds 11); app-shared `storedAnswers.schema` 11/11; dev-seed's three files 52/52; frontend `supabaseDataProvider` 130/130; `check:schema-equivalence` EQUAL, `assert:migrations-frozen` 27/27, `db:lint:sql` exit 0. The same pass added migration `00027` (unique choice ids on every choice question, pgTAP 77, red at `00026`, `evidence/choice-ids-unique-red.txt`), closing the verification's 1/1.0 advisory.

| Metric | Count |
|--------|-------|
| Gaps found | 0 |
| Resolved | 0 |
| Escalated | 0 |
