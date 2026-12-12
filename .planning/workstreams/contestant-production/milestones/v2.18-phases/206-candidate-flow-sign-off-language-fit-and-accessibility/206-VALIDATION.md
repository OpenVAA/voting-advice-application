---
phase: 206
slug: candidate-flow-sign-off-language-fit-and-accessibility
status: complete
nyquist_compliant: true
wave_0_complete: true
created: 2026-12-05
---

# Phase 206 — Validation Strategy

> Per-phase validation contract for feedback sampling during execution.

---

## Test Infrastructure

| Property | Value |
|----------|-------|
| **Framework** | vitest (frontend `test:unit`, tests workspace `test:unit:tests`, supabase `test:unit`), Playwright 1.63.0 (E2E through `tests/scripts/e2e-run.sh`; opt-in visual run through `tests/scripts/visual-container.sh`), the repository's `assert:*` scripts |
| **Config file** | `apps/frontend/vitest.config.ts`, `tests/vitest.config.ts`, `tests/playwright.config.ts` |
| **Quick run command** | `yarn workspace @openvaa/frontend vitest run <file>` / `yarn vitest run --config tests/vitest.config.ts <file>` / `yarn typecheck:tests` |
| **Full suite command** | `yarn test:unit`; the full E2E only in the gap round's last plan: `tests/scripts/e2e-run.sh --run-dir tests/e2e-runs/206-full --no-db-reset --no-watch` |
| **Estimated runtime** | unit files < 60 s; one-project E2E runs 5-25 min; full E2E about 60 min (not in these plans) |

---

## Sampling Rate

- **After every task commit:** the touched unit files, `yarn typecheck:tests` for spec/fixture changes, eslint on touched files, `yarn assert:comment-hygiene`.
- **After every plan:** each new or rewritten E2E test red (clip plant or planted break) then green in one-project runs, each run made once in the task's action and checked by its verify through `evidence/206-run-check.py` (a verify never reruns E2E); one targeted green run per affected project after the last code commit (ruling 2026-11-09); deltas and title pins against `209-full-2` (973).
- **Before `/gsd:verify-work`:** the gap round's last plan makes the phase's one full-suite run, green, judged against `209-full-2` + 39 (`contestant-entry-phone`) + 4 (`contestant-identity-provider`) + the gap round's deltas.
- **Max feedback latency:** 60 s for unit checks; E2E feedback per targeted run.

---

## Per-Task Verification Map

