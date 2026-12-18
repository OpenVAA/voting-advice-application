---
phase: 248-question-management-end-to-end-sign-off-and-docs
verified: 2026-12-18T01:28:13Z
status: human_needed
score: 10/10 UAT gaps closed in code and E2E (4/4 success criteria still verified)
overrides_applied: 0
re_verification:
  previous_status: human_needed
  previous_score: 4/4 success criteria; UAT 248-HUMAN-UAT.md then recorded 10 failed truths (tests 3 and 4)
  gaps_closed:
    - "The Admin App's header and content column (with its background) fill the screen horizontally on the front page and every subpage"
    - "Admin content columns are full width by default; max-width applies only to prose (titles, ingresses etc.)"
    - "The question editor's Save button is disabled when there are no changes"
    - "A secondary Cancel button left of Save goes back to the questions list and discards changes"
    - "The Cancel + Save row sticks to the bottom of the container while its section is visible, here and in other Admin sections whose save actions may be off-screen"
    - "Error and success messages appear above the Save button and are dismissable, in the editor and everywhere in the Admin App"
    - "Locale names are shown in the selected UI locale (in en: Finnish, not Suomi)"
    - "The import dialog is no taller than its content needs; the action buttons stay fully visible and the preview gives up height instead, down to a sensible rem-based minimum"
    - "The preview step has no 'Choose another file' action (removed to save space)"
    - "The preview's Needs confirmation section carries an alert icon and its title is in text-destructive"
  gaps_remaining: []
  regressions: []
human_verification:
  - test: "UAT test 3 re-check: the question editor on an answered question (layout width, idle Save with No changes to save, Cancel left of Save, sticky save row incl. the error summary on a phone, dismissible messages above Save, language names in en and fi; and the flows that passed before: confirmation, conflict banner, leave dialog, unload prompt)"
    expected: "Every reported issue of test 3 is gone and the passed flows behave as before"
    why_human: "Visual layout and the feel of the sticky row and dismissals; the operator's judgement closes a UAT issue"
  - test: "UAT test 4 re-check: long import preview in light and dark, desktop and phone (dialog no taller than its content, Import changes and Cancel always in view, rows region giving up height, no Choose another file, Needs confirmation heading with warning icon in the error colour, Commit's disabled reason above Import changes)"
    expected: "Every reported issue of test 4 is gone; section order, inner scroll and the disabled reason as before"
    why_human: "Visual layout in two schemes and two widths"
  - test: "Operator decisions the gap plans recorded (248-gaps-full-run.md § Human re-check, items a-i): notably the contestant page's profile fields keeping the shared lang.* endonym labels, text-error in place of text-destructive (the theme has no destructive colour), the v2.20-owned Admin front page keeping its own narrower column, the error summary moved into the sticky save row, idle Save on fresh new-question and new-category pages, load-failure alerts dismissible by default"
    expected: "The operator accepts each deviation or asks for a follow-up"
    why_human: "Scope and design decisions, not verifiable in code"
  - test: "Still open from 248-HUMAN-UAT.md: tests 1 and 2 (native fi/sv and da/et/fr/lb review; deferred by the operator, not blocking) and test 6 (theme colours under v2.20 branding; blocked until v2.20 merges)"
    expected: "As recorded in 248-HUMAN-UAT.md"
    why_human: "Translation quality and a later merge"
---

# Phase 248: Gap Closure Re-verification (UAT gaps 1-10, plans 248-08..248-17)

**Verified:** 2026-12-18T01:28:13Z at `2d7446a1d` (`feat/admin-content-editing`)
**Status:** human_needed
**Re-verification:** Yes — after gap closure of the 10 failed truths in `248-HUMAN-UAT.md` § Gaps

Method: each gap's truth was checked in the source at HEAD, not from the SUMMARYs; the E2E title that proves it was read; the phase-end run was confirmed from its own `summary.json`. E2E was not rerun.

## Gap Results

