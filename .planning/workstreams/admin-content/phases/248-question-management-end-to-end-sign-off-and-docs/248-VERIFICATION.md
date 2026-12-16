---
phase: 248-question-management-end-to-end-sign-off-and-docs
verified: 2026-12-16T23:35:00Z
status: human_needed
score: 4/4 success criteria verified (4/4 requirements CLOSE-01..04 satisfied)
overrides_applied: 0
human_verification:
  - test: "Native review of the fi and sv review sheets (review/fi/fi.csv, review/sv/sv.csv, section 3: 673 Admin drafts) and apply them with translation-review:apply"
    expected: "Every string reads naturally and says the same as its en column, plural forms included; the apply step exits 0"
    why_human: "Translation quality cannot be judged by key parity or the English-leak scan"
  - test: "Native review of the da, et, fr and lb Admin drafts (adminApp.questions/import/kit.json and the two 248 keys)"
    expected: "Natural wording, same meaning as en, no English left in a value"
    why_human: "No review tool exists for these locales; language quality is a human judgement"
  - test: "Editor walk-through on an answered question (carried from 246): relabel, type and scope change, conflict in a second tab, leaving with unsaved changes"
    expected: "Confirmation dialog, conflict banner and both leave prompts read clearly"
    why_human: "Clarity of copy and flow"
  - test: "Long import preview layout (carried from 247), light/dark, desktop/mobile"
    expected: "Grouped sections, scroll inside the dialog, Commit's disabled reason legible"
    why_human: "Visual layout"
  - test: "Import above 512 KB on a production build (carried from 247), docker-compose.dev.yml, then docker builder prune -af"
    expected: "No 413; check and commit complete"
    why_human: "Needs a production container; the E2E suite runs against the dev server"
  - test: "One control look and theme colours under v2.20 branding (carried from 241; after v2.20 merges)"
    expected: "Kit components take the theme's colours; one look across Admin pages"
    why_human: "Visual, and depends on a later merge"
---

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
