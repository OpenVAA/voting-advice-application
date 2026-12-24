---
phase: 228-analytics-and-research-hooks
plan: 13
subsystem: E2E (phase close)
tags: [e2e, targeted-runs, phase-close, ANLT-01, ANLT-02, ANLT-03]
requires: ["228-12"]
provides:
  - "targeted runs of the eight existing projects the phase serves, each green at its 227-close baseline (perm-show-feedback-survey chain included)"
  - "verification inputs for Phase 228: requirement to evidence, planning decisions, human items, Phase 229 notes"
  - "ROADMAP criteria 1 and 3 and REQUIREMENTS ANLT-01 / ANLT-03 reworded per D-02 / D-09; ANLT-01..03 complete"
affects: [229]
key-files:
  created:
    - .planning/workstreams/voter-production/phases/228-analytics-and-research-hooks/228-13-SUMMARY.md
  modified:
    - .planning/workstreams/voter-production/STATE.md
    - .planning/workstreams/voter-production/ROADMAP.md
    - .planning/workstreams/voter-production/REQUIREMENTS.md
decisions:
  - "The chain run is judged against 227-close-perm-contestant-nominations alone: it holds every project of the perm-show-feedback-survey chain (a prefix of it), and no spec of those projects changed in the phase, so no override was needed"
metrics:
  completed: 2026-12-21
  tasks: 2
---

# Phase 228 Plan 13: Phase close — targeted runs, verification inputs, hand edits Summary

Every existing project that drives a surface Phase 228 changed ran green, one run each, at its 227-close baseline count: the two analytics projects, `a11y-smoke`, the two results-navigation projects, `voter-journey-mobile`, `voter-nominations`, and the `perm-show-feedback-survey` chain (515 tests in 85 projects). No run was void and no run found a defect, so there is no `fix(228-13)` commit and no rerun of the throwaways. The ROADMAP and REQUIREMENTS wording now follows D-02 and D-09, ANLT-01..03 are complete, and the phase is recorded as executed with verification pending.

## Tasks

| Task | Name | Commit |
| ---- | ---- | ------ |
| 1 | Targeted runs of the existing projects the phase serves | (run artefacts only) |
| 2 | Verification inputs, hand edits, commit, push | `docs(228-13): phase close` |

## Task 1: the run table