| # | Gap truth (248-HUMAN-UAT.md) | Status | Evidence in code |
|---|------------------------------|--------|------------------|
| 1 | Header and content column fill the window, front page and every subpage | ✓ VERIFIED | `routes/admin/+layout.svelte` wraps the shared `Layout` in `<div class="flex min-h-dvh w-full flex-col" data-testid="admin-shell">`; every Admin route (front page and entry pages included) renders under it. `Layout.svelte` and `Header.svelte` unchanged since `248-full` (empty `git diff --stat aa305de4a HEAD` over the v2.20-owned files). E2E `admin-access › layout: the header and the page fill the window …` measures header and `main` width against `clientWidth` and no horizontal scroll at 1280 and 390 px on home, questions list and question info. |
| 2 | Content full width by default; max-width only on prose | ✓ VERIFIED (front-page exception for operator) | New `lib/admin/components/page/AdminPage.svelte` composes `MainContent` with `contentClass="!max-w-none !items-stretch"`, ingress in `max-w-xl`, title keeps MainContent's `max-w-xl`. All 11 protected pages except the v2.20-owned front page use `<AdminPage` (grep); no other `max-w` wrapper on those pages. E2E `layout: the content column spans the page …` asserts content ≥ viewport − padding and title/ingress ≤ 36rem. The front page keeps `MainContent` (v2.20 owns it; recorded decision (a)). |
| 3 | Editor Save disabled with no changes | ✓ VERIFIED | `QuestionForm.svelte`: `dirty = canonical(model) !== baseline` (baseline set `onMount`), `saveIdle = !dirty && !newer && !mountedWithPostedValues`, passed to `FormActions submitDisabled` with reason `adminApp.kit.formActions.unchanged`; the button stays focusable via `aria-disabled` and a press posts nothing. Same on the category form (`CategoryForm.svelte`). E2E `editor: Save question waits for a change and says why …` asserts aria-disabled, description, zero form-action posts, and re-idle after reverting the edit. |
| 4 | Cancel left of Save, back to list, discards | ✓ VERIFIED | `QuestionForm.cancel()` sets `leaving = true` (releases the `beforeNavigate` guard) then `goto(AdminAppQuestions)`; `FormActions` renders Cancel before Save in the row. E2E `editor: Cancel returns to the questions list without asking and writes nothing` checks Cancel's box is left of Save's, no dialog, URL is the list and the stored row is byte-equal. Category: `category: Save category waits for a change, and Cancel returns …`. |
| 5 | Sticky Cancel + Save row, reusable across the Admin App | ✓ VERIFIED | Kit `FormActions.svelte`: `sticky bottom-0 z-10` by default, message area `max-h-[40vh] overflow-y-auto`. Used by `QuestionForm`, `CategoryForm`, `EntityFieldsForm`, question-info and argument-condensation generate forms, and reorder mode in `questions/+page.svelte`. E2E for the editor (row within 8 px of the window bottom at 1280×600, stays put on scroll, rests after the last section; ≤ 332 px tall on a phone with errors), reorder and the contestant fields form. Generate forms' stickiness has no E2E (human re-check). |
| 6 | Messages above Save and dismissible, everywhere | ✓ VERIFIED (exclusions for operator) | `StatusBanner.svelte`: `canDismiss` defaults true for success/error in live/alert mode; Dismiss button `adminApp.kit.statusBanner.dismiss`; key-based re-show; focus to caller target, dialog control or `h1`. Only two `dismissible={false}` remain, both the warning-tone conflict banners that passed UAT. Editor/category status, refusals and error summary are in `FormActions`' `messages`/status above Save; pages keep always-mounted sr-only live regions (`role="status"` in the editor, category and contestant pages). `ActionResultReport` has `onDismiss`; login error is a kit `StatusBanner`. 248-09's inventory lists every surface; the (d) exclusions (field errors, ErrorSummary, job standing messages, counts, sr-only announcers, the shared closable `Alert`) are reasoned. |
| 7 | Locale names in the UI locale | ✓ VERIFIED (one shared-component exception for operator) | `lib/admin/utils/localeNames.ts` uses `Intl.DisplayNames([uiLocale], {type:'language'})`; `projectLocaleNames(uiLocale)` delegates to it; no call without a UI locale under `lib/admin`/`routes/admin` (grep); all ten callers pass `ctx.locale`; `LanguageSelector` and `AccountSummary` use `localeName(code, ctx.locale)`; no `lang.*` lookup left under `lib/admin`/`routes/admin`. E2E `editor: language names are in the interface's language …` (Finnish/Swedish in en, suomi/ruotsi in fi). Exception: the contestant page's profile fields render through the shared `EntityProfileFields`/`Input` parts that keep `lang.*` endonyms (decision (d)). |
| 8 | Import dialog no taller than content; actions in view; preview shrinks to a rem minimum | ✓ VERIFIED | `AdminDialog.svelte`: box `flex flex-col`, body `min-h-0 flex-col overflow-y-auto`, actions outside the body. `ImportPreview.svelte`: rows region `min-h-[min(10rem,var(--import-rows-height))] shrink overflow-y-auto`. E2E `import: a long preview keeps Commit and Cancel in view and the dialog no taller than its content …` at 1280×720 and 390×664 (actions in view, region scrolls, ≥ 10rem on desktop; a short preview's region equals its rows' height). |
| 9 | No Choose another file | ✓ VERIFIED | No such button in `ImportDialog.svelte`'s preview actions (Commit, Cancel only); no "another file"/`chooseAnother` key in any `messages/*` or the generated `translationKey.ts`. E2E `import: the preview offers only Commit and Cancel …` asserts 3 buttons (Commit, Cancel, Close dialog) and none in the body. |
| 10 | Needs confirmation: alert icon, destructive title | ✓ VERIFIED (colour token for operator) | `ImportPreview.svelte` `acknowledge` heading: `class="text-md text-error gap-xs flex items-center"` with `<Icon name="warning" aria-hidden="true" />`. `text-error` stands in for `text-destructive` because the theme has no `destructive` colour (decision (h)); same E2E test asserts the icon and colour; axe scans of the preview stay green in the run. |

