---
phase: 247
slug: question-import-and-export
status: planned
nyquist_compliant: true
wave_0_complete: false
created: 2026-12-15
---

# Phase 247 — Validation Strategy

> Per-phase validation contract for feedback sampling during execution. Derived from `247-RESEARCH.md` § Validation Architecture; the planner aligns the Per-Task map with the plans.

---

## Test Infrastructure

| Property | Value |
|----------|-------|
| **Framework** | vitest (unit; jsdom + `expectNoAxeViolations` for components); pgTAP via `supabase test db`; Playwright via `tests/scripts/e2e-run.sh` (through `$P247/scripts/e2e-hold.sh`) |
| **Config file** | `apps/frontend/vitest.config.ts`; `packages/app-shared` and `packages/dev-seed` vitest defaults; `tests/playwright.config.ts` |
| **Quick run command** | `cd packages/app-shared && npx vitest run src/data/interchange src/utils/csv.test.ts` and `cd apps/frontend && npx vitest run src/lib/admin/questions/import "src/routes/admin/(protected)/questions" src/lib/api/adapters/supabase/adminWriter` |
| **Full suite command** | `yarn test:unit`; pgTAP `yarn workspace @openvaa/supabase test:db supabase/tests/database/84-admin-import-questions.test.sql` (held); full E2E `$HOLD 247-full` (final plan only) |
| **Estimated runtime** | quick ~60 s; unit ~5 min; one targeted E2E project ~5-15 min; full E2E ~42 min (E2E_SLOW_HOST) |

---

## Sampling Rate

- **After every task commit:** the task's `<automated>` verify (the quick run command or the touched unit file).
- **After every plan:** pgTAP for touched tests (held), the gates line (`yarn db:lint:sql && yarn check:schema-equivalence && yarn assert:migrations-frozen && yarn assert:rpc-nullability && yarn assert:project-scoped-queries && yarn assert:i18n-catalog-namespaces && yarn assert:admin-kit-markup && yarn assert:comment-hygiene && yarn assert:a11y-scan-wiring`), and one targeted `--project <p>` run per affected project (`admin-questions` always; dev-seed unit tests when the table codec or dev-seed paths change).
- **Before `/gsd:verify-work`:** one complete, non-void full run (`247-full`) judged against `246-full` (1114) plus the summed per-plan deltas; ADDED titles exactly this phase's.
- **Max feedback latency:** 60 seconds for per-task unit verifies; held stack operations are the accepted exceptions.

---

## Per-Task Verification Map

