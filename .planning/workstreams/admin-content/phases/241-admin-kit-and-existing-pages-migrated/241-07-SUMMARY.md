---
phase: 241-admin-kit-and-existing-pages-migrated
plan: 07
subsystem: frontend/admin-kit
tags: [admin, kit, llm-features, jobs, i18n, a11y, svelte5]
requires:
  - FormField, CheckboxGroup (241-01)
  - StatusBanner (241-02)
  - ConfirmDialog (241-03)
  - e2e-hold.sh, project-pins.mjs, testid-diff.sh (241-01)
provides:
  - P13 question-info and P14 argument-condensation on the kit, content anchors admin-question-info-form / admin-argument-condensation-form (KIT-03, KIT-06 anchors)
  - P15 jobs page, JobDetails and FeatureJobs on the kit, content anchor admin-jobs-stats; no alert() left in the Admin App
  - JobDetails / FeatureJobs fully localized (retro review I18N-1, its FeatureJobs/JobDetails half)
affects: [241-09, the akita-ship-wip review fix run (CMP-1, rest of I18N-1, I18N-2)]
tech-stack:
  added: []
  patterns: [a derived "blocker" that drives the disabled state, the standing note and the submit's disabledReasonId from one place, Intl formatting in ctx.locale read at the format site]
key-files:
  created:
    - apps/frontend/src/lib/admin/components/jobs/JobDetails.svelte.test.ts
    - .planning/workstreams/admin-content/phases/241-admin-kit-and-existing-pages-migrated/evidence/241-07-e2e.md
  modified:
    - apps/frontend/src/routes/admin/(protected)/question-info/+page.svelte
    - apps/frontend/src/routes/admin/(protected)/argument-condensation/+page.svelte
    - apps/frontend/src/routes/admin/(protected)/jobs/+page.svelte
    - apps/frontend/src/routes/admin/(protected)/jobs/jobsPage.svelte.test.ts
    - apps/frontend/src/lib/admin/components/jobs/JobDetails.svelte
    - apps/frontend/src/lib/admin/components/jobs/FeatureJobs.svelte
    - apps/frontend/src/lib/admin/components/jobs/FeatureJobs.type.ts
    - apps/frontend/src/lib/admin/components/jobs/FeatureJobs.svelte.test.ts
    - apps/frontend/messages/{da,en,et,fi,fr,lb,sv}/adminApp.jobs.json
    - apps/frontend/src/lib/types/generated/translationKey.ts
    - apps/frontend/src/lib/i18n/tests/translations.test.ts
    - .planning/workstreams/admin-content/phases/241-admin-kit-and-existing-pages-migrated/evidence/241-applied-versions.txt
decisions:
  - "The question-info warning notes are standing conditions computed from the form state, not outcomes of a pressed submit. The submit was already disabled under all three conditions, so the old notes could never appear. One derived `blocker` now drives the disabled state, the visible note and `disabledReasonId`"
  - "Both radio groups have a visually hidden legend (RadioGroup `legendProps={{ class: 'sr-only' }}`) so the layout stays as it was. question-info had no legend key, so it reuses `adminApp.argumentCondensation.generate.questionType` (\"Question Selection\") because this plan may not add messages to that namespace"
  - "The two jobs ConfirmDialogs keep the old confirm label `common.continue`, which was ButtonWithConfirmation's default. Retexting them is U-18"
  - "The JobDetails abort ConfirmDialog sits outside the `running` branch, so a job that stops running while the dialog is open does not unmount it"
metrics:
  duration: ~110 min (of which ~46 min E2E)
  completed: 2026-12-13
  tasks: 4
  files: 24
---

# Phase 241 Plan 07: LLM feature pages and jobs page on the admin kit Summary

question-info, argument-condensation and the jobs page now use only kit and shared controls. The two `alert()` calls are now localized alert banners. Emergency cleanup and abort job confirm in `danger` ConfirmDialogs. JobDetails and FeatureJobs show no English literal and no hand-formatted value. The three pages carry the content test ids that 241-09's axe project anchors on. `admin-contestants` passed 47/47 and `admin-access` passed 17/17; the admin-access run included the whole perm chain, 873/873 tests. All deltas are 0.

## Tasks

| # | Task | Commit |
|---|------|--------|
| 1 | P13 question-info and P14 argument-condensation on the kit | 67f3d8097 |
| 2 | P15 jobs page, JobDetails and FeatureJobs on the kit, alert() replaced | 9d516a9ad |
| 3 | Localize JobDetails and FeatureJobs (TDD: RED 47355fa5b, GREEN 854e84d00) | 47355fa5b, 854e84d00 |
| 4 | Targeted E2E runs of admin-contestants and admin-access | a053b1824 |

## What changed

- **P13 question-info**:
  - The election is a `FormField kind="select"` (`id`/`name` `electionId`).
  - "All / selected questions" is the shared `RadioGroup` with the same generated `name` and values.
  - The questions are a `CheckboxGroup scrollable` with `name="questionIds"`; the operations are a `CheckboxGroup`, and the hidden `operations` input is kept.
  - Section topics and question context are `FormField kind="text"` with hints, and custom instructions is a `FormField kind="textarea"` with a hint. All three keep their hidden inputs, which do the posting.
  - The question-load error is a `StatusBanner mode="alert" tone="error"`, and the three validation notes are `StatusBanner mode="static" tone="warning"`.
  - The submit is `variant="main"` with a `disabledReasonId`.
  - `font-semibold`/`font-medium` became `font-bold` (the heading) or were dropped.
  - The `<form>` carries `data-testid="admin-question-info-form"`.
- **P14 argument-condensation**:
  - The election is a `FormField kind="select"` (`id="election-select"`, `name="electionId"`, `required`, and the `onchange` that clears the selection).
  - The question type is a `RadioGroup` with a visually hidden legend; the radios are disabled until an election is chosen.
  - The questions are a `CheckboxGroup` with a select-all row whose label still toggles between "Select all" and "Unselect all", and `name="questionIds"`. Its legend (`generate.selectedQuestions`) is visually hidden.
  - The load error is a `StatusBanner mode="alert" tone="error"`, and "no questions" is a `small-info` line.
  - The `<form>` carries `data-testid="admin-argument-condensation-form"`.
- **P15 jobs**:
  - A failed emergency cleanup sets `abortError`. It is shown as `StatusBanner mode="alert" tone="error"` in the page's default slot under the title, and only while it is set, so it is announced when it appears. It is cleared when the next attempt starts, and `console.error` is kept.
  - Emergency cleanup is a default-variant `Button color="warning"` (`admin-jobs-emergency-cleanup`) that opens a `ConfirmDialog tone="danger"` (`confirmAbortAll`, confirm `-confirm`).
  - The stats container carries `admin-jobs-stats`.
  - The history-style comment on the job projections was rewritten in present tense, and the stale TODO was removed.
  - JobDetails uses the same pattern: its banner sits inside the card, and abort job is a warning trigger with a `danger` ConfirmDialog (`confirmAbortJob`).
  - FeatureJobs lost both `btn-sm`.
- **Task 3 localization**:
  - New keys in all seven locales: `adminApp.jobs.status.{running,aborting,completed,failed,aborted}`, `jobId` ("ID: {id}", fr "ID : {id}"), `durationValue` ("{minutes} min {seconds} s"; da "min. … sek.", lb "Min. … Sek.") and `goToFeature`. `adminApp.jobs.id` is retired from the catalog and from `translationKey.ts`. `title` stays "Jobs Monitoring".
  - JobDetails is `const ctx = getAdminContext(); const { abortJob, t } = ctx;`. It formats the start with `Intl.DateTimeFormat(ctx.locale, { dateStyle: 'medium', timeStyle: 'short' })` inside `<time datetime>`, and the aborting percentage with `Intl.NumberFormat(ctx.locale, { style: 'percent' })`. The status badge goes through a `Record<JobStatus, TranslationKey>`.
  - The `handleAbortJob` reason template and ProgressBar were left alone (operator decision).
  - The SAME_AS_BASE_LOCALE allowlist: the `adminApp.jobs.id` entries became `jobId` entries for da/et/fi/lb/sv. The fr entry was dropped because fr differs. `durationValue` entries were added for et/fi/fr/sv ("unit abbreviations written the same").

### Field names posted (Form contract)

| Page | Before (`git show 7bf71a14a:…`) | After |
|---|---|---|
| question-info | electionId, questionIds, operations, sectionTopics, customInstructions, questionContext, language (LanguageSelector), radio `{radioGroupName}` | identical. `questionIds` and the radio name are now set through the `CheckboxGroup`/`RadioGroup` `name` prop, and the text/textarea FormFields carry no name (they never had one; the hidden inputs post them) |
| argument-condensation | electionId, questionIds, radio `{radioGroupName}` | identical. `questionIds` and the radio name are set through component props |

`grep -o 'name="[a-zA-Z]*"'` gives the same set before and after on both pages. `use:enhance` and every hidden input are kept.

### Which question-info notes disable the submit (for 241-09)

All of them. Each condition was already in the submit's `disabled` expression, and in order the first one that holds is the `disabledReasonId`:

1. A question-info job is running: `question-info-job-running` (the existing `adminApp.jobs.alreadyRunning` `small-info` line)
2. No election: `question-info-no-election` (`validation.noElection`)
3. "Selected questions" with none checked: `question-info-no-selections` (`validation.noQuestions`)
4. No operation checked: `question-info-no-operations` (`validation.noOperations`)

When the page loads with no election chosen, the `noElection` warning banner is visible, and the submit is focusable, `aria-disabled` and described by that banner.

### What the two LLM pages render on the E2E stack (for 241-09)

A green run keeps no trace (local tracing keeps failures only), so the following comes from the spec's assertions, not from a trace:
- `admin-access` loads `/admin/argument-condensation` as the authenticated admin and does not end up on the login URL. Its rendered `page.content()` contains the session cookie's name and leaks no HttpOnly cookie. The direct action POST (`electionId`, `questionIds`) wrote exactly one `admin_jobs` row. So the page loads under its `(protected)` layout and the action reads the same field names.
- No green spec asserts the form markup itself. With no job running, the page renders the form (the `{#if status !== 'loading' && !argumentCondensationJob}` branch), so `admin-argument-condensation-form` should be present.
- question-info is reached in `admin-access` only after the automatic logout, which lands on the login page. No spec renders that page signed in.
- 241-09's scan entries should therefore assert the anchors themselves, and fall back to the layout's error state as the UI-SPEC allows.

## Checks

- `node scripts/assert-admin-kit-markup.mjs --report`: no finding for the five files.
- `grep -rn 'alert(' apps/frontend/src/routes/admin apps/frontend/src/lib/admin … | grep -v test`: nothing.
- `grep -n '"Go to Feature"\|{job.status}\|toLocaleString()' …/jobs/*.svelte`: nothing.
- `testid-diff.sh 7bf71a14a`: no REMOVED line. ADDED: the three content anchors plus `admin-jobs-abort-all-failed`, `admin-jobs-emergency-cleanup` and `admin-jobs-emergency-cleanup-confirm`.
- `yarn workspace @openvaa/frontend check`: 0 errors, 0 warnings. `yarn lint:check`: exit 0 (the only warnings are in dev-seed and in two unrelated test files, and were there before).
- **Whole frontend unit suite** (the orchestrator's request; at `a053b1824`, after `yarn install --immutable && yarn build`): `Test Files 440 passed | 1 skipped (441)`, `Tests 12350 passed | 33 skipped (12383)`. Fully green. This plan adds 11 cases: JobDetails 9, FeatureJobs 1, jobs page 1. The rest of the difference from 12325 comes from 244-04's commits pulled in meanwhile.

## TDD Gate Compliance (Task 3)

RED `47355fa5b` comes before GREEN `854e84d00`. The RED run had 10 failing cases, each failing on its assertion and not on setup:
- FeatureJobs link: "Go to Feature" ≠ `adminApp.jobs.goToFeature`.
- The five status badges: the raw `running`/`aborting`/`completed`/`failed`/`aborted` ≠ `adminApp.jobs.status.*`.
- The id line: `adminApp.jobs.id: abcdef12...`.
- The duration: `5m 7s`.
- The start time: no `<time>` element (it was `8/31/2026, 9:15:00 AM`).
- The aborting percentage: `42%` ≠ fi `42 %`.

All of them pass after GREEN, and axe passes on every rendering case.

## E2E (targeted, after the last code commit 854e84d00; baseline `243-full`)

| Project | Run directory | Wrapper exit | Project tests | Baseline | Delta | Title pins |
|---|---|---|---|---|---|---|
| admin-contestants | `tests/e2e-runs/241-07-admin-contestants` | 0 | 47 passed (49 with setup/teardown) | 47 | +0 | no ADDED, no REMOVED |
| admin-access | `tests/e2e-runs/241-07-admin-access` | 0 | 17 passed (873 in the run, 118 projects) | 17 | +0 | no ADDED, no REMOVED |

Every project the admin-access run pulled in passed with its `243-full` count (delta +0 for all 118). `e2e-spec-verdict.mjs` gave `VERDICT OK` for both runs. Both applied-versions lines (00001–00029) are `verdict=OK`. There was no void run. The summed project delta of this plan is 0. Details are in `evidence/241-07-e2e.md`.

## Deviations from Plan

1. **[Rule 1 - Bug] The question-info validation notes were unreachable.** They were shown only after a submit set `status` to `no-*`, but the submit was disabled under exactly those conditions, so they never appeared. They are now standing notes computed from a derived `blocker`, as the UI-SPEC's K7 `static` mode describes. `handleSubmit` cancels when a blocker holds, and the `no-*` status values are gone (commit 67f3d8097).
2. **Radio legend key on question-info.** The page had no legend for its radios. Because no message file may change in this namespace, it reuses `adminApp.argumentCondensation.generate.questionType`, visually hidden. A dedicated `adminApp.questionInfo` key is a candidate for 241-09 or the review fix run.
3. **[Rule 3 - Blocking] Test mocks for ConfirmDialog.** ConfirmDialog/AdminDialog read the app context. `FeatureJobs.svelte.test.ts` (which renders JobDetails) and `jobsPage.svelte.test.ts` now mock `#lib/contexts/app/index.ts`, and the jobs-page test polyfills dialogs. No existing assertion changed.
4. **Extra test ids on the jobs page** (`admin-jobs-emergency-cleanup`, `-confirm`, `admin-jobs-abort-all-failed`), so the new unit case can press the trigger and confirm. They are additive.
5. **Task 3 status keys via a map.** The status badge uses `STATUS_KEYS[job.status]` rather than a template-literal key. This keeps the key statically typed and keeps the plan's acceptance grep for `{job.status}` empty.

## Threat model

- T-241-19: emergency cleanup and abort job are `danger` ConfirmDialogs with initial focus on Cancel. Server calls are unchanged.
- T-241-20: `admin-access` (cookie-leak check on argument-condensation) passed.
- T-241-21: banners and hints use text interpolation only, with no `{@html}`.
- T-241-22: the field-name comparison above matches, and `admin-access`' direct POST passed.

## Known Stubs

None. The `'Unknown error'` fallback for a thrown non-Error in both pages' question loading is unchanged and out of this plan's scope.

## Self-Check: PASSED

- Files: the five migrated components/pages, `JobDetails.svelte.test.ts`, the seven `adminApp.jobs.json`, `translationKey.ts`, `translations.test.ts` and `evidence/241-07-e2e.md` exist.
- Commits: 67f3d8097, 9d516a9ad, 47355fa5b, 854e84d00 and a053b1824 are in `git log` and on `origin/feat/admin-content-editing`.