**Score:** 10/10 gap truths verified in code and covered by a green E2E title (or unit tests where noted).

## Optional side finding (248-10)

`docker-compose.dev.yml` now defaults `PUBLIC_SUPABASE_URL` to `${PUBLIC_SUPABASE_URL:-http://supabase.localhost:54321}` with `extra_hosts: "supabase.localhost:host-gateway"`; the deployment guide (line 422) documents the default and the hosts-file fallback; `scripts/tests/deploymentTemplates.test.ts` 19/19 here. ✓ VERIFIED (no E2E drives compose).

## Phase-end Full Run

Read directly from `tests/e2e-runs/248-gaps-full-4/`: `summary.json` counts total 1169, passed 1169, failed 0, flaky 0, skipped 0, didNotRun 0; `void: null`; `wrapperExit` 0; `exit` and `wrapper-exit` files 0; no `VOID-host-suspend.txt`; `preflight-successes` 1, `preflight-failures` 0; `restore: ok`; `head` `3d47ac6e3`. My own comparison of `byProject` against `evidence/248-gaps-expected.json` (committed in `65d716c40`, before the first run): 144 projects, sum 1169, 0 mismatches, no extra project. Commits after `3d47ac6e3` touch `.planning/` only, so the run covers the tree at HEAD. The earlier red runs (`248-gaps-full`, `-2`) and the cut-off `-3` are recorded with their causes in `evidence/248-gaps-full-run.md`; the fixes were test-side (form-action post detection, cold-path budget) plus `6ad1f6f67` (dialog body/import rows region containing hidden text). ✓ VERIFIED.

## Behavioral Spot-Checks (this verification)

| Behavior | Command | Result | Status |
|----------|---------|--------|--------|
| Kit units (FormActions, StatusBanner, AdminPage, AdminDialog, LanguageSelector, localeNames) | `npx vitest run` over those paths | 7 files, 85 tests passed | ✓ PASS |
| Question management, AccountSummary, i18n parity | `npx vitest run src/lib/admin/questions …AccountSummary… translations.test.ts` | 44 files, 1414 tests passed | ✓ PASS |
| Compose template | `npx vitest run scripts/tests/deploymentTemplates.test.ts` | 19 passed | ✓ PASS |
| Svelte check | `yarn workspace @openvaa/frontend check` | 2958 files, 0 errors, 0 warnings | ✓ PASS |
| Guards | `assert-admin-literals`, `assert:admin-kit-markup`, `assert:comment-hygiene` | 0 findings each, self-tests pass | ✓ PASS |
| Debt markers | added lines of the 117 non-planning files changed since `83b991329` | no `TBD`/`FIXME`/`XXX` | ✓ PASS |

## Anti-Patterns / Notes

| Item | Severity | Note |
|------|----------|------|
| SUMMARY commit hashes | ℹ️ Info | 248-09 and 248-12 SUMMARYs cite pre-rebase hashes (`380629d09`, `a0bb96147`, `a9c1295bd`) not in the branch after the rebase onto akita-ship-wip; the code they describe is present. |
| `layout:` E2E covers three pages | ℹ️ Info | The fill comes from the single Admin root layout wrapper, so every Admin route inherits it; the test samples home, list and question info. |
| Generate forms' sticky row | ℹ️ Info | Uses `FormActions` (sticky by default) but has no E2E measurement; in the human re-check list. |

## Gaps Summary

