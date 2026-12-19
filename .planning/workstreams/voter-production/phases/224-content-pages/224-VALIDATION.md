---
phase: 224
slug: content-pages
status: draft
nyquist_compliant: true
wave_0_complete: true
created: 2026-12-19
---

# Phase 224 — Validation Strategy

> Per-phase validation contract for feedback sampling during execution.

---

## Test Infrastructure

| Property | Value |
|----------|-------|
| **Framework** | Vitest (app-shared: node; frontend: jsdom), Playwright 1.63 (targeted and throwaway runs only) |
| **Config file** | package vitest defaults, `apps/frontend/vitest.config.ts`, `tests/playwright.config.ts` |
| **Quick run command** | `yarn workspace <workspace> vitest run <path>` for the task's test file |
| **Full suite command** | `yarn test:unit` (unit only; no full E2E in this phase, Phase 229 makes it) |
| **Estimated runtime** | quick < 30 s; unit suite ~6 min; each targeted project run 3-20 min |

---

## Sampling Rate

- **After every task commit:** the task's vitest file(s) (`<automated>` in each task).
- **After every plan:** the touched workspace's `vitest run`, `svelte-check` for frontend plans, scoped lint.
- **E2E (operator standing rule 2026-12-18):** no full suite and no new canonical tests. Inside plans 02-09, a throwaway tightly scoped run only if a mount test cannot settle a doubt. Plan 10 runs the targeted existing projects (`perm-branding-editor`, `perm-org-matching`, `perm-front-page`, `cold-entry-dataroot`, `voter-results-redraw`, `voter-journey`, `a11y-smoke`) against `223-full-2`'s per-project counts, and one throwaway spec on the `perm-front-page` dataset, parked afterwards. No CI evidence push.
- **Before `/gsd:verify-work`:** plan 10's gates, targeted runs and throwaway run green.
- **Max feedback latency:** 60 s for task-level checks.

---

## Per-Task Verification Map

