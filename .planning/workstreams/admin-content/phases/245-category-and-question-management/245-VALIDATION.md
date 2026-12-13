---
phase: 245
slug: category-and-question-management
status: draft
nyquist_compliant: false
wave_0_complete: false
created: 2026-12-13
---

# Phase 245 — Validation Strategy

> Per-phase validation contract for feedback sampling during execution. Built from `245-RESEARCH.md` § Validation Architecture.

---

## Test Infrastructure

| Property | Value |
|----------|-------|
| **Framework** | Vitest (jsdom, `expectNoAxeViolations`); pgTAP (`supabase test db`); Playwright through `tests/scripts/e2e-run.sh` |
| **Config file** | `apps/frontend/vitest.config.ts`; `tests/playwright.config.ts` |
| **Quick run command** | `yarn workspace @openvaa/frontend vitest run src/lib/admin/questions src/routes/admin/\(protected\)/questions src/lib/api/adapters/supabase/adminWriter src/lib/analytics/pageviewRoutes.test.ts` |
| **Full suite command** | `yarn test:unit && yarn lint:check && yarn workspace @openvaa/frontend check && yarn typecheck`; DB, inside one stack-lock hold: `yarn db:reset && yarn workspace @openvaa/supabase test:db && yarn db:lint:sql && yarn check:schema-equivalence` |
| **Estimated runtime** | quick ~60 s; unit suite ~10 min; pgTAP ~3 min; full E2E ~55 min |

---

## Sampling Rate

- **After every task commit:** the quick vitest command. For DB tasks, pgTAP `83` plus `00-helpers` in a hold.
- **After every plan:** `yarn lint:check`, `frontend check` and `yarn test:unit` (the whole frontend suite, not only admin). Also a targeted E2E run per touched project: `admin-questions`, `admin-a11y-scan`, `admin-contestants` for the menu, and `voter-journey` once, after the first E2E data writes. Every new test is red first.
- **Phase gate (final plan):** the full run `245-full`. The expected total, 1044 + N(`admin-questions`) + 2 (`admin-a11y-scan`), is committed before the run. Every other project must equal `restack-full` title for title.
- **Max feedback latency:** 120 s for the quick loop.

---

## Per-Task Verification Map

The planner fills one row per task. The requirement-level map:

| Requirement | Behavior | Test Type | Automated Command | File Exists | Status |
|-------------|----------|-----------|-------------------|-------------|--------|
| MANAGE-01 | Grouping, filter semantics, effective status (3 states), Status filter overlap, totals | unit | `listModel.test.ts`, `listQuery.test.ts` | ❌ W0 | ⬜ pending |
| MANAGE-01 | Load: draft-inclusive reads, counts joined, counts failure → "—", no calls when not admitted | unit | `questions/page.server.test.ts` | ❌ W0 | ⬜ pending |
| MANAGE-01 | Writer `readQuestionManagement`, `questionAnswerCounts` | unit | `supabaseAdminWriter.test.ts` | ✅ extend | ⬜ pending |
| MANAGE-01 | Sections, five filters, counts equal service-role counts | E2E | `--project admin-questions` | ❌ W0 | ⬜ pending |
| MANAGE-02 | Create (draft, appended, non-UUID external id), edit (merge locales, OV007 banner), type change confirm | unit | `categories/**/page.server.test.ts`, `externalId.test.ts`, `CategoryForm.svelte.test.ts` | ❌ W0 | ⬜ pending |
| MANAGE-02 | Create, edit in all 7 locales, delete empty category, conflict banner | E2E | `--project admin-questions` | ❌ W0 | ⬜ pending |
| MANAGE-03 | `admin_reorder_questions`: role matrix, 22023, OV013, positions, only moved rows bump, refusal leaves order whole | pgTAP | `83-admin-reorder-questions.test.sql` (red before `00036`) | ❌ W0 | ⬜ pending |
| MANAGE-03 | `reorderModel`, `reorderDrag`, `ReorderControls` + axe, action refusals | unit | quick run | ❌ W0 | ⬜ pending |
| MANAGE-03 | Keyboard and drag reorder; reload keeps order; forced failure leaves old order; stale → Reload | E2E | `--project admin-questions` | ❌ W0 | ⬜ pending |
| MANAGE-04 | `readiness.ts` rules; actions re-check on the re-read row; 422 reasons | unit | `readiness.test.ts`, `questions/page.server.test.ts` | ❌ W0 | ⬜ pending |
| MANAGE-04 | Publish disabled with reason; category dialog states N; publish/unpublish owned category | E2E | `--project admin-questions` | ❌ W0 | ⬜ pending |
| MANAGE-05 | Question delete strips answers; non-empty category delete → 23503 | pgTAP | `83-…` (negative control in a hold) | ❌ W0 | ⬜ pending |
| MANAGE-05 | Delete body: counts 0 / n / unknown, Unpublish instead + axe | component | quick run | ❌ W0 | ⬜ pending |
| MANAGE-05 | Counts named, type-to-confirm delete, Unpublish instead, non-empty category explained | E2E | `--project admin-questions` | ❌ W0 | ⬜ pending |
| MANAGE-06 | Route constants and `pageviewRoutes` registration | unit | `pageviewRoutes.test.ts`, `routeConsistency.test.ts` | ✅ | ⬜ pending |
| MANAGE-06 | AdminNav entry (en, fi) and front-page entry lead to the list | E2E | `--project admin-questions` | ❌ W0 | ⬜ pending |
| all | 7-locale parity of `adminApp.questions.json`; catalog namespaces | unit/static | `translations.test.ts`; `yarn assert:i18n-catalog-namespaces` | ✅ extend | ⬜ pending |
| all | Admin kit markup guard | static | `yarn assert:admin-kit-markup` | ✅ | ⬜ pending |
| all | Light/dark axe of the list page | E2E | `--project admin-a11y-scan` (14 → 16) | ✅ extend | ⬜ pending |

*Status: ⬜ pending · ✅ green · ❌ red*

---

## Wave 0 Requirements

- [ ] `apps/supabase/supabase/tests/database/83-admin-reorder-questions.test.sql` — red before migration `00036`
- [ ] `apps/frontend/src/lib/admin/questions/{readiness,listQuery,listModel,reorderModel,externalId}.test.ts`
- [ ] Component tests for the new components and `CategoryForm`
- [ ] `routes/admin/(protected)/questions/page.server.test.ts` and `categories/**/page.server.test.ts`
- [ ] `tests/tests/specs/admin/admin-questions.spec.ts`, its fixture and data module; the `admin-questions` project in `playwright.config.ts`
- [ ] `245-…/scripts/e2e-hold.sh` and `applied-gate.sh` (copied from an earlier phase, paths adjusted)

---

## Manual-Only Verifications

| Behavior | Requirement | Why Manual | Test Instructions |
|----------|-------------|------------|-------------------|
| Visual fit of the list and reorder mode with the operator's branding | MANAGE-01, MANAGE-03 | Taste; axe and E2E cover function and contrast | Open `/admin/questions` in light and dark, reorder a category, check against `245-UI-SPEC.md` |
| Native review of the six non-en locales of `adminApp.questions.json` | all | Translation quality | A native speaker reads each locale file |

---

## Validation Sign-Off

- [ ] All tasks have `<automated>` verify or Wave 0 dependencies
- [ ] Sampling continuity: no 3 consecutive tasks without automated verify
- [ ] Wave 0 covers all MISSING references
- [ ] No watch-mode flags
- [ ] Feedback latency < 120 s
- [ ] `nyquist_compliant: true` set in frontmatter

**Approval:** pending