| Requirement | Behavior | Test Type | Automated Command | Plan / Task | File Exists | Status |
|-------------|----------|-----------|-------------------|-------------|-------------|--------|
| IO-01 (kept) | v1 documents and dev-seed `.csv`/`.json` still load; clear token refused in document mode | unit | `cd packages/dev-seed && npx vitest run tests/cli/resolve-template.test.ts`; `cd packages/app-shared && npx vitest run src/data/interchange` | 247-02 T1, T2; 247-03 T2; 247-04 T2 | ✅ extend | ⬜ pending |
| IO-02 | export → import is a no-op for JSON and CSV × {default, all, none} × every question type, incl. job keys in `custom_data` | unit + e2e | `npx vitest run src/lib/admin/questions/import/planQuestionImport.test.ts`; `--project admin-questions` | 247-03 T1, T2; 247-06 T1; 247-08 T2; 247-09 T1; 247-12 T2 | ❌ W0 | ⬜ pending |
| IO-03 | BOM + `;` + decimal comma reads; neutralise/restore bijection; tab detection | unit + e2e | `cd packages/app-shared && npx vitest run src/utils/csv.test.ts src/data/interchange` | 247-02 T1, T2; 247-09 T1; 247-12 T2 | ✅ extend | ⬜ pending |
| IO-04 | partial file updates one locale; job keys kept; clear token clears; empty-over-stored notice | unit + e2e | planner tests; `--project admin-questions` | 247-03 T2 (row reader's `empty`); 247-04 T1, T2; 247-05 T2; 247-06 T1, T3; 247-13 T1 | ❌ W0 | ⬜ pending |
| IO-05 | missing category → draft auto-category in the same call; closest id; rollback leaves none | unit + pgTAP + e2e | `closestExternalId.test.ts`; pgTAP 84 (held) | 247-05 T1; 247-06 T3; 247-07 T1, T2; 247-13 T1 | ❌ W0 | ⬜ pending |
| IO-06 | sections, counts, errors with row and column; commit disabled reasons; nothing written before commit | component + e2e | `npx vitest run src/lib/admin/questions/import/components` | 247-09 T2; 247-10 T1, T2; 247-11 T1, T2, T3; 247-13 T1, T2 | ❌ W0 | ⬜ pending |
| IO-07 | action re-parses and re-plans; RPC: 42501, collection whitelist, `project_id`/uuid refusal, OV007 stale, all-or-nothing; fits check refuses removing an answered choice (`refused_answers`) | unit + pgTAP | route `page.server.test.ts`; pgTAP 84 | 247-07 T1, T2, T3; 247-08 T1, T2; 247-14 T1 | ❌ W0 | ⬜ pending |
| IO-08 | XLSX write → read round trip; lazy import absent from initial chunks | unit + e2e + bundle | `npx vitest run src/lib/admin/questions/import/xlsx.test.ts`; `measure.mjs` | 247-15 T1, T2, T3; 247-16 T1 | ❌ W0 | ⬜ pending |
| D-07/D-12 | semantic set drift → stale; version drift → stale; acknowledgement reset on rebuild | unit + e2e | planner and action tests; E2E stale via fixture write between check and commit | 247-06 T2, T3; 247-08 T2; 247-11 T1; 247-14 T1 | ❌ W0 | ⬜ pending |
| a11y | Export dialog, Step 1, full preview, stale banner, result in light and dark | e2e + unit | `--project admin-questions` | 247-10 T1, T2; 247-11 T1, T2, T3; 247-12 T1; 247-14 T2 | ✅ extend | ⬜ pending |
| D-20 | `BODY_SIZE_LIMIT=16M` in every production environment surface | config check | the JSON/tfvars/compose greps of 247-01 T2 | 247-01 T2 | ✅ extend | ⬜ pending |
| D-01..D-06, D-11, D-16 | status, order, clear token, notices, did-you-mean, absent rows; a not-ready `draft: false` create is a blocking error | unit + e2e | planner tests; `$HOLD <run> admin-questions` | 247-02 T1; 247-03 T2; 247-06 T3; 247-13 T1, T2; 247-14 T1 | ❌ W0 | ⬜ pending |
| Phase close | gates, numbers, bundle, full run `247-full` against `246-full` + deltas | full E2E | `$HOLD 247-full` | 247-16 T1, T2 | ✅ | ⬜ pending |

*Status: ⬜ pending · ✅ green · ❌ red · ⚠️ flaky*

---

## Wave 0 Requirements

- [ ] (247-01 T1) `.planning/workstreams/admin-content/phases/247-question-import-and-export/scripts/` copied from 246's (`e2e-hold.sh`, `project-pins.mjs`, `measure.mjs`, `applied-gate.sh`) and the `246-full` baseline recorded
- [ ] (247-02 T2, 247-03 T2, 247-04 T2) `packages/app-shared/src/data/interchange/parseQuestionImport.test.ts` and fixtures (Nordic Excel, multiline, `007`, formula, dotted, token)
- [ ] (247-05, 247-06, 247-09, each test written red in its own task) `apps/frontend/src/lib/admin/questions/import/*.test.ts` (planner, merge, field changes, closest id, safety, messages)
- [ ] (247-07 T1, red before the migration) `apps/supabase/supabase/tests/database/84-admin-import-questions.test.sql`
- [ ] (247-08 T2, 247-10, 247-11, 247-12 T1) Component tests for the import/export components; route action tests

---

## Manual-Only Verifications

All phase behaviors have automated verification.

---

## Validation Sign-Off

- [x] All tasks have `<automated>` verify or Wave 0 dependencies (the one checkpoint, 247-15 T1, verifies its evidence file)
- [x] Sampling continuity: no 3 consecutive tasks without automated verify
- [x] Wave 0 covers all MISSING references: each ❌ W0 test file is written red first inside the task that implements it
- [x] No watch-mode flags
- [x] Feedback latency < 60s for unit verifies (held pgTAP and E2E runs are the accepted exceptions)
- [x] `nyquist_compliant: true` set in frontmatter

**Approval:** planner, 2026-12-15 (16 plans, 16 waves)