| Task ID | Plan | Wave | Requirement | Threat Ref | Secure Behavior | Test Type | Automated Command | File Exists | Status |
|---------|------|------|-------------|------------|-----------------|-----------|-------------------|-------------|--------|
| 224-01-01 | 01 | 1 | PAGES-01 | T-224-01 | payload table inert in the prototype | spike doc | headings check + clean product tree | ❌ created in task | ⬜ pending |
| 224-01-02 | 01 | 1 | PAGES-01 | T-224-02 | operator decides the dependency | checkpoint | verdict recorded in SPIKE and CONTEXT | — | ⬜ pending |
| 224-02-01 | 02 | 2 | PAGES-02/04/05 | T-224-03 | strict per-locale image | unit | `yarn workspace @openvaa/app-shared vitest run src/data/schemas/storedImage.schema.test.ts src/data/utils/pickLocaleImage.test.ts` | ❌/✅ | ⬜ pending |
| 224-02-02 | 02 | 2 | PAGES-02/04/05 | T-224-03/04 | unknown keys refused at every level | unit | `yarn workspace @openvaa/app-shared vitest run src/data/schemas src/settings/theme` | ❌ created in task | ⬜ pending |
| 224-02-03 | 02 | 2 | PAGES-03 | — | N/A | unit | `yarn workspace @openvaa/app-shared vitest run` | ✅ extend | ⬜ pending |
| 224-03-01 | 03 | 2 | PAGES-02 | T-224-02 | exact pin, lockfile only the package | install | `yarn install --immutable` | — | ⬜ pending |
| 224-03-02 | 03 | 2 | PAGES-02 | T-224-01/05/06 | XSS table, forced rel, sanitizeHtml unchanged | unit + mount + axe | `yarn workspace @openvaa/frontend vitest run src/lib/utils/sanitize.test.ts src/lib/utils/markdown.test.ts src/lib/components/markdown` | ❌ created in task | ⬜ pending |
| 224-04-01 | 04 | 3 | PAGES-02/04/05 | T-224-07 | storage paths only | unit | `yarn workspace @openvaa/frontend vitest run src/lib/api/adapters/supabase` | ❌/✅ | ⬜ pending |
| 224-04-02 | 04 | 3 | PAGES-02/05 | T-224-04 | N/A | mount + axe | `yarn workspace @openvaa/frontend vitest run src/lib/dynamic-components/pageHero` | ❌ created in task | ⬜ pending |
| 224-04-03 | 04 | 3 | PAGES-04/05 | T-224-11 | retained video: keep / pause / clear per navigation | unit | `yarn workspace @openvaa/frontend vitest run src/lib/contexts/layout src/lib/dynamic-components/pageHero` | ❌ created in task | ⬜ pending |
| 224-05-01 | 05 | 4 | PAGES-02/03/05 | T-224-01 | HTML in override limited to the allow-list | mount | `yarn workspace @openvaa/frontend vitest run "src/routes/(voters)/about" src/lib/i18n` | ❌ created in task | ⬜ pending |
| 224-05-02 | 05 | 4 | PAGES-02/03 | — | N/A | mount | `yarn workspace @openvaa/frontend vitest run "src/routes/(voters)/info" "src/routes/(voters)/privacy"` | ❌/✅ | ⬜ pending |
| 224-06-01 | 06 | 4 | PAGES-05 | — | N/A | mount | `yarn workspace @openvaa/frontend vitest run "src/routes/(voters)/intro"` | ❌ created in task | ⬜ pending |
| 224-06-02 | 06 | 4 | PAGES-04 | T-224-09/10 | link text cannot break out; load untouched | unit + guard | `yarn workspace @openvaa/frontend vitest run src/lib/utils/markdown.test.ts "src/routes/(voters)/(located)"` | ✅ extend | ⬜ pending |
| 224-07-01 | 07 | 3 | PAGES-02/04 | T-224-12/14 | poster rule; hero files never cleaned up | unit | `yarn workspace @openvaa/frontend vitest run src/lib/admin/branding src/lib/server/branding/brandingUpload.test.ts` | ✅ extend | ⬜ pending |
| 224-07-02 | 07 | 3 | PAGES-02/04 | T-224-11/13 | gate before form; 409 before files | unit | `yarn workspace @openvaa/frontend vitest run src/lib/server/branding "src/routes/admin/(protected)/branding/page.server.test.ts"` | ❌/✅ | ⬜ pending |
| 224-08-01 | 08 | 4 | PAGES-02/04 | — | N/A | mount + axe | `yarn workspace @openvaa/frontend vitest run src/lib/admin/branding/components` | ✅ extend | ⬜ pending |
| 224-08-02 | 08 | 4 | PAGES-02/04 | — | N/A | mount + axe | `yarn workspace @openvaa/frontend vitest run "src/routes/admin/(protected)/branding" src/lib/i18n` | ✅ extend | ⬜ pending |
| 224-09-01 | 09 | 5 | all | — | N/A | docs | `yarn format:check` | ✅ extend | ⬜ pending |
| 224-09-02 | 09 | 5 | all | — | N/A | docs | `yarn workspace @openvaa/docs generate:docs && yarn workspace @openvaa/docs validate:links` | ✅ | ⬜ pending |
| 224-10-01 | 10 | 6 | all | — | N/A | gates | `yarn build && yarn lint:check && yarn format:check && yarn workspace @openvaa/frontend check && yarn test:unit` + every `assert:*` | ✅ | ⬜ pending |
| 224-10-02 | 10 | 6 | all | — | N/A | e2e targeted | seven `tests/scripts/e2e-run.sh … --project <p>` runs | ✅ | ⬜ pending |
| 224-10-03 | 10 | 6 | PAGES-02..05 | T-224-01/17 | XSS inert in a browser; row restored | e2e throwaway | `tests/scripts/e2e-run.sh --run-dir tests/e2e-runs/224-throwaway --no-db-reset --no-watch --project perm-front-page` (uncommitted specMatch widening) | ❌ written, run, parked | ⬜ pending |

*Status: ⬜ pending · ✅ green · ❌ red · ⚠️ flaky*

---

## Wave 0 Requirements

Existing infrastructure covers all phase requirements; every new test file is created red-first by the task that adds its code.

---

## Manual-Only Verifications

| Behavior | Requirement | Why Manual | Test Instructions |
|----------|-------------|------------|-------------------|
| The intro video's captions and transcript on a real phone | PAGES-05 | iOS media behaviour is not reproducible headless (222 precedent) | On staging after the next deploy, set an intro video hero for a test project, open `/intro` on an iPhone, play, toggle captions and the transcript |

---

## Validation Sign-Off

- [x] All tasks have `<automated>` verify or Wave 0 dependencies
- [x] Sampling continuity: no 3 consecutive tasks without automated verify
- [x] Wave 0 covers all MISSING references
- [x] No watch-mode flags
- [x] Feedback latency < 60 s
- [x] `nyquist_compliant: true` set in frontmatter

**Approval:** pending
