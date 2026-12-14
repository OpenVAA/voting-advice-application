---
phase: 246
slug: question-editor
status: approved
nyquist_compliant: true
wave_0_complete: false
created: 2026-12-14
revised: 2026-12-14
---

# Phase 246 — Validation Strategy

> Per-phase validation contract for feedback sampling during execution. Derived from `246-RESEARCH.md` § Validation Architecture and aligned with plans 246-01 … 246-15.

---

## Test Infrastructure

| Property | Value |
|----------|-------|
| **Framework** | vitest (unit, jsdom + `expectNoAxeViolations`); pgTAP via `supabase test db`; Playwright via `tests/scripts/e2e-run.sh` (through `$P246/scripts/e2e-hold.sh`) |
| **Config file** | `apps/frontend/vitest.config.ts`; `packages/app-shared` / `packages/data` vitest defaults; `tests/playwright.config.ts` |
| **Quick run command** | `cd apps/frontend && npx vitest run src/lib/admin/questions "src/routes/admin/(protected)/questions" src/lib/api/adapters/supabase/adminWriter src/lib/server/admin` |
| **Full suite command** | `yarn test:unit` and `tests/scripts/e2e-run.sh --run-dir tests/e2e-runs/246-full --no-db-reset --no-watch` (246-15 only) |
| **Estimated runtime** | quick ~60 s; unit ~5 min; one targeted E2E project ~5-15 min; full E2E ~42 min (E2E_SLOW_HOST) |

---

## Sampling Rate

