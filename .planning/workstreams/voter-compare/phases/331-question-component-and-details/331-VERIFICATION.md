# Phase 331: verification (2026-12-29)

**Result: passed.** Not tried here: a real phone and a screen reader.

## What shows each criterion

| Requirement | Shown by |
| --- | --- |
| SET-01 | The Admin App's group "Answers and bookmarks in the results": "Let voters pin questions" switched off and saved, the stored value read back. The group lists the two settings that do something so far; the others appear with their phases. |
| SET-02 | `voterCtx.voterTools` and its unit tests. |
| SET-03 | `checks/more.cjs off`: no edit or pin button with all seven off. |
| EDIT-01, EDIT-02 | `checks/behave.cjs`, `checks/more.cjs`: scale, multiple choice, ranking, an unanswered question, weights; one of them by keyboard alone. |
| EDIT-03 | `behave.cjs`: score 75 % to 86 %, same scroll position, focus kept; the drawer stays open below the minimum number of answers; a question page behind the drawer follows. |
| EDIT-04, EDIT-05 | `OpinionQuestionList.svelte.test.ts`, `EntityDetails` tests; `perm-disable-allow-open`. |
| EDIT-06 | `behave.cjs`: "Read more" over the drawer, Escape returns to the same place and focus. |
| COMP-03, pins | `behave.cjs`: the pinned question is first, the next one does not move, kept after a reload. |

Axe (WCAG 2.1 A and AA, contrast included) finds nothing with a question open at 320 and 390 px, light and dark, and at 1280 px. No sideways scrolling.

The checks are throwaway scripts against `yarn dev` and the default template, with `voter.json` from `checks/flow.cjs`; they replace the plan's one spec.

## Existing browser tests

Through `tests/scripts/e2e-run.sh`, at 4282bd408, all green: `voter-journey` 5, `voter-journey-mobile` 3, `perm-disable-allow-open` 3, `perm-question-weights` 15, `perm-interactive-info` 6, `contestant-journey` 7. The three `perm-` projects ran with `--no-deps` after their own set-up. Afterwards only the capitals of the open question's choice names changed (`QuestionChoices`, a class); its unit tests and the pictures were made again.

## Gates

`yarn build`, eslint, the type checks, `svelte-check` and every `assert:*` pass. The Edge Functions' type check needs `DENO_CERT` in the cloud. The downstream contract page got the two new icon names. The generated component docs are not renewed: they are many components behind on the base, so that belongs to the close (337).

## Left for later

- `startOver` / `rankingStartOver`: drop commit 0723f31c4 when `claude/project-thread-3ad0ip` lands.
- `results_ranked_entity` / `results_browse_entity` once per opening: by reading only.
- These behaviours join the canonical suite at the milestone's close.