No gaps. All ten UAT gaps are closed in the code at HEAD and proven by the green, non-void phase-end run `248-gaps-full-4` (1169/1169, per-project equal to the pre-committed expectation). Status stays `human_needed` for the operator's re-check of UAT tests 3 and 4, the recorded design deviations (a)-(i) in `evidence/248-gaps-full-run.md` § Human re-check, and the standing UAT items 1, 2 (deferred) and 6 (blocked on v2.20).

---

# Initial verification (2026-12-16), kept for the record


# Phase 248: Question Management End to End — Sign-off and Docs Verification Report

**Phase Goal:** The milestone is proven end to end, documented, and closed on a green full suite with the v2.20 boundary intact.
**Verified:** 2026-12-16T23:35:00Z
**Status:** human_needed
**Re-verification:** No — initial verification

## Goal Achievement

### Observable Truths (ROADMAP success criteria)

| # | Truth | Status | Evidence |
|---|-------|--------|----------|
| 1 | An E2E project drives category and question management, the editor and a CSV and JSON round trip, mutating only rows it owns; voter and contestant E2E specs prove a draft question, and a question in a draft category, never appears to a voter or a candidate. | ✓ VERIFIED | `tests/tests/specs/admin/admin-questions.spec.ts` holds list, filters, publish, delete, category, reorder, editor and `import and export` tests (incl. `a project exported as JSON imports back with no changes` and `… as CSV with each Columns setting …`); 93/93 in `248-full`. Reorder renumbers base `sort_order` and restores and asserts it in hooks (stated openly in `248-07-full-run.md`; display key only, no base content mutated). `tests/tests/specs/perm/perm-question-drafts.spec.ts` (read in full): anonymous voter walk equals exactly `[pub-1, pub-2]`; results drawer opinions hold exactly the two published questions and the info tab only the published info question although the candidate answered all six; candidate questions overview and profile show published and not draft; admin publish/unpublish of the draft question and the draft category reaches a fresh anonymous voter and is restored in `finally` with an asserted read. Every absence is paired with a present published sibling. Project 7/7 plus setup 1/1 and teardown 1/1 in `248-full`. |
| 2 | Every user-facing string the milestone added exists in all seven locales in the namespaced Admin message files; no Admin page shows an English literal in fi or sv. | ✓ VERIFIED (native wording quality is human item 1–2) | `apps/frontend/messages/{da,en,et,fi,fr,lb,sv}/` each hold the same 13 `adminApp.*.json` files; my own key comparison over all `adminApp.*` and `error*` files: 0 missing keys in any locale, 0 empty values; in `adminApp.questions` (274 keys), `adminApp.import` (185) and `adminApp.kit` (10) the only values equal to English are pure placeholder templates such as `{field} ({language})`. `translations.test.ts` re-run here: 645/645. `node scripts/assert-admin-literals.mjs` re-run here: 203 files, 0 findings, self-test 14/14; it is in `lint:check`. The eight question/contestant `error()` calls now read `t('error.404')` / `t('error.500')` (grep); the tool banners no longer show raw `err.message` (only `log.error` keeps it). Rendered proof: three `locale:` tests (fi and sv in `admin-a11y-scan` over the protected pages; fi in `admin-questions` over editor, new question, category pages, import preview, export dialog, 404) using `tests/tests/utils/englishLeakScan.ts`, all green in `248-full`. |
| 3 | The docs site and the project skills (`database`, `components`, and wherever the draft rule and the interchange format belong) describe question management, the interchange format and the draft rule. | ✓ VERIFIED | Docs: `developers-guide/admin-app/+page.md` § Questions (list, categories, publishing, the draft rule incl. RLS, `get_questions` and `OV011`, order, deleting, editor, answered questions, conflicts); new `developers-guide/backend/question-interchange-format/+page.md` (JSON envelope, keys, table form, CSV/XLSX, formula neutralising, patch import, `#CLEAR`, unserved locales, limits, dev-seed loading) linked in `navigation.config.ts`; `data-import-and-deletion` gains the `draft` key and `admin_import_questions`. Skills: `database/SKILL.md` (OV011 draft refusal, `00039`, `admin_import_questions`), `rls-policy-map.md`, `schema-reference.md`; `components/admin-kit.md` § Question management components; `data/SKILL.md` item 13 (the model never sees a draft). `packages/app-shared/README.md` covers `#CLEAR`, formula neutralising, XLSX, unserved locales. Docs `check` and `validate:links` exit 0 per `248-07-gates.md`. |
| 4 | After the last rebase, the migration numbers and the v2.20 boundary are re-checked against `feat/voter-production-readiness`, and one complete full E2E run (not void) is green with 0 failed and 0 did-not-run, judged against the last full run with the milestone's summed test-count deltas. | ✓ VERIFIED | `tests/e2e-runs/248-full/summary.json` read directly: total 1152, passed 1152, failed 0, flaky 0, skipped 0, didNotRun 0, `void: null`, 143 projects; `exit`/`wrapper-exit` 0, `restore: ok`, no `VOID-host-suspend.txt`, `head` = `aa305de4a`. Compared with `247-full` (1140) myself: exactly five projects moved — `admin-a11y-scan` 18→20, `admin-questions` 92→93, and the three new perm-question-drafts projects 1/1/7 — summing to +12; every project equals `248-07-expected.json` (committed before the run). All commits after `aa305de4a` touch `.planning/` only. Numbers/boundary: `248-numbers.md` checks v2.20, akita and multi-tenant-foundations; no rebase since (operator ruling: no restack, not a gap). My fresh fetch: v2.20 moved to `923873bf1` (5 commits, video-player 222-10; no migration, pgTAP or boundary-file change; highest still `00028` / `78`), akita unchanged `77965c408`, multi-tenant-foundations moved to `6147fce8b` (no new migration or pgTAP files; still `00042`/`95`; known `00038`/`00039`/`84` collision unchanged). |

