---
phase: 227-small-ports-and-settings
plan: 04
subsystem: frontend question page
tags: [question-heading, question-info, arguments, settings]
requires: ["227-01"]
provides:
  - "QuestionHeading reads questions.showQuestionNumber (both apps); number span data-testid question-heading-number"
  - "QuestionBasicInfo optional question prop rendering QuestionArguments (data-testid question-basic-info-arguments)"
  - "hasArguments(question) in lib/utils/questions/extendedInfo.ts"
affects: [227-10, 227-11]
key-files:
  created:
    - apps/frontend/src/lib/dynamic-components/questionHeading/QuestionHeading.svelte.test.ts
    - apps/frontend/src/lib/components/questions/QuestionBasicInfo.svelte.test.ts
  modified:
    - apps/frontend/src/lib/dynamic-components/questionHeading/QuestionHeading.svelte
    - apps/frontend/src/lib/components/questions/QuestionBasicInfo.svelte
    - apps/frontend/src/lib/components/questions/QuestionBasicInfo.type.ts
    - apps/frontend/src/lib/utils/questions/extendedInfo.ts
    - apps/frontend/src/lib/utils/questions/extendedInfo.test.ts
    - apps/frontend/src/routes/(voters)/(located)/questions/+layout.svelte
decisions:
  - "No wrapper span around the question number: the test id sits on the existing number span, so the PreHeading flex layout is unchanged"
  - "hasArguments is true only when some argument group holds at least one argument line"
  - "PORT-05 is voter-only; the Contestant App call sites pass no question"
metrics:
  completed: 2026-12-21
  tasks: 2
---

# Phase 227 Plan 04: Question number beside the tag and pros and cons in the basic info Summary

With category tags on, `questions.showQuestionNumber` replaces the tag's in-category `i/k` suffix with the overall "Question n/N" after the tag. `questions.showArgumentsInBasicInfo` puts the question's pros and cons inside the voter's basic info expander. Both are off by default, and nothing changes when they are off.

## Tasks

| Task | Name | Commit |
| ---- | ---- | ------ |
| 1 | Question number beside the tag, red matrix first | d0e9d2e1d |
| 2 | Pros and cons in the basic info and the voter layout condition | 1a29c2209 |
| — | Comment wording in the heading test (see Deviations) | d4a70505d |

## TDD record

- **Task 1:** The pinned untagged markup was captured from the render before the change: `<!----><!----> common.question <span class="text-secondary">3/20</span><!----><!---->`. Before the change, 2 of the 4 cases were red: tags off/setting off (no `question-heading-number` yet) and tags on/setting on (the tag still read `Category c2 2/5`). After the change, all 4 pass, each with axe.
- **Task 2:** The expanded markup without `question` was captured before the change. Before the change, 2 of the 3 cases were red: with arguments (no arguments element) and without arguments (the unknown `question` prop leaked onto the wrapper as an attribute). After the change, all 3 pass, and the arguments case runs axe.
- **Totals:** The scoped verifies are `questionHeading/` (4/4) and `components/questions/` plus `utils/questions/` (76/76). The full frontend unit suite has 537 files passed and 1 skipped, with 14300 tests passed and 33 skipped. `yarn workspace @openvaa/frontend check` found 0 errors and 0 warnings. ESLint and Prettier are clean on all touched files.

## Notes for later plans

- Test ids `question-heading-number` and `question-basic-info-arguments` are in place for the docs and throwaway specs.
- The heading setting applies in the Contestant App too, because `QuestionHeading` is shared. The docs rows should say so.
- With the setting on and tags off, the heading is unchanged.
- The basic info expander keeps `data-testid="voter-questions-info-button"`. With the setting on, it also appears for a question that has arguments but no info text.

## Deviations from Plan

- **The test id is on the number span, with no wrapper.** The plan said so; UI-SPEC § 3 had a class-less wrapper span. The tags-off markup differs from before only by that attribute.
- **Byte-identity in the basic info test ignores Svelte's empty block anchors.** The new `{#if question}` block adds `<!---->` comment anchors inside the expander even when `question` is absent, and Svelte cannot render the block without them. The test strips `<!---->` and the generated content id before comparing with the pinned markup. The whitespace text node the block would also have added was removed at the source, by putting `{#if question}` right after `{@html …}`. Rendered elements and text are identical.
- **`hasArguments` tests went into the existing `extendedInfo.test.ts`.** That file is not in the plan's `files_modified`.
- **The test-comment wording was split into its own commit (d4a70505d).** After Task 1 was committed, its pinned-markup comments were reworded to drop "as rendered before … existed". That wording is historical narrative under the comment-hygiene rule.
- **STATE.md and ROADMAP.md were not edited,** as the orchestrator instructed, although the plan's verification asked for it.

## E2E

No E2E run, delta 0. Both settings default off, and the existing specs (`perm-hide-category-tags`, `perm-interactive-info`) assert markup that the off state leaves unchanged.

## Self-Check: PASSED

- Both created test files exist, and commits d0e9d2e1d, 1a29c2209 and d4a70505d are in `git log`.
