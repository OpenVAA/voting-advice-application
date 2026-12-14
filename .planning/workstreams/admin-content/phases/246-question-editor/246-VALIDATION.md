---
phase: 246
slug: question-editor
status: draft
nyquist_compliant: false
wave_0_complete: false
created: 2026-12-14
---

# Phase 246 — Validation Strategy

> Per-phase validation contract for feedback sampling during execution. Derived from `246-RESEARCH.md` § Validation Architecture.

---

## Test Infrastructure

| Property | Value |
|----------|-------|
| **Framework** | vitest (unit, jsdom + `expectNoAxeViolations`); pgTAP via `supabase test db`; Playwright via `tests/scripts/e2e-run.sh` |
| **Config file** | `apps/frontend/vitest.config.ts`; `packages/app-shared` / `packages/data` vitest defaults; `tests/playwright.config.ts` |
| **Quick run command** | `cd apps/frontend && npx vitest run src/lib/admin/questions "src/routes/admin/(protected)/questions" src/lib/api/adapters/supabase/adminWriter` |
| **Full suite command** | `yarn test:unit` and `tests/scripts/e2e-run.sh --run-dir tests/e2e-runs/246-full --no-db-reset --no-watch` |
| **Estimated runtime** | quick ~60 s; unit ~5 min; full E2E ~42 min (E2E_SLOW_HOST) |

---

## Sampling Rate

- **After every task commit:** the quick run command, plus the app-shared or data unit file the task touched.
- **After every plan:** pgTAP for the touched tests, the gates line, and one targeted `tests/scripts/e2e-run.sh … --project <p>` run per affected project (one run per project; the wrapper keeps only its last `--project`).
- **Before `/gsd:verify-work`:** one complete, non-void full E2E run judged against `245-full` (1088) plus the summed per-plan deltas.
- **Max feedback latency:** 60 seconds (quick run).

---

## Per-Task Verification Map

The planner fills task ids; the requirement → test mapping is fixed:

| Requirement | Behavior | Test Type | Automated Command | File Exists | Status |
|-------------|----------|-----------|-------------------|-------------|--------|
| D-02/05/06 | `keyBetween` edges, one-row move = one write, reversal, exhaustion re-key, no mutation, ties/nulls | unit | `cd packages/app-shared && npx vitest run src/utils/orderKeys.test.ts` | ❌ W0 | ⬜ pending |
| D-03 | Fractional `sort_order`; integers still parse; CSV `number` codec incl. `1e-7` | unit | `cd packages/app-shared && npx vitest run src/data/schemas/questionAdmin.schema.test.ts src/data/interchange` | ✅ extend | ⬜ pending |
| D-01/09/10 | 22023 bad keys, OV013 set/order mismatch, 42501, only moved rows written, `get_questions` category-first | pgTAP | `yarn workspace @openvaa/supabase test:db supabase/tests/database/00-helpers.test.sql supabase/tests/database/83-admin-reorder-questions.test.sql` | ✅ rewrite | ⬜ pending |
| D-08 | Writer diffs per sibling list, sends only moves, retries once on stale | unit | `cd apps/frontend && npx vitest run src/lib/api/adapters/supabase/adminWriter` | ✅ extend | ⬜ pending |
| D-11 | `DataRoot.questions` category-first | unit | `cd packages/data && npx vitest run src/root` | ✅ extend | ⬜ pending |
| EDIT-01 | Per-type parse/validation, type switch drops old keys, `min<max`, ordinal not flat | unit + e2e | `cd apps/frontend && npx vitest run src/lib/admin/questions/questionForm.test.ts` + `--project admin-questions` | ❌ W0 | ⬜ pending |
| EDIT-02 | Choice ids/values unchanged after move; id uniqueness; numeric id round trip | unit + e2e | `npx vitest run src/lib/admin/questions/{choiceId,semanticDiff,questionForm}.test.ts src/lib/admin/questions/components/ChoiceEditor.svelte.test.ts` | ❌ W0 | ⬜ pending |
| EDIT-03 | Missing-translation lines appear/disappear; readiness line; unshown locales kept | unit + e2e | `npx vitest run src/lib/admin/questions/components/QuestionForm.svelte.test.ts` | ❌ W0 | ⬜ pending |
| EDIT-04 | `custom_data` patch keeps job keys / removes cleared; external id generated then read-only; 23505 retry | unit + e2e | `npx vitest run src/lib/admin/questions/{questionForm,externalId}.test.ts "src/routes/admin/(protected)/questions/[questionId=uuid]/page.server.test.ts"` | ❌ W0 | ⬜ pending |
| EDIT-05 | Every semantic code; refusal codes → localised keys, no raw DB text; server `confirm` re-check | unit + e2e | `npx vitest run src/lib/admin/questions/{semanticDiff,questionRefusals}.test.ts` | ❌ W0 | ⬜ pending |
| EDIT-06 | Dirty compare; leave-guard only when dirty; 409 → banner, Reload, Save again | unit + e2e | `--project admin-questions` | ✅ extend | ⬜ pending |
| a11y | New/edit/D1/D2/conflict/ErrorSummary light + dark | e2e | `--project admin-a11y-scan` | ✅ extend | ⬜ pending |
| Gates | schema, types, catalog, kit markup, hygiene | static | `yarn db:lint:sql && yarn check:schema-equivalence && yarn assert:migrations-frozen && yarn assert:rpc-nullability && yarn assert:project-scoped-queries && yarn assert:i18n-catalog-namespaces && yarn assert:admin-kit-markup && yarn assert:comment-hygiene && yarn assert:a11y-scan-wiring` | ✅ | ⬜ pending |

Targeted E2E projects: `admin-questions`, `admin-a11y-scan`, and — after the migration and reader changes — `voter-journey` and `contestant-journey`.

*Status: ⬜ pending · ✅ green · ❌ red · ⚠️ flaky*

---

## Wave 0 Requirements

- [ ] `packages/app-shared/src/utils/orderKeys.test.ts`
- [ ] `apps/frontend/src/lib/admin/questions/{questionForm,semanticDiff,choiceId,questionRefusals,externalId}.test.ts`
- [ ] Component tests: `QuestionForm`, `ChoiceEditor`, `TypeSettings`, `SemanticChanges` `.svelte.test.ts`
- [ ] Route tests: `questions/new/page.server.test.ts`, `questions/[questionId=uuid]/page.server.test.ts`
- [ ] pgTAP 83 rewritten for the new reorder signature
- [ ] `adminQuestions.fixture.ts`: owned questions per type, job-key write, version bump, base answered question

---

## Manual-Only Verifications

All phase behaviors have automated verification.

---

## Validation Sign-Off

- [ ] All tasks have `<automated>` verify or Wave 0 dependencies
- [ ] Sampling continuity: no 3 consecutive tasks without automated verify
- [ ] Wave 0 covers all MISSING references
- [ ] No watch-mode flags
- [ ] Feedback latency < 60s
- [ ] `nyquist_compliant: true` set in frontmatter

**Approval:** pending