**Score:** 4/4 truths verified

### Required Artifacts

| Artifact | Expected | Status | Details |
|----------|----------|--------|---------|
| `tests/tests/specs/perm/perm-question-drafts.spec.ts` + setup/teardown | draft-never-reaches proof | ✓ VERIFIED | Substantive (hard assertions, paired siblings), first `PERM_CHAIN` entry in `tests/playwright.config.ts`, ran green |
| `scripts/assert-admin-literals.mjs` | AST literal guard | ✓ VERIFIED | Wired in root `lint:check`; 0 findings, self-test passes |
| `tests/tests/utils/englishLeakScan.ts` | rendered fi/sv scan | ✓ VERIFIED | Used by three `locale:` tests, green |
| `apps/frontend/messages/*/adminApp.*.json` | seven-locale strings | ✓ VERIFIED | Parity 0 missing, 0 empty |
| docs pages, skills, app-shared README | CLOSE-03 docs | ✓ VERIFIED | Content read, substantive |
| `evidence/248-numbers.md`, `248-07-full-run.md`, `248-07-gates.md` | close records | ✓ VERIFIED | Claims cross-checked against the run directory and git |

### Key Link Verification

| From | To | Via | Status | Details |
|------|----|-----|--------|---------|
| `perm-question-drafts` setup | DB draft state | service-role flip after answers (OV011) | WIRED | `readStoredDrafts` asserted in spec |
| Admin publish toggle | voter `get_questions` | Admin App action → fresh anonymous context walk | WIRED | publish shows `[pub-1, pub-2, draft]`, unpublish back to two |
| `assert:admin-literals` | `lint:check` | root `package.json` script chain | WIRED | |
| `locale:` tests | `englishLeakScan` | import, catalogue compare | WIRED | |
| Admin loads | catalogue | `t('error.404')`/`t('error.500')` | WIRED | grep of the four question routes and contestant page |

### Data-Flow Trace (Level 4)

Not applicable beyond the E2E: the phase adds no rendering component; the dynamic behaviour (draft visibility) is traced end to end by the perm spec against the real database.

### Behavioral Spot-Checks

| Behavior | Command | Result | Status |
|----------|---------|--------|--------|
| Seven-locale key/placeholder parity | `npx vitest run src/lib/i18n/tests/translations.test.ts` | 645 passed | ✓ PASS |
| Admin literal guard | `node scripts/assert-admin-literals.mjs` | 203 files, 0 findings; self-test 14/14 | ✓ PASS |
| Full-run counts and deltas | node over `248-full` and `247-full` `summary.json` + `248-07-expected.json` | 1152/1152, +12 in exactly the five recorded projects | ✓ PASS |
| Remote tips for numbers/boundary | `git fetch` + `git ls-tree` / `git diff --stat` | no new collision, no boundary-file change | ✓ PASS |

### Probe Execution

Not applicable: no probe scripts declared by this phase.

### Requirements Coverage