- **After every task commit:** the task's `<automated>` verify (the quick run command or the touched unit file for code tasks).
- **After every plan:** pgTAP for the touched tests (held), the gates line, and one targeted `tests/scripts/e2e-run.sh … --project <p>` run per affected project (one run per project; the wrapper keeps only its last `--project`).
- **Before `/gsd:verify-work`:** one complete, non-void full E2E run (246-15) judged against `245-full` (1088) plus the summed per-plan deltas: expected 1114 (admin-questions +24, admin-a11y-scan +2, every other project 0).
- **Max feedback latency:** 60 seconds for the per-task unit verifies.
- **Accepted latency exceptions** (each is a held stack operation that cannot be shortened, and each sits at the end of its plan's red→green cycle, so no feedback is delayed behind it):
  - 246-04 Task 2: its verify runs `yarn db:reset`, the applied-version gate and pgTAP 80-83 inside the stack lock (several minutes). The schema change must be applied to be tested; the faster `<automated>` checks of Tasks 1 and 3 bracket it.
  - Plans' targeted E2E runs (246-02, -03, -04, -05, -07, -11, -12, -13, -14) and pgTAP holds (246-04, 246-12 Task 2) run inside the action; their `<automated>` verify only reads the recorded run directory and evidence, which takes seconds.
  - 246-15 Task 2: the full run (~42 min) is the phase gate itself.

---

## Per-Task Verification Map

| Requirement | Behavior | Test Type | Automated Command | Plan / Task | File Exists | Status |
|-------------|----------|-----------|-------------------|-------------|-------------|--------|
| (infra) | Phase scripts, baseline, number check; `editor` catalogue in seven locales | static | 246-01 verifies (`bash -n`, `node --check`, `yarn assert:i18n-catalog-namespaces` + key-set compare) | 246-01 T1, T2 | ❌ W0 | ⬜ pending |
| D-02/05/06 | `keyBetween` edges, one-row move = one write, reversal, exhaustion re-key, no mutation, ties/nulls | unit | `cd packages/app-shared && npx vitest run src/utils/orderKeys.test.ts src/utils/bySortOrderThenId.test.ts` | 246-02 T1 | ❌ W0 | ⬜ pending |
| D-11 | `DataRoot.questions` category-first; voter/contestant readers unchanged | unit + e2e | `cd packages/data && npx vitest run src/root` + targeted runs of the six question-reading projects | 246-02 T2 | ✅ extend | ⬜ pending |
| D-03 | Fractional `sort_order`; integers still parse; CSV `number` codec incl. `1e-7`; `invalid_number` | unit | `cd packages/app-shared && npx vitest run src/data/schemas/questionAdmin.schema.test.ts src/data/interchange` | 246-03 T1, T2 | ✅ extend | ⬜ pending |
| D-01/09/10 | 22023 bad keys, OV013 set/order mismatch, 42501, only moved rows written, `get_questions` category-first | pgTAP | `yarn workspace @openvaa/supabase test:db supabase/tests/database/00-helpers.test.sql supabase/tests/database/83-admin-reorder-questions.test.sql` (held) | 246-04 T1 (RED), T2 (GREEN) | ✅ rewrite | ⬜ pending |
| D-07/08/13 | Writer diffs per sibling list, sends only moves, retries once on stale; new category key | unit | `cd apps/frontend && npx vitest run src/lib/api/adapters/supabase/adminWriter` | 246-04 T3 | ✅ extend | ⬜ pending |
| EDIT-01 | Per-type parse/validation, type switch drops old keys, `min<max`, ordinal not flat | unit | `cd apps/frontend && npx vitest run src/lib/admin/questions/questionForm.test.ts` | 246-05 T2 | ❌ W0 | ⬜ pending |
| EDIT-02/04 | `choiceId` uniqueness, external id `question-` + 10, scope fields lift | unit | `cd apps/frontend && npx vitest run src/lib/admin/questions/scopeFields.test.ts src/lib/admin/questions/choiceId.test.ts src/lib/admin/questions/externalId.test.ts src/lib/admin/questions/categoryForm.test.ts` | 246-05 T1 | ❌ W0 | ⬜ pending |
| EDIT-05 | Every semantic code; move, text, same-type category change not semantic | unit | `cd apps/frontend && npx vitest run src/lib/admin/questions/semanticDiff.test.ts src/lib/admin/questions/components/SemanticChanges.svelte.test.ts` | 246-06 T1, T2 | ❌ W0 | ⬜ pending |
| EDIT-04/05/06 | Writer reads and `saveQuestion` (OV007 → changed, OV012 → answers, …); refusal codes → localised keys, no raw DB text | unit | `cd apps/frontend && npx vitest run src/lib/api/adapters/supabase/adminWriter src/lib/admin/questions/questionRefusals.test.ts` | 246-07 T1, T2 | ❌ W0 | ⬜ pending |
| EDIT-01/02 | `ChoiceEditor` (ids and values unchanged after move, numeric id round trip) and `TypeSettings` P1–P6 | unit | `cd apps/frontend && npx vitest run src/lib/admin/questions/components/ChoiceEditor.svelte.test.ts src/lib/admin/questions/components/TypeSettings.svelte.test.ts` | 246-08 T1, T2 | ❌ W0 | ⬜ pending |
| EDIT-04/05/06 | Server load/save: `custom_data` patch keeps job keys, external id retry on 23505, server `confirm` re-check, `confirmed=true` → write, 409 carries counts | unit | `cd apps/frontend && npx vitest run src/lib/server/admin/questionEditor.test.ts` | 246-09 T1 | ❌ W0 | ⬜ pending |
| EDIT-01/02/03/05/06 | `QuestionForm`: sections, missing-translation lines, readiness, banners, D1 open/Cancel/Confirm (`confirmed=true` + submit), leave guard dirty/clean | unit | `cd apps/frontend && npx vitest run src/lib/admin/questions/components` | 246-10 T1 (RED), T2, T3 (GREEN) | ❌ W0 | ⬜ pending |
| EDIT-01/02/03/04/06 | Edit route; edit, choice move, missing translation, job key, conflict, errors in the browser | unit + e2e | `cd apps/frontend && npx vitest run "src/routes/admin/(protected)/questions/[questionId=uuid]"` + `--project admin-questions` (+12) | 246-11 T1 (RED), T2, T3 (GREEN) | ✅ spec extend | ⬜ pending |
| EDIT-02/05 | "Confirm writes" at the database: a relabel of an answered question's choices, every id kept, is accepted and keeps the answers (option (c)) | pgTAP | `yarn workspace @openvaa/supabase test:db supabase/tests/database/81-question-integrity-guards.test.sql` (held) | 246-12 T2 | ✅ extend | ⬜ pending |
| EDIT-05/06 | D1 with counts and Cancel; confirmed save refused with OV012 (no uuid, no candidate name); leave guard | e2e | `--project admin-questions` (+7) | 246-12 T1, T3 | ✅ spec extend | ⬜ pending |
| EDIT-01/02 | Create route; every panel family created with choices and settings in every editor locale (`en`, `fi`, `sv`) | unit + e2e | `cd apps/frontend && npx vitest run "src/routes/admin/(protected)/questions/new"` + `--project admin-questions` (+4) | 246-13 T1 (RED), T2 | ✅ spec extend | ⬜ pending |
| EDIT-01/04 | List entry points (name link, Add question, empty-category action) | unit + e2e | `cd apps/frontend && npx vitest run src/lib/admin/questions/components/QuestionCategorySection "src/routes/admin/(protected)/questions/page.svelte.test.ts"` + `--project admin-questions` (+1) | 246-14 T1 (RED), T2 | ✅ extend | ⬜ pending |
| a11y | Editor states light + dark: new, edit, conflict, errors, D1 (`-confirm`), D2 (`-leave`) as `declareLightAndDarkScans` pairs in `admin-questions` (246-11, 246-12, 246-13); one base-question edit-page entry `admin-question-editor` in `admin-a11y-scan` (+2, 246-14); unit axe in every component test | e2e + unit | `--project admin-questions`; `--project admin-a11y-scan`; the component vitest files above | 246-11 T3, 246-12 T3, 246-13 T2, 246-14 T2 | ✅ extend | ⬜ pending |
| Gates | schema, types, catalog, kit markup, hygiene, bundle, number check | static | `yarn db:lint:sql && yarn check:schema-equivalence && yarn assert:migrations-frozen && yarn assert:rpc-nullability && yarn assert:project-scoped-queries && yarn assert:i18n-catalog-namespaces && yarn assert:admin-kit-markup && yarn assert:comment-hygiene && yarn assert:a11y-scan-wiring` | 246-15 T1 | ✅ | ⬜ pending |
| Phase gate | Full E2E `246-full` = 1114, per project equal to `245-full` + deltas, ADDED titles exactly this phase's | e2e | `$HOLD 246-full` + the 246-15 T2 judge | 246-15 T2 | ✅ | ⬜ pending |

Targeted E2E projects: `admin-questions` (246-03, -05, -07, -11, -12, -13, -14), `admin-a11y-scan` (246-14), and — after the `DataRoot.questions` and `get_questions` order change (246-02, 246-04) — the six projects that read question order: `voter-journey`, `contestant-journey`, `cold-entry-dataroot`, `cold-entry-dataroot-contestant`, `voter-journey-mobile`, `voter-results-redraw` (0 delta each).

*Status: ⬜ pending · ✅ green · ❌ red · ⚠️ flaky*

---

## Wave 0 Requirements

- [ ] `packages/app-shared/src/utils/orderKeys.test.ts` (246-02 T1)
- [ ] `apps/frontend/src/lib/admin/questions/{questionForm,semanticDiff,choiceId,questionRefusals,externalId,scopeFields}.test.ts` (246-05, 246-06, 246-07)
- [ ] Component tests: `QuestionForm`, `ChoiceEditor`, `TypeSettings`, `SemanticChanges` `.svelte.test.ts` (246-06, 246-08, 246-10)
- [ ] Server and route tests: `src/lib/server/admin/questionEditor.test.ts`, `questions/new/page.server.test.ts`, `questions/[questionId=uuid]/page.server.test.ts` (246-09, 246-11, 246-13)
- [ ] pgTAP 83 rewritten for the new reorder signature (246-04 T1); pgTAP 81 relabel cells (246-12 T2)
- [ ] `adminQuestions.fixture.ts`: owned questions per type, job-key write, version bump (246-11); base answered question record/restore (246-12); create helpers (246-13)

Each is created by the plan task named, red before green; `wave_0_complete` flips when 246-11 has landed the fixture and every unit file exists.

---

## Manual-Only Verifications

All phase behaviors have automated verification.

---

## Validation Sign-Off

- [x] All tasks have `<automated>` verify or Wave 0 dependencies
- [x] Sampling continuity: no 3 consecutive tasks without automated verify
- [x] Wave 0 covers all MISSING references
- [x] No watch-mode flags
- [x] Feedback latency < 60s for per-task unit verifies; the held-stack exceptions are listed under Sampling Rate
- [x] `nyquist_compliant: true` set in frontmatter

**Approval:** approved 2026-12-14 (planner revision 2, aligned with 246-01 … 246-15)
</content>
</invoke>