Every run is `tests/scripts/e2e-run.sh --run-dir tests/e2e-runs/<dir> --no-db-reset --no-watch --project <p>` under `flock -o "$HOME/.openvaa-e2e-v2.lock"`, on `b72e9bcef` (the phase's last commit; its last product commit is `941131236`, and every later commit touches only docs, skills and `.planning/`) with `apps`, `packages` and `tests` clean. The analytics runs set `PLAYWRIGHT_ANALYTICS_STANDALONE=1` (consent-free also `ANALYTICS_PROVIDER=log ANALYTICS_CONSENT_MODE=free`); every other run had `PLAYWRIGHT_ANALYTICS_STANDALONE` unset. "Passed" counts the setup and teardown projects. Each run is checked with `227-small-ports-and-settings/scripts/e2e_check.py green <dir> <baseline>` and every check exits 0.

| Run dir | Tree | Exit | Void | Passed | Failed / flaky / did not run | Baseline | Verdict |
| ------- | ---- | ---- | ---- | ------ | ---------------------------- | -------- | ------- |
| 228-close-analytics-default-standalone | b72e9bcef | 0 | no | 28 | 0 / 0 / 0 | 227-close-analytics-default-standalone | green, at baseline |
| 228-close-analytics-consent-free | b72e9bcef | 0 | no | 7 | 0 / 0 / 0 | 227-close-analytics-consent-free | green, at baseline |
| 228-close-a11y-smoke | b72e9bcef | 0 | no | 28 | 0 / 0 / 0 | 227-close-a11y-smoke | green, at baseline |
| 228-close-voter-results-redraw | b72e9bcef | 0 | no | 7 | 0 / 0 / 0 | 227-close-voter-results-redraw | green, at baseline |
| 228-close-cold-entry-dataroot | b72e9bcef | 0 | no | 7 | 0 / 0 / 0 | 227-close-cold-entry-dataroot | green, at baseline |
| 228-close-voter-journey-mobile | b72e9bcef | 0 | no | 3 | 0 / 0 / 0 | 227-close-voter-journey-mobile | green, at baseline |
| 228-close-voter-nominations | b72e9bcef | 0 | no | 3 | 0 / 0 / 0 | 227-close-voter-nominations | green, at baseline |
| 228-close-perm-show-feedback-survey (the chain) | b72e9bcef | 0 | no | 515 | 0 / 0 / 0 | 227-close-perm-contestant-nominations | green, every project at baseline (85 projects, 31.8 min) |

### Counts and deltas

| Project | Passed | Baseline | Delta |
| ------- | ------ | -------- | ----- |
| analytics-default-standalone | 26 | 26 | 0 |
| analytics-consent-free | 5 | 5 | 0 |
| a11y-smoke | 26 | 26 | 0 |
| voter-results-redraw | 5 | 5 | 0 |
| cold-entry-dataroot | 5 | 5 | 0 |
| voter-journey-mobile | 1 | 1 | 0 |
| voter-nominations | 1 | 1 | 0 |
| perm-show-feedback-survey (chain) | 6 | 6 | 0 |
| voter-journey (chain) | 3 | 3 | 0 |
| voter-pageview-only (chain) | 1 | 1 | 0 |
| client-error-reporting (chain) | 5 | 5 | 0 |
| every other project of the chain run (85 projects in all, e.g. contestant-entry-phone 67, contestant-entity-selection 48, admin-nomination-review 47, contestant-a11y-scan 46, admin-contestants 46, perm-branding-editor 15, perm-branding 14, perm-front-page 12, perm-missing-nominations 2) | = baseline | 227-close-perm-contestant-nominations | 0 |

Every setup and teardown project (`data-setup-analytics-standalone`, `data-setup-base`, their teardowns and the chain's own) passed at its baseline count. **Title pins:** no canonical title changed in the phase. **Canonical delta of the phase: 0** (the 12 throwaway tests of 228-12 are parked, not committed into the suite). The Phase 229 full run should therefore match the last full run plus Phase 227's +1 (`perm-missing-nominations`), with nothing from Phase 228.

T-228-15 (results-navigation invariants under the settings re-merge and the root layout's `afterNavigate`) is closed in the browser by `voter-results-redraw` 5/5 and `cold-entry-dataroot` 5/5; T-228-21 (test pollution through the standalone settings row) by running the two analytics projects single-project and the chain without the standalone variable.

## Verification inputs

### Requirement to evidence

| Requirement | Unit / component (plan) | Throwaway, parked (228-12) | Targeted runs (this plan) | Review |
| ----------- | ----------------------- | -------------------------- | ------------------------- | ------ |
| ANLT-01 live-results and weight events | `events.schema.test.ts` (+42: four strict members, twins, sensitivity), `eventCatalogue.test.ts`, `infra/scripts/posthog-read.test.ts` (228-02); `previewEvents.test.ts`, `ResultsPreview.svelte.test.ts` (+8: voter open/close, auto once, shown once when the open strip first lists matches, nothing while closed, entity `{entityType, score}`) (228-08); mapper and relay sweeps over `EVENT_NAMES`; weight events unchanged since 225 | `228-research-hooks` test 8 (gated: `open {voter}`, `shown {1}`, `close`, `open {voter}`, `entity {candidate, 50}`; auto path `open {auto}`, `shown {1}`); `228-research-hooks-free` test 4 (consent-free: `resultsPreview_entity` without visit id, with trackingId). Red in `228-throwaway-red-3` / `228-throwaway-free-red`, green in `228-throwaway` / `228-throwaway-free` | `analytics-default-standalone`, `analytics-consent-free`, `a11y-smoke`, `voter-journey-mobile`, chain `voter-journey` (the question pages and results through the changed root layout and app context) | `228-PRIVACY-REVIEW.md` (approved inline, D-10); 228-11 analytics lens: no `anl-*` finding |
| ANLT-02 test conditions | `testConditions.test.ts` (26), `storedSettings.schema.test.ts` (+12) (228-03); `settings.test.ts` (+11: variant merge, merged layer validated, loads untouched), provider variant localisation, `researchSession.svelte.test.ts` (20), `persistedState.svelte.test.ts` (+3) (228-06); `batch.schema.test.ts`, `relay.test.ts`, `toLogRecord.test.ts`, `posthog.test.ts` (+18) (228-04); `batchBuilder.test.ts` (+7), `trackingService.svelte.test.ts` (+7) (228-05); `appContext.research.svelte.test.ts` (8), `appContext.spread.svelte.test.ts` (+2), `layout.tracking.svelte.test.ts` (+1), `(located)/layout.tracking.test.ts` green (228-07); privacy `page.svelte.test.ts` (+9, axe) (228-09) | `228-research-hooks` tests 2-5, 7: SSR variant from the URL, kept for the tab and on reload, unknown name keeps the stored one, `testCondition` on every event batch and never on a pageview-only batch, privacy line | `voter-results-redraw`, `cold-entry-dataroot` (T-228-15), `a11y-smoke`, `voter-nominations` (merge and app context), `analytics-*` | `228-PRIVACY-REVIEW.md` § Batch fields, § Variant validation |
| ANLT-03 trackingId and survey | the 228-04/05/06 files above for the field; `survey.svelte.test.ts` (+4: `{trackingId}` filled or empty, `{sessionId}` unchanged, `{vaaSessionId}` stays literal) (228-07); privacy `page.svelte.test.ts` (228-09) | `228-research-hooks` tests 3, 6, 7 (batches, survey href `t=r_1` with `s` a UUIDv7, privacy line); `228-research-hooks-free` tests 1, 2, 4 (trackingId on sensitive events without visit id in consent-free mode; log record `openvaa.trackingId`, no `session.id`) | chain `perm-show-feedback-survey` (the survey link), `voter-pageview-only` (pageview-only send path), `analytics-*` | `228-PRIVACY-REVIEW.md` (D-08 exception approved, D-12 visit-id mode `none`) |

Local gates on the phase's last code commit are in 228-11-SUMMARY (build, `lint:check`, `format:check`, frontend check, 26 asserts, `test:unit`: frontend 14548 / app-shared 828, all green).

### Decisions made at planning beyond CONTEXT

- **Storage keys written on demand.** `appContext-testCondition` and `appContext-trackingId` are written only when a valid parameter arrives (`sessionStorageState(…, { persistDefault: false })`), so the E2E device-state allowlist (`privacyAllowlists.ts`) stays unchanged. This supersedes CONTEXT § Specific Ideas, which expected new allowlist entries.
- **Stored values withheld until the first post-hydration apply.** The research session reads `undefined` until the root layout's first `applyResearchParams`, so the server render and hydration agree; a condition named in the page's own URL is applied from the app context's field initializer and so is in the SSR render.
- **The relay checks shape only.** `testCondition` and `trackingId` are checked against `ID_PATTERN` (`[A-Za-z0-9_-]{1,64}`); the relay reads no settings and does not check the condition name against the deployment's map (the browser does).
- **No URL stripping.** Both parameters stay in the address bar; a forwarded link carries the trackingId (documented, accepted residual in the review).
- **Privacy lines independent of `trackEvents`.** The two lines show whenever a condition is active or a trackingId is held, whether or not the provider is active, and bring the Analytics heading with them.
- **Names.** Batch fields `testCondition` and `trackingId`; provider properties `openvaa.testCondition` and `openvaa.trackingId` (log record and PostHog); never the PostHog `distinct_id`.
- **`testConditions` stays in the effective settings unchanged** (the variant merge does not remove the map).
- **The `posthog-read.sh` sensitive list** gained `resultsPreview_entity`, so it stays equal to `SENSITIVE_EVENTS`.
- **A variant applies only when the stored layer with it merged in passes `StoredSettingsSchema`** (the layer minus `notifications`, which the provider has already validated and localised; 228-06 deviation 1).
- **Visit-id mode `none`** sending the trackingId is proven by unit tests only (228-04 relay, 228-05 service); no browser run restarts the server with that mode.

### Human verification

- Native review of the da, et, fr and lb texts of `privacy.analytics.testCondition` and `privacy.analytics.trackingId` (best-effort translations; fi and sv were written in each catalogue's voice).
- A screen-reader pass (VoiceOver or NVDA) of the two privacy lines: open `/privacy?testCondition=<name>&trackingId=r_1` and confirm both are read under Analytics.
- A look at the one-time switch from the default to the stored condition on a reload without the parameters (a brief base-settings first paint is expected and documented).
- Optional: visit-id mode `none` with `ANALYTICS_PROVIDER=log`, reading that the trackingId is on the log records.

## Notes for Phase 229

- **Adopt or discard the two parked throwaways:** `throwaway/228-research-hooks.throwaway.spec.ts` (gated, on `analytics-default-standalone`, 8 tests) and `throwaway/228-research-hooks-free.throwaway.spec.ts` (consent-free, on `analytics-consent-free`, 4 tests). Both write the standalone dataset's settings row, so each needs `workers: 1` on its project (the 228-12 widening). In this dataset (one question) the auto-open needs a reload or a second question, and the SSR variant mark must not depend on the data root (228-12 notes).
- **The full run's expected delta from Phase 228 is 0.** Adopting the throwaways would add +8 and +4 to the two analytics projects.
- The run dirs `tests/e2e-runs/228-close-*` (gitignored) hold this plan's evidence.

## Deviations from Plan

1. **Progress row date.** The plan's action writes `| -` as the progress row's date; the orchestrator asked for the date, so the row reads `13/13 | Executed, verification pending | 2026-12-21`.
2. **Phase base.** `08d7ec66d`, as named by the orchestrator (228-11 deviation 1 shows its tree equal to the plan formula's `2bdf85661` under `apps packages tests infra`).
3. STATE.md, ROADMAP.md and REQUIREMENTS.md were edited by hand (python string replacement), never with the gsd-sdk helpers. The top-level Phase 228 checkbox and "Complete" are left to the orchestrator.

No run found a defect; there is no product change in this plan.

## Self-Check: PASSED

- The eight run dirs `tests/e2e-runs/228-close-*` exist, each with `wrapper-exit` 0, `results.json` and no `VOID-host-suspend.txt`; the plan's Task 1 verify command passes, and `git status --short apps packages tests` is empty.
- The plan commits cited in STATE (2ca0c7d1a … 0de1255ac) are in `git log 08d7ec66d..HEAD`.
- ROADMAP holds "carry no entity names or ids", `{sessionId}` and `{trackingId}` in criterion 3, the ticked 13-plan list and `13/13 | Executed, verification pending`; the phases-list checkbox for Phase 228 is unticked; neither ROADMAP nor REQUIREMENTS mentions `vaaSessionId`; ANLT-01..03 are ticked and `Complete`.
- No dev server, Playwright or wrapper process is left running. The stack is up (the chain run's wrapper restored it).
