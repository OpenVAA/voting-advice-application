---
phase: 248
slug: question-management-end-to-end-sign-off-and-docs
status: planned
nyquist_compliant: true
wave_0_complete: false
created: 2026-12-16
---

# Phase 248 — Validation Strategy

> Per-phase validation contract for feedback sampling during execution. Derived from `248-RESEARCH.md` § Validation Architecture and aligned with plans 248-01 … 248-07.

---

## Test Infrastructure

| Property | Value |
|----------|-------|
| **Framework** | Playwright via `tests/scripts/e2e-run.sh` (only through `$P248/scripts/e2e-hold.sh`); vitest (frontend, dev-seed, tests utils, docs); pgTAP via `yarn workspace @openvaa/supabase test:db` (gate only, no new pgTAP); Node guard scripts with self-tests |
| **Config file** | `tests/playwright.config.ts`; `apps/frontend/vitest.config.ts`; `packages/dev-seed` vitest defaults; `apps/docs` vitest `server` project |
| **Quick run command** | `node scripts/assert-admin-literals.mjs` and `cd apps/frontend && npx vitest run src/lib/i18n/tests/translations.test.ts src/lib/admin/questions/import "src/routes/admin/(protected)/questions"` |
| **Full suite command** | `yarn test:unit`; full E2E `bash $P248/scripts/e2e-hold.sh 248-full` (248-07 only) |
| **Estimated runtime** | quick ~60 s; unit ~5 min; leaf project (`admin-a11y-scan`, `admin-questions`) ~5–25 min; a run that pulls `PERM_CHAIN_ANCHOR` (`perm-question-drafts`) most of an hour; `admin-access` (pulls the whole chain) about a full run; full E2E ~1.5 h with 3 workers |

---

## Sampling Rate

- **After every task commit:** the task's `<automated>` verify.
- **After every plan:** one targeted green `$HOLD` run per affected project after the plan's last code commit (248-01: `perm-question-drafts`; 248-02: `admin-access` (every admin leaf and the perm chain) and `invitation-landing`, with `perm-closed-project` deferred to `248-full` with a recorded reason; 248-03: `admin-access`; 248-04: `perm-question-drafts` (its anchor closure holds `admin-questions` and `admin-a11y-scan`); 248-05/06: docs gates, no E2E project serves them), red-first runs for every new test, and `project-pins.mjs` against `247-full`.
- **Before `/gsd:verify-work`:** one complete, non-void full run `248-full` equal to `247-full` (1140) plus the summed recorded deltas (planned 1152 over 143 projects); ADDED titles exactly this phase's; REMOVED empty.
- **Max feedback latency:** 60 s for per-task unit verifies; held E2E runs are the accepted exceptions.

---

## Per-Task Verification Map