| Task ID | Plan | Wave | Requirement | Threat Ref | Secure Behavior | Test Type | Automated Command | File Exists | Status |
|---------|------|------|-------------|------------|-----------------|-----------|-------------------|-------------|--------|
| 206-01-01 | 01 | 1 | I18N-11 | T-206-01 | clip step cannot pass vacuously | static + list pin | `yarn typecheck:tests && yarn eslint <files> && yarn assert:comment-hygiene` | ✅ | ✅ green |
| 206-01-02 | 01 | 1 | I18N-11 | T-206-01, T-206-02 | plant never left in tree | E2E red (plant) + green | action runs the red script and the green run once; verify: `206-run-check.py` `206-01-runs.md red --red`, `green --green --project perm-contestant-nominations=164` | ❌ W0 (red script, checker) | ✅ green |
| 206-02-01 | 02 | 2 | I18N-11 | T-206-03a | en callers unchanged | unit + typecheck + eslint | `yarn vitest run --config tests/vitest.config.ts tests/tests/utils/localePath.test.ts && yarn typecheck:tests` | ❌ W0 | ✅ green |
| 206-02-02 | 02 | 2 | I18N-11 | T-206-03a | — | typecheck + eslint | `yarn typecheck:tests && yarn eslint <fixtures>` | ✅ | ✅ green |
| 206-02-03 | 02 | 2 | I18N-11 | T-206-03a, T-206-03b | every fixture consumer green | E2E covering | action runs `--project perm-closed-project` once; verify: `206-run-check.py` `206-02-runs.md covering --green` (counts = `209-full-2`) and every `green-*` line | ✅ | ✅ green |
| 206-03-01 | 03 | 3 | I18N-11 | T-206-04a, T-206-04b | stored language never left fi/sv | list pin + eslint | `npx playwright test -c tests/playwright.config.ts --list --project contestant-entry-phone` (67) | ✅ spec, ❌ new tests | ✅ green |
| 206-03-02 | 03 | 3 | I18N-11 | T-206-01 | — | E2E red (plant, all 65 run) + unplanted run → fix list | action runs the red script once; verify: `206-run-check.py` `206-03-runs.md red --red --project contestant-entry-phone=67`, `unplanted` line present | ❌ W0 | ✅ green |
| 206-03-03 | 03 | 3 | I18N-11 | T-206-06, T-206-07, T-206-08 | text-only catalogue edits | unit (tdd, conditional `buttonWrap.test.ts`) + E2E green (+ covering if shared CSS changed) | `yarn workspace @openvaa/frontend test:unit`, `translations.test.ts`; `206-run-check.py` `206-03-runs.md green --green --project contestant-entry-phone=67` and every `covering`/`green-*` line (covering map: shared component or `app.css` → `perm-closed-project`; contestant screen → its projects + scans; shortened string, en included → every project referencing key or en text + scans) | ❌ W0 (conditional) | ✅ green |
| 206-04-01 | 04 | 4 | I18N-11 | T-206-05a, T-206-05b | — | E2E red (plant) | `--list` 48; action runs the red script once; verify: `206-run-check.py` `206-04-runs.md red --red --project contestant-identity-provider=4` | ❌ W0 | ✅ green |
| 206-04-02 | 04 | 4 | I18N-11 | T-206-05a | — | E2E green | `206-run-check.py` `206-04-runs.md green --green --project contestant-identity-provider=48` and every covering-map line (03's map); `206-03-shortened.md` format | ✅ | ✅ green |
| 206-05-01 | 05 | 1 | I18N-10 | T-206-12 | strict UTF-8, delimiter detection | unit (tdd) | `yarn workspace @openvaa/frontend vitest run scripts/translation-review/csv.test.ts scripts/translation-review/keyUsage.test.ts` | ❌ W0 | ✅ green |
| 206-05-02 | 05 | 1 | I18N-10 | T-206-13 | no reviewer identity column | unit (tdd, real-catalogue + use-scope coverage) | `yarn workspace @openvaa/frontend vitest run scripts/translation-review/exportReviewSheets.test.ts` (scope: every namespace in the Contestant App's import closure, incl. ancestor `+layout`/`+error` and `#layouts/main`) | ❌ W0 | ✅ green |
| 206-05-03 | 05 | 1 | I18N-10 | T-206-09, T-206-10, T-206-11 | text only; tag/placeholder parity; staged write | unit (tdd) + svelte-check | `yarn workspace @openvaa/frontend vitest run scripts/translation-review && yarn workspace @openvaa/frontend check` | ❌ W0 | ✅ green |
| 206-06-01 | 06 | 5 | I18N-10 | T-206-16 | opt-in capture inert by default | list pin + asserts | `PLAYWRIGHT_REVIEW_SHOTS=1 npx playwright test -c tests/playwright.config.ts --list --project translation-review-shots`; default total unchanged | ❌ W0 | ✅ green |
| 206-06-02 | 06 | 5 | I18N-10 | T-206-14, T-206-15 | test data only in the pack | artefact check | BOM + header + PNG count checks; `206-run-check.py` `206-06-runs.md green-shots`, `green-editor-shots` | ❌ (produced) | ✅ green |
| 206-06-03 | 06 | 5 | I18N-10 | T-206-16 | — | E2E green | `206-run-check.py` `206-06-runs.md green --green --project perm-contestant-nominations=164`; no review PNG in that run dir | ✅ | ✅ green |
| 206-07-01 | 07 | 1 | A11Y-13 | T-206-17 | no stored password | unit (tdd) | `yarn workspace @openvaa/frontend vitest run src/lib/utils/password-validation` | ❌ W0 | ✅ green |
| 206-07-02 | 07 | 1 | A11Y-13 | T-206-17, T-206-18 | sitting guard incl. the password manager | unit (tdd) + mutation check | `yarn workspace @openvaa/frontend vitest run src/lib/utils/password-validation src/lib/components/passwordSetter` | ❌ W0 | ✅ green |
| 206-08-01 | 08 | 1 | A11Y-08 | T-206-19, T-206-20, T-206-21 | prints no secret; local project only; teardown | script tried + typecheck + eslint | `yarn typecheck:tests`; `yarn tsx tests/scripts/manual-walk-setup.ts --check` (0 after teardown) | ❌ W0 | ✅ green |
| 206-08-02 | 08 | 1 | A11Y-08, A11Y-13 | T-206-22 | shapes and roles only | completeness grep | the source-id loop of the plan's verify | ❌ (produced) | ✅ green |
| 206-09-01 | 09 | 5 | A11Y-08 | T-206-23, T-206-24 | image by digest; server stopped | container control | `tests/scripts/visual-container.sh --run-dir tests/e2e-runs/206-visual-egress --block-egress --egress-control-only` (0) | ✅ | ✅ green |
| 206-09-02 | 09 | 5 | A11Y-08 | T-206-23 | — | opt-in visual E2E | `visual-container.sh --update-snapshots-all` then verify run (both 0) | ✅ script, stale images | ✅ green |
| 206-10-01 | 10 | 6 | I18N-10 | — | — | diff check | `git diff --stat <export commit> HEAD -- apps/frontend/messages/{fi,sv} …` | ✅ | ✅ green |
| 206-10-02 | 10 | 6 | I18N-10, A11Y-08, A11Y-13 | T-206-27 | — | **operator checkpoint** | returned files present (plan verify) | manual | ✅ done 2026-12-08 (password part skipped, OD-206-10-1) |
| 206-10-03 | 10 | 6 | A11Y-08, A11Y-13 | T-206-27, T-206-28, T-206-29 | no names or passwords; gap round required | unit + record | password harness; `grep "Phase 206 open: gap round required."` | ✅ | ✅ green |
| 206-11-01 | 11 | 7 | I18N-10 | T-206-25, T-206-26, T-206-30 | text-only apply | unit + script | `translations.test.ts`, `mailTemplates.test.ts`, `179.1-approved-strings.mjs`, prettier, svelte-check | ✅ | ✅ green |
| 206-11-02 | 11 | 7 | I18N-10 | T-206-30 | — | targeted E2E | action: one `e2e-run.sh --project <p>` per fi/sv-reading project; verify: `206-run-check.py` `206-11-apply.md <green-p> --green` for every recorded line, or "no corrections: no run" | ✅ | ✅ no corrections: no run (OD-206-10-2) |
| 206-12-01 | 12 | 8 | A11Y-08 | — | a navigating `href` Button is a link | unit (red first) + svelte-check | `yarn workspace @openvaa/frontend vitest run src/lib/components/button` | ✅ | ✅ green |
| 206-12-02 | 12 | 8 | A11Y-08 | — | — | typecheck + eslint + list pin | `yarn typecheck:tests`; `--list` (one title renamed) | ✅ | ✅ green |
| 206-12-03 | 12 | 8 | A11Y-08 | — | — | E2E red (old role planted) + green targeted + covering | `206-run-check.py` `206-12-runs.md` red/green/covering lines (covering 1018/1018) | ✅ | ✅ green |
| 206-13-01 | 13 | 9 | A11Y-08 | T-206-51 | staging rows not dropped | record grep | plan verify (carry file, ROADMAP, 207-09 plan and guide) | ✅ | ✅ green |
| 206-13-02 | 13 | 9 | I18N-11, A11Y-08 | T-206-52 | void/partial run not taken | gates + full E2E | `206-run-check.py` `206-13-full-run.md green --green` (`tests/e2e-runs/206-full`) | ✅ | ✅ green |
| 206-13-03 | 13 | 9 | I18N-10, I18N-11, A11Y-08, A11Y-13 | T-206-50, T-206-54 | waived requirements not ticked | record grep | plan verify (REQUIREMENTS, todos, 207-09 deploy HEAD, ROADMAP, STATE) | ✅ | ✅ green |

*Status: ⬜ pending · ✅ green · ❌ red · ⚠️ flaky*

---

## Wave 0 Requirements

- [x] `pageGeometry.expectNothingClipped`, the clip plant red script and `evidence/206-run-check.py` (206-01)
- [x] `tests/tests/utils/localePath.ts` + `localePath.test.ts`; locale parameters on the entry-screen fixtures (206-02)
- [x] the 39 new `contestant-entry-phone` tests with the `preferred_locale` restore (206-03); the 4 CI1 tests (206-04)
- [x] `apps/frontend/scripts/translation-review/*` and their tests (206-05)
- [x] the opt-in `translation-review-shots` project (206-06)
- [x] `passwordSuggestionShapes.ts` + `passwordSuggestions.test.ts` (206-07)
- [x] `tests/scripts/manual-walk-setup.ts` (206-08)
- No framework install needed.

---

## Manual-Only Verifications

| Behavior | Requirement | Why Manual | Test Instructions |
|----------|-------------|------------|-------------------|
| fi and sv strings read by native speakers and corrected | I18N-10 | language judgement by a native speaker | `206-review/README.md`; returned sheets applied by `translation-review:apply` (206-11) |
| The entry flow by keyboard alone and with VoiceOver + Safari (NVDA + Firefox if Windows), fi and en | A11Y-08 | what a screen reader announces and how a person moves cannot be fully automated | `206-WALK.md` sections 1-11 and the carried rows; findings in `206-FINDINGS.md`, each pinned by a test or scan in the gap round |
| Browser and manager password suggestions on set-password and reset | A11Y-13 | the generators live in the operator's browsers | `206-WALK.md` password table → `RECORDED_SHAPES` + `SITTING` (206-10); failing shapes fixed red-first in the gap round |
| Control-edge visual sign-off; the four regenerated baselines | A11Y-08 (P200 carried) | visual judgement | `206-WALK.md` P200-a, P200-b |
| PreventNavigation's native `window.confirm`; 201 stated limits | A11Y-08 (carried) | axe cannot reach a native dialog | `206-WALK.md` sections 8-9 and the stated-limits row |
| C.16–C.20: the identity provider's panel, CI1, CI2 and the served `default_locale` column on staging | A11Y-08 (carried) | needs the provider's real test environment and a served `fi` build | carried to 207-09 (`evidence/206-13-carry.md`; 207-09 guide § Phase 206's staging rows and step 10) |

**Outcomes (2026-12-08):** the walk done 2026-12-08 (49 flow rows pass; F-01 fixed by 206-12); the password shapes skipped (OD-206-10-1); the native review returned no changes (OD-206-10-2); the control edge and baselines pass; the PreventNavigation confirm passed in the walk and C.4, C.5 accepted as stated limits; C.16–C.20 carried to 207-09.

---

## Validation Sign-Off

- [x] All tasks have `<automated>` verify or Wave 0 dependencies
- [x] Sampling continuity: no 3 consecutive tasks without automated verify
- [x] Wave 0 covers all MISSING references
- [x] No watch-mode flags
- [x] Feedback latency within the targets above
- [x] `nyquist_compliant: true` set in frontmatter

**Approval:** complete 2026-12-08 — the phase's one full-suite run `tests/e2e-runs/206-full` is green (`evidence/206-13-full-run.md`).
