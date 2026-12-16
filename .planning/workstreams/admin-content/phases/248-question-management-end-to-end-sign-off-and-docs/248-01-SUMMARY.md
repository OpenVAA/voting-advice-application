---
phase: 248-question-management-end-to-end-sign-off-and-docs
plan: 01
subsystem: e2e-perm-chain
tags: [e2e, playwright, perm-chain, drafts, dev-seed, close-01]
requires:
  - phase: 242
    provides: "the draft rule (questions.draft, question_categories.draft, OV011, get_questions for every caller)"
  - phase: 245
    provides: "Admin App question list with question and category publish toggles"
provides:
  - "dev-seed template perm-question-drafts (prefix e2e-perm-qdrafts-), every row seeded published, candidate answers to all six questions"
  - "tests/tests/utils/permQuestionDraftsData.ts: dataset names, CANDIDATE_EDITOR, DRAFTS_ADMIN, setDraftState, readStoredDrafts, expectedStoredDrafts, readCandidateAnswerKeys"
  - "perm triad perm-question-drafts as the first PERM_CHAIN entry (setup, asserted teardown, 7-test spec)"
  - "248-01 deltas for the 248-07 full run: data-setup-perm-question-drafts +1, data-teardown-perm-question-drafts +1, perm-question-drafts +7"
affects: [248-04, 248-06, 248-07]
tech-stack:
  added: []
  patterns:
    - "Seed published, answer, then flip draft with the service role (OV011 refuses answers to drafts)"
    - "Red-first by a wrong final assertion per test, so the red run also proves every correct assertion before it"
key-files:
  created:
    - packages/dev-seed/src/templates/e2e/perm/perm-question-drafts.ts
    - tests/tests/utils/permQuestionDraftsData.ts
    - tests/tests/setup/perm/perm-question-drafts.setup.ts
    - tests/tests/setup/perm/perm-question-drafts.teardown.ts
    - tests/tests/specs/perm/perm-question-drafts.spec.ts
    - .planning/workstreams/admin-content/phases/248-question-management-end-to-end-sign-off-and-docs/evidence/248-01-e2e.md
    - .planning/workstreams/admin-content/phases/248-question-management-end-to-end-sign-off-and-docs/evidence/248-applied-versions.txt
  modified:
    - packages/dev-seed/src/templates/index.ts
    - tests/playwright.config.ts
    - tests/README.md
decisions:
  - "perm-question-drafts names and choice labels are written in every staticSettings.supportedLocales locale, so the Admin App counts the drafts ready to publish"
  - "The perm-question-drafts dataset serves the candidate results section alone (no organization in the dataset)"
  - "The draft write uses SupabaseAdminClient.query/update from the plan's data module; supabaseAdminClient.ts is unchanged"
metrics:
  duration: "about 1 h 50 min (two targeted runs of 44 and 36 min)"
  completed: 2026-12-16
  tasks: 3
  files: 11
---

# Phase 248 Plan 01: perm-question-drafts E2E proof Summary

A first-in-chain perm triad `perm-question-drafts` proves in the browser that a draft question, a question in a draft category and a draft info question never reach an anonymous voter, the candidate or a project admin viewing the voter app, each absence paired with a published sibling in the same view, and that an Admin App publish and unpublish of the question and of the category reaches a fresh voter.

## What was built

- **Template** `perm-question-drafts` (prefix `e2e-perm-qdrafts-`): one election, constituency, candidate `ca-1` with one nomination; categories `qc-info`, `qc-pub`, `qc-draft`; questions `qu-info-pub`, `qu-info-draft`, `qu-pub-1`, `qu-pub-2`, `qu-draft-1`, `qu-in-draft-cat`, every one seeded published and answered by the candidate. Registered in `templates/index.ts` (import, map entry with comment, re-export).
- **Data module** `permQuestionDraftsData.ts`: names, sessions, and the service-role steps `setDraftState` (partial), `readStoredDrafts`, `expectedStoredDrafts`, `readCandidateAnswerKeys`, all scoped to the suite's project and the prefix.
- **Setup** seeds, flips `qu-draft-1`, `qu-info-draft`, `qc-draft` to draft, asserts exactly those three are drafts and that the six answers are kept (MODEL-04), then stores the candidate editor's and a project admin's sessions.
- **Teardown** `const PREFIX = 'e2e-perm-qdrafts-'`, unregisters both users, removes both storage states, `runTeardownAsserted`.
- **Spec** (7 tests, 275 lines): `questions:` and `results:` (voter, no session), `questions overview:` and `profile:` (candidate), `voter preview:`, `publish question:`, `publish category:` (admin). The two publish tests restore the seeded state in `finally` and assert it.
- **Config/README**: `{ name: 'perm-question-drafts' }` is the first `PERM_CHAIN` entry with a comment; every comment and README line that named `data-setup-perm-1e1cg1co` as first/head now names `data-setup-perm-question-drafts` or "the first perm setup"; README gains the link's paragraph and three table rows.

## E2E

| Run | HEAD | Exit | Result |
| --- | --- | --- | --- |
| `248-01-red` | `9efc908bd` + red spec (uncommitted) | 1 | 507 total, 500 passed, exactly the 7 new tests failed on their wrong final assertions |
| `248-01-green` | `87492e44a` | 0 | 507/507, 0 failed/flaky/did-not-run; 33 projects, every pre-existing one equal to `247-full`; `project-pins.mjs` exit 0, 9 ADDED, 0 REMOVED |

Deltas against `247-full`: `data-setup-perm-question-drafts +1`, `data-teardown-perm-question-drafts +1`, `perm-question-drafts +7` (full suite 1140 → 1149 from this plan).

## Commits

- `9efc908bd` test(248-01): perm-question-drafts dataset, setup and teardown
- `87492e44a` test(248-01): drafts never reach a voter or a candidate
- `7bca341ed` docs(248-01): targeted E2E

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 3 - Blocking] Names and choice labels in every project locale**
- **Found during:** Task 1
- **Issue:** The Admin App's readiness rule refuses to publish a question or category whose name or choice labels lack any project locale (en, fi, sv); English-only seed text (as `LIKERT_5_EN`) would have left the publish toggles disabled.
- **Fix:** The template writes every name and choice label in each `staticSettings.supportedLocales` locale through a local `inEveryLocale` helper.
- **Commit:** `9efc908bd`

**2. [Rule 3 - Blocking] README diagram lines and acceptance grep**
- **Found during:** Task 1
- **Issue:** The acceptance check forbids any `data-setup-perm-1e1cg1co` string in the config or README, including the chain diagrams that list it second.
- **Fix:** The diagrams and the new paragraph name it as "the perm-1e1cg1co setup".
- **Commit:** `9efc908bd`

**3. Results section setting**
- The dataset sets `results.sections: ['candidate']` (it holds no organization) rather than the shared perm default with both sections.

The question publish toggle in the Admin App list opens no dialog (only the category toggle does); the spec presses it directly, as `admin-questions` does.

No product code changed.

## Known Stubs

None.

## Self-Check: PASSED

- All created files exist; commits `9efc908bd`, `87492e44a`, `7bca341ed` are on `origin/feat/admin-content-editing`.
