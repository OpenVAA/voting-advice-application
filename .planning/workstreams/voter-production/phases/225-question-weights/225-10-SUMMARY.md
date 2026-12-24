---
phase: 225-question-weights
plan: 10
subsystem: phase-close
tags: [question-weights, e2e, throwaway, gates, a11y, keyboard]
requires: [225-01, 225-02, 225-03, 225-04, 225-05, 225-06, 225-07, 225-08, 225-09]
provides:
  - parked throwaway browser proof of WEIGHT-01..07 incl. the L23 keyboard E2E (phases/225-question-weights/throwaway/225-question-weights.throwaway.spec.ts), for Phase 229 to adopt
  - green local gates and targeted runs on the phase's last code commit
affects: [226, 228, 229, feat/localized-branding-images]
tech-stack:
  added: []
  patterns: []
key-files:
  created:
    - .planning/workstreams/voter-production/phases/225-question-weights/throwaway/225-question-weights.throwaway.spec.ts
  modified: []
decisions:
  - No product fix was needed: every gate and run was green on the first pass; the one red run (225-throwaway) was a defect in the throwaway itself
metrics:
  duration: 95min
  completed: 2026-12-20
---

# Phase 225 Plan 10: Phase close Summary

The phase closes with clean comment hygiene, every local gate green, a seven-test throwaway browser proof on `perm-branding` (L23 keyboard model included) green and parked, and the five targeted existing projects green at `223-full`'s counts. No product change was needed.

## Tasks

| Task | Name | Commit | Result |
| ---- | ---- | ------ | ------ |
| 1 | Quality passes and local gates | (none, no fix needed) | hygiene clean, checklist applied, all gates green |
| 2 | Throwaway browser proof, parked | 219014783 | `225-throwaway-2` green 413/413 |
| 3 | Targeted runs of existing projects | (none) | five projects green, counts equal `223-full` |
| 4 | Push and notices | (this SUMMARY) | pushed to `origin/feat/voter-production-readiness` |

## Task 1: hygiene, checklist, gates

**Comment hygiene.** Every comment added or changed in `git diff d29043f55..HEAD -- apps packages tests` (about 240 lines) was read: no narrative, no planning references, nothing addressed to the reviewer. A grep of the added lines for `D-NN`, `.planning`, `phase N`, `spike N`, requirement ids, `previously`, `[PR review]` finds nothing. `hygiene-grep-report.sh --assert-clean` fails tree-wide on 8 rows that predate the phase: its saved TSV at HEAD is byte-identical to the one at the phase base `d29043f55` (run in a temporary worktree), so the phase adds no occurrence. `assert:comment-hygiene` green.

**Checklist** (`.agents/code-review-checklist.md`, phase diff):