| Requirement | Behavior | Test Type | Automated Command | Plan / Task | File Exists | Status |
|-------------|----------|-----------|-------------------|-------------|-------------|--------|
| CLOSE-01 | management, editor, CSV/JSON/XLSX round trip on owned rows (base `sort_order` renumbered and restored, asserted) | e2e | `$HOLD <run> admin-questions` | existing (92), traced in 248-07 T3 | ✅ | ⬜ pending |
| CLOSE-01 | draft question, question in a draft category, draft info question absent for an anonymous voter (walk and results), published siblings present | e2e | `$HOLD 248-01-green perm-question-drafts` | 248-01 T1, T2, T3 | ❌ W0 | ⬜ pending |
| CLOSE-01 | same for the candidate (questions overview, profile) | e2e | same run | 248-01 T2, T3 | ❌ W0 | ⬜ pending |
| CLOSE-01 | admin viewing the voter app sees what anon sees; admin publish/unpublish of a question and of a category reaches the voter | e2e | same run | 248-01 T2, T3 | ❌ W0 | ⬜ pending |
| CLOSE-02 | key and placeholder parity in seven locales; no untranslated string | unit | `cd apps/frontend && npx vitest run src/lib/i18n/tests/translations.test.ts` | 248-03 T2; 248-04 T1 | ✅ | ⬜ pending |
| CLOSE-02 | no static English literal or English `error()` message in the Admin scope (eight `error()` calls fixed) | guard + unit | `node scripts/assert-admin-literals.mjs` (+ `--self-test`), in `yarn lint:check`; route unit tests | 248-02 T1, T2 | ❌ W0 | ⬜ pending |
| CLOSE-02 | front-page exception exactly one line, recorded | diff check | the exact two-line staged-diff check of 248-02 | 248-02 T2 | — | ⬜ pending |
| CLOSE-02 | no English catalogue string rendered on Admin pages in fi/sv; the fi 404 page translated | unit + e2e | `yarn test:unit:tests englishLeakScan`; `$HOLD 248-03-green admin-access` | 248-03 T1, T2, T3 | ❌ W0 | ⬜ pending |
| CLOSE-02 | tool banners show catalogue text, never a raw error | grep | `command grep -rn "'Unknown error'" apps/frontend/src/routes/admin` prints nothing | 248-03 T2 | ✅ | ⬜ pending |
| CLOSE-02 (247 warning) | check reply has no `refusals`; dead issue codes and keys gone; `refused_answers` kept | unit + e2e | `cd apps/frontend && npx vitest run src/lib/admin/questions/import "src/routes/admin/(protected)/questions"`; `$HOLD 248-04-green perm-question-drafts` | 248-04 T1, T2 | ✅ extend | ⬜ pending |
| CLOSE-02 (human) | native review of fi/sv sheets and da/et/fr/lb drafts | manual | sheets in `review/`, items in `248-HUMAN-UAT.md` | 248-04 T2 | — | ⬜ pending |
| CLOSE-03 | docs site builds, links valid, navigation includes the format page | build/unit | `yarn workspace @openvaa/docs check && yarn workspace @openvaa/docs validate:links && yarn workspace @openvaa/docs test:unit && yarn format:check` | 248-05 T1, T2 | ✅ tooling | ⬜ pending |
| CLOSE-03 | skills and READMEs accurate against the code | grep + review | the grep verifies of 248-06; reviewer reads the diffs | 248-06 T1, T2 | — | ⬜ pending |
| CLOSE-04 | numbers and v2.20 boundary re-checked against current tips | record | `git fetch origin` + `git ls-tree`; `evidence/248-numbers.md` | 248-07 T1 | — | ⬜ pending |
| CLOSE-04 | every gate green; complete full run equal to the expectation (incl. deferred `perm-closed-project`) | gates + full E2E | gate list in 248-07 T2; `$HOLD 248-full`; `project-pins.mjs tests/e2e-runs/248-full <projects> --baseline tests/e2e-runs/247-full` | 248-07 T2, T3 | ✅ scripts copied | ⬜ pending |

*Status: ⬜ pending · ✅ green · ❌ red · ⚠️ flaky*

---

## Wave 0 Requirements

- [ ] `packages/dev-seed/src/templates/e2e/perm/perm-question-drafts.ts` + registration (248-01 T1)
- [ ] `tests/tests/setup/perm/perm-question-drafts.{setup,teardown}.ts`, the first `PERM_CHAIN` entry, `tests/README.md` (248-01 T1)
- [ ] `tests/tests/specs/perm/perm-question-drafts.spec.ts` (248-01 T2)
- [ ] `scripts/assert-admin-literals.mjs` + fixture + `.violations`, wired into `lint:check` (248-02 T1, T2)
- [ ] `tests/tests/utils/englishLeakScan.ts` + unit test + three `locale:` tests (248-03 T1, T2)
- [x] `$P248/scripts/` copies of `e2e-hold.sh`, `project-pins.mjs` (baseline `247-full`), `applied-gate.sh`, `measure.mjs`, `voter-grep.mjs` (written at planning)

---

## Manual-Only Verifications

| Behavior | Requirement | Why Manual | Test Instructions |
|----------|-------------|------------|-------------------|
| Native wording of fi/sv Admin strings | CLOSE-02 | needs a native speaker | `248-HUMAN-UAT.md`; review `review/fi`, `review/sv`, apply with `translation-review:apply` |
| Native wording of da/et/fr/lb drafts | CLOSE-02 | no review tool for these locales | `248-HUMAN-UAT.md` |
| Skills read accurately | CLOSE-03 | prose accuracy is not machine-checkable | reviewer compares the 248-06 diffs with the migration and component sources |
| Answered-question editor walk-through, long-preview layout, production body limit, kit look under v2.20 branding | carry-overs 241/246/247 | visual or production-only | `248-HUMAN-UAT.md` |

---

## Validation Sign-Off

- [x] All tasks have `<automated>` verify or a Wave 0 dependency
- [x] Sampling continuity: no 3 consecutive tasks without automated verify
- [x] Wave 0 covers all MISSING references
- [x] No watch-mode flags
- [x] Feedback latency < 60 s for per-task verifies
- [x] `nyquist_compliant: true` set in frontmatter

**Approval:** planned 2026-12-16