| Requirement | Source Plan | Description | Status | Evidence |
|-------------|------------|-------------|--------|----------|
| CLOSE-01 | 248-01 (+ existing `admin-questions`) | E2E management/editor/round trip on owned rows; drafts never appear | ✓ SATISFIED | Truth 1 |
| CLOSE-02 | 248-02, 248-03, 248-04 | strings in all seven locales, namespaced | ✓ SATISFIED (native review human) | Truth 2 |
| CLOSE-03 | 248-05, 248-06 | docs and skills | ✓ SATISFIED | Truth 3 |
| CLOSE-04 | 248-07 | full run green; numbers and boundary re-checked | ✓ SATISFIED | Truth 4 |

No orphaned requirements: REQUIREMENTS.md maps only CLOSE-01..04 to Phase 248.

### Decisions D-01..D-14

All observed as recorded: D-01 no restack (operator ruling); D-02/D-03 Truth 1; D-04 triad is the first `PERM_CHAIN` entry; D-05/D-06 Truth 2; D-07 front-page Jobs button reads `t('adminApp.jobs.title')` and is the second exception row in STATE.md § v2.20 ownership; D-08 human items 1–2; D-09 no `refused_invalid`, `refused_category` or `ImportRefusal` left in `apps/` or `packages/` sources; D-10 Truth 3; D-11 Branding event and multi-tenant collision recorded, nothing renumbered; D-12 gates then full run; D-13/D-14 process (commit trailers present).

### Anti-Patterns Found

| File | Line | Pattern | Severity | Impact |
|------|------|---------|----------|--------|
| — | — | No `TBD`/`FIXME`/`XXX` debt marker in any non-planning file the phase changed | — | — |
| `packages/dev-seed/tests/cli/localityGuard.test.ts` | — | teardown-CLI cases lack the 60 s bound their seed siblings have; timed out once under self-inflicted parallel load | ℹ️ Info | Not this phase's file; logged in `deferred-items.md`; green alone and in the gates' final run |

### Human Verification Required

### 1. Native review of the fi and sv review sheets
**Test:** Review `review/fi/fi.csv` and `review/sv/sv.csv` (section 3, 673 Admin drafts) and apply with `translation-review:apply`.
**Expected:** Natural wording equal in meaning to `en`, plural forms right; apply exits 0.
**Why human:** Translation quality.

### 2. Native review of the da, et, fr and lb drafts
**Test:** Read `adminApp.questions.json`, `adminApp.import.json`, `adminApp.kit.json` and the two 248 keys against `en`.
**Expected:** Natural, correct, no English left.
**Why human:** No tool for these locales.

### 3. Editor walk-through on an answered question (from 246)
**Test:** Relabel, change type and scope, save; conflict in a second tab; leave with unsaved changes.
**Expected:** Dialogs and banners read clearly; both leave prompts appear.
**Why human:** Copy and flow clarity.

### 4. Long import preview layout (from 247)
**Test:** Import a few-hundred-row file with errors, notices and an acknowledgement, light/dark, desktop/mobile.
**Expected:** Grouped sections, inner scroll, legible disabled reason.
**Why human:** Visual.

### 5. Import above 512 KB on a production build (from 247)
**Test:** Production container via `docker-compose.dev.yml`; import a >512 KB file; then `docker builder prune -af`.
**Expected:** No 413; check and commit complete.
**Why human:** Production container not exercised by E2E.

### 6. Control look and theme colours under v2.20 branding (from 241; after v2.20 merges)
**Test:** Admin pages and kit components under a branded project, both schemes.
**Expected:** One look; theme colours applied.
**Why human:** Visual; depends on the v2.20 merge.

### Gaps Summary

No gaps. Every success criterion is met in the codebase and in the run directory, not only in the SUMMARYs: the perm spec's assertions are strict and paired, the string layers are wired into `lint:check` and the suite, the docs and skills are substantive, and `248-full` is a complete, non-void 1152/1152 run whose per-project deltas against `247-full` I recomputed. Status is `human_needed` solely because of the six pending items in `248-HUMAN-UAT.md` (two native-language reviews from this phase, four carried from 241/246/247).

Operator items, informational and not gaps: the akita restack was not done (operator ruling); multi-tenant-foundations still collides on `00038`, `00039` and pgTAP `84` (recommendation: v2.21 merges first); v2.20's Branding `NavItem` in `AdminNav.svelte` must be kept at merge. Since `248-numbers.md`, v2.20 moved to `923873bf1` and multi-tenant-foundations to `6147fce8b`, neither adding a migration, a pgTAP file or a boundary-file change.

---

_Verified: 2026-12-16T23:35:00Z_
_Verifier: Claude (gsd-verifier)_