| Item | Disposition |
| ---- | ----------- |
| Solves the issue | met: WEIGHT-01..07, #827 (see the evidence table below) |
| OWASP | met: stored weights validated on read against the current options (tamper proven in the browser, test 6); labels rendered as text; events strict with no answer values, names or scores |
| Code style guide | met (lint, format, svelte-check clean) |
| No `any` | met: no `any` in the non-test diff |
| No repetition | met: one formatter (`formatQuestionWeight`) for labels and descriptions; `handleRadioGroupKeydown` reused; presets in app-shared only |
| New entities documented | met: TSDoc on every export; component docblocks; generated component pages (225-09) |
| Repo docs updated | met: matching README and skill reference (225-01), docs site settings and feature pages (225-09), analytics table (225-03) |
| Tracking events | met: `answer_setWeight` / `answer_resetWeight` (225-03, sent from 225-05), both sensitive |
| Svelte component guidelines | met: `QuestionWeightInput` follows the `.type.ts` + docblock pattern; context accessors never destructured |
| Errors handled and logged | met: a non-option weight is refused with `log.error`; a malformed stored payload reads as no weights |
| Failing checks | none |
| Shared dependents unaffected | met: Contestant App passes no `onConfirm` (arrows stage per step, recorded in 225-04); `contestant-*` projects green in `225-throwaway-2` at baseline counts |
| WCAG A/AA | met: axe in mount tests (225-04/06/08) and `a11y-smoke` 26/26; manual VoiceOver/NVDA pass stays with Phase 229 (225-VALIDATION manual-only row) |
| Keyboard and screen reader | met for keyboard: both radiogroups driven by keyboard in the browser (throwaway tests 1 and 2); names and descriptions asserted with `toHaveAccessibleName` / `toHaveAccessibleDescription`; screen-reader listening is the manual row above |
| No hard-coded locale | met: no `'en'` in the non-test diff; numbers formatted with `Intl.NumberFormat(locale)` |
| Tests assert behaviour | met: no growing counts; golden test compares results, not literals |
| Docs where necessary | met (225-09) |
| Comment hygiene | met (above) |
| Clean history / no self-fixes | deferred to ship: two small fix-of-itself commits stay (a0c8eed11 lint of 225-01's test, cdb041165 posthog-read.sh list of 225-03), because this workflow never rewrites pushed history; squash them when the stack is cut |
| Formatting-only commits | n/a: none |
| `[db]` tag | n/a: no migration (A10) |
| E2E fixtures / Supabase / adapter / Edge Functions sections | n/a: no canonical test, no schema, adapter or function change |

**Gates** (on f6c6de9e0, the phase's last code commit, before the parked spec):

| Gate | Result |
| ---- | ------ |
| `yarn build` | exit 0 |
| `turbo run lint`, `eslint tests`, `typecheck:tests`, `turbo run typecheck` (supabase filtered out), supabase `typecheck` with `DENO_CERT` | each exit 0 (the `lint:check` chain split because turbo drops `DENO_CERT`) |
| `yarn format:check` | exit 0 |
| `yarn workspace @openvaa/frontend check` | 4369 files, 0 errors, 0 warnings |
| every root `assert:*` (26 scripts) | none printed `RED` |
| `yarn test:unit` (`DENO_CERT` set) | 27 of 27 turbo tasks (frontend 14120 passed / 33 skipped, dev-seed 1502, data 341, repo-gates 391 / 1 skipped), `test:unit:tests` 603, `test:unit:infra` 1050 |
| `git diff --exit-code packages/supabase-types` | clean; no file joined `GUARDED_SOURCES` |

## Task 2: the throwaway

`tests/tests/specs/perm/225-question-weights.throwaway.spec.ts`, serial, Desktop Chrome, hard assertions; `beforeAll` reads the settings row, every test writes with `updateAppSettings` and restores the row with `replaceAppSettings` in `finally`; fresh context per test. Run through the uncommitted chain entry `{ name: 'perm-branding', specMatch: /[\\/](perm-branding\.spec|225-question-weights\.throwaway\.spec)\.ts$/, workers: 1 }`, then `git checkout tests/playwright.config.ts`, the file moved to `phases/225-question-weights/throwaway/` and only the parked copy committed (219014783). `tests/` is clean.

What it proves (all green in `225-throwaway-2`):
1. Weights off: no `voter-questions-weight`; the choices are a `radiogroup` named by Q1; ArrowRight from the first choice checks and focuses the second, the URL stays on Q1 past 1.5 × `DELAY.md`; after a reload the second choice is still checked (saved); Enter on it moves to Q2 (WEIGHT-07, D-09, L23).
2. `half-normal-double`: `/intro`'s `voter-intro-steps` lists "You can also say how important each question is to you" (D-08); the `group` named Importance is `voter-questions-weight` with radios `0.5×`, `1×`, `2×`, `1×` checked, `2×` described "Weight 2…", `0.5×` "Weight 0.5…" (WEIGHT-01, D-03); ArrowRight checks `2×`, stays on Q1 and stores `{ <Q1 id>: 2 }` while answers hold only Q1's id; a click on a choice and Enter on a choice do not advance, Next does (WEIGHT-05, D-04, D-06).
3. Q1 = 3, Q2 = 5: the first candidate's card shows 75 % and its one category submatch meter 75; Q2 at 2× → 67 / 67; Q2 at 0.5× → 83 / 83 (WEIGHT-03, WEIGHT-04, A11).
4. Q2 at 2×: on the candidate's opinions tab exactly one `entity-opinion-weight`, inside Q2's block, containing `2×`; none in Q1's block (WEIGHT-06, D-07).
5. Q2 weighted 2× and answered, then its delete button: `1×` checked, the choice cleared, stored weights `{}`; Q1 at 2×, then "Clear your answers" in the menu: stored weights `{}`, Q1 shows `1×` (D-04, A7, WEIGHT-02).
6. A stored `{ <Q1 id>: 3 }` in the answers' version envelope: results still 75 %, Q1 shows `1×` with one checked radio (T-225-06, WEIGHT-02).
7. `questions.autoAdvance: true` with weights on: a click on a choice moves to Q2 (D-06).

**Red run and fix (test-only):** `225-throwaway` (exit 1): test 1 passed, test 2 failed at its stored-weights assertion and serial mode skipped tests 3-7. Root cause: the first question's URL carries the route's placeholder id (`__first__`), so the spec's `questionIdOf(q1Url)` was not Q1's id. Fixed in the spec (Q1's id read from the answer store, Q2's from its URL); no product defect. `225-throwaway-2` green.

## Task 3 and the run table

Baseline: `tests/e2e-runs/223-full` per-project listed counts.

| Run dir | Project(s) | Exit | Void | Passed | Baseline |
| ------- | ---------- | ---- | ---- | ------ | -------- |
| 225-throwaway | perm-branding chain + throwaway | 1 | no | 407 / 413 (1 failed, 5 skipped) | red, test defect, superseded |
| 225-throwaway-2 | perm-branding chain + throwaway | 0 | no | 413 / 413 | perm-branding 21 = 14 + 7; every other project equal to 223-full (perm-1e1cg1co 1, voter-journey 3, contestant-journey 3, voter-locale-prefix 3, voter-pageview-only 1, voter-portrait-cache 1, admin-account-flows 25, admin-contestants 46, admin-nomination-review 47, contestant-a11y-scan 46, contestant-entity-selection 48, contestant-entry-phone 67, contestant-entry-scan 45, contestant-email-registration 17, contestant-code-registration 6, contestant-password-recovery 6, contestant-terms-gate-phone 2, candidate-mail 3, client-error-reporting 5, eperm07-term-trigger 1, auth-setup 2) |
| 225-close-a11y-smoke | a11y-smoke | 0 | no | 28 / 28 (a11y-smoke 26) | 26 |
| 225-close-voter-journey-mobile | voter-journey-mobile | 0 | no | 3 / 3 (project 1) | 1 |
| 225-close-voter-results-redraw | voter-results-redraw | 0 | no | 7 / 7 (project 5) | 5 |
| 225-close-cold-entry-dataroot | cold-entry-dataroot | 0 | no | 7 / 7 (project 5) | 5 |
| 225-close-voter-alliance | voter-alliance | 0 | no | 3 / 3 (project 1) | 1 |

No failed, flaky, skipped or did-not-run test in any run counted as evidence. The targeted runs ran on a tree whose `apps`, `packages` and `tests` were clean (the parked spec lives under `.planning/`). No wrapper restore failed. Canonical delta 0; no full suite and no CI evidence push (Phase 229).

## Requirements evidence

| Req | Evidence |
| --- | -------- |
| WEIGHT-01 | 225-02 setting/presets/schema, 225-06 control and labels, 225-07 placement; throwaway 2 and 3 |
| WEIGHT-02 | 225-05 own key, validated on read, answers' shape untouched; throwaway 5 and 6 |
| WEIGHT-03 | 225-01 golden test; 225-05 matchState tests; throwaway 3 |
| WEIGHT-04 | 225-01 category tests; throwaway 3 (submatch = overall at every weight) |
| WEIGHT-05 | 225-02 `resolveAutoAdvance`, 225-07 gate; throwaway 2 and 7 |
| WEIGHT-06 | 225-08 mount tests; throwaway 4 |
| WEIGHT-07 | 225-04 mount tests; throwaway 1 and 2 (the L23 E2E, throwaway now, canonical at Phase 229) |

## Flags for Kalle's localized-images branch (whole phase)

- **Changed:** `packages/app-shared/src/data/schemas/storedSettings.schema.ts` — b17465f09 (225-02): new members `matching.questionWeights` (`QuestionWeightsSettingSchema.optional().catch(undefined)`) and `questions.autoAdvance` (`z.boolean().optional()`), the import of `QuestionWeightsSettingSchema`, one sentence of the doc comment (partial-preserve exceptions). Same commit: `storedSettings.schema.test.ts`, `dynamicSettings.type.ts`, `dynamicSettings.ts`.
- **Catalogues:** `questions.json` and `dynamic.json` in all seven locales gained keys (cabd816c3, 225-06); a branch editing `dynamic.json` near `dynamic.intro.list` may meet a textual conflict.
- **Unchanged across the phase** (`git diff --name-only d29043f55..HEAD`): storedImage, storedCustomization and staticSettings schemas, `ImageSlot.svelte`, `brandingActions.ts`, `brandingUpload.ts`, the provider's customization resolution, account mail settings. This plan changed none of them.

## Notes for later phases

- **Phase 226 (live top results):** `matchState` takes the voter's weights and recomputes when a weight changes (225-05), so live results will move with weights as well as answers. The question layout's `primaryActions` now holds `QuestionWeightInput` (`voter-questions-weight`) above the answer input, outside the input's `{#key}`; a live-results element placed in that layout should sit below the actions or account for the extra control.
- **Phase 228 (analytics):** `answer_setWeight { questionId, weight }` and `answer_resetWeight { questionId }` are in `events.schema.ts` (the relay's vocabulary) and in `SENSITIVE_EVENTS` (A8), and in `infra/scripts/posthog-read.sh`'s sensitive list; they await ANLT-01's privacy review, which may reclassify them. Start over clears weights under `answer_resetAll` with no extra event.
- **Phase 229 (canonical suite, full run):** adopt or discard `phases/225-question-weights/throwaway/225-question-weights.throwaway.spec.ts` (needs `workers: 1` on its project, or its own dataset, because it writes the settings row). Its seven tests are the L23 E2E and the browser proof of WEIGHT-01..07. Manual VoiceOver/NVDA pass of both radiogroups stays open (225-VALIDATION manual-only).

## Deviations from Plan

**1. [Test defect] First question's URL holds a placeholder id**
- **Found during:** Task 2, run `225-throwaway`
- **Issue:** the spec took Q1's id from its URL, which is `/questions/__first__`
- **Fix:** read Q1's id from the answer store, Q2's from its URL; rerun as `225-throwaway-2`
- **Commit:** folded into the parked copy, 219014783 (the spec never lived in a commit under `tests/`)

**2. Hygiene script gate.** `--assert-clean` is red tree-wide on pre-existing rows; the phase is judged by the identical before/after TSV rather than by the script's exit.

**3. `lint:check` run split** (turbo drops `DENO_CERT` for `@openvaa/supabase#typecheck`): each step run on its own, all green.

## Self-Check: PASSED

The parked spec exists and commit 219014783 is in `git log`; the five `225-close-*` runs and `225-throwaway-2` have `wrapper-exit` 0 and no void marker; `tests/` and `tests/playwright.config.ts` equal HEAD.
