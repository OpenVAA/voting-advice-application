---
phase: 229-milestone-close
plan: 08
subsystem: docs site, agent skills, CI limits, todos
tags: [docs, skills, ci, todos, D-11, D-13, D-14, CLOSE-01, CLOSE-03]
requires: [229-02, 229-07]
provides:
  - "a developers' settings table with a row for every dynamic setting"
  - "the components skill's section on Video, PageHero, QuestionWeightInput and ResultsPreview"
  - "timeout-minutes 125 for the CI e2e job"
affects: [229-10, 229-11]
key-files:
  created:
    - .planning/todos/pending/2026-12-23-question-import-video-and-range-label-locales.md
    - .planning/todos/pending/2026-12-23-axe-leaves-button-and-select-contrast-undecided.md
    - .planning/todos/pending/2026-12-23-seven-point-scale-splits-words-at-320-px.md
  modified:
    - apps/docs/src/routes/(content)/developers-guide/configuration/app-settings/+page.md
    - apps/docs/src/routes/(content)/publishers-guide/app-settings/+page.md
    - apps/docs/src/routes/(content)/publishers-guide/preparing/the-voter-see-when-using/+page.md
    - .claude/skills/components/SKILL.md
    - .claude/skills/components/context-reactivity.md
    - .claude/skills/matching/SKILL.md
    - .github/workflows/main.yaml
    - tests/README.md
decisions:
  - "The e2e job's limit is 125 minutes, not the plan's 115: a slower CI run than the plan's exists"
metrics:
  completed: 2026-12-23
  tasks: 2 of 3 (task 3 is the orchestrator's)
---

# Phase 229 Plan 08: Docs, Skills, CI Limit and Todos Summary

The docs and skills describe every setting the milestone added, and the todos it answers are settled. No app code and no spec changed. The CI limit is **125 minutes, not 115**, so the plan's check, which greps for 115, fails as written.

## Commits

| Commit | What |
| --- | --- |
| b943bd0c95 | docs: settings table, both guides, regenerated component pages |
| 27b1f04738 | docs: the test README on contrast inside covered dialogs |
| 01107a62d2 | docs: the components and matching skills |
| 9b64b2d39d | ci: the e2e job's limit, and both jobs' comments |
| 51c67086d1 | docs: the todos |

## Documentation, and the code it was checked against

| Change | Checked against |
| --- | --- |
| Developers' table: seven rows | `dynamicSettings.ts` by a script that compares every default with its row, and the places that read each setting |
| Both guides: a variant's `servedEntityTypes` replaces the stored map whole | `SETTINGS_REPLACED_WHOLE` in `mergeSettings.ts`; the unit test of plan 02 |
| Publishers' guide: the results show the election's name and info when only one of the voter's elections has nominations | the results `[[electionTab]]/+layout.svelte` |
| Generated pages: `ShareAction` lists its `share` event and no longer says that none is sent; `ButtonWithConfirmation` lists `disabledReasonId`; the total is 157 instead of 132 | regenerated; 157 entries counted |
| `tests/README.md`: the scan core judges contrast in dialogs their backdrop covers | `scanCoveredDialogs` in `axeScan.ts` |
| Components skill: the new section; counts measured again; freshness record | the four components, `Layout.svelte`, `pageHeroVideo.svelte.ts`, `questionWeightState.svelte.ts` |
| `context-reactivity.md`: `questionWeights` is a reactive accessor | `voterContext.type.ts` |
| Matching skill: it said that the frontend passes no question weights | `voterContext.svelte.ts` |

Read and left as they are:

- The `database` and `openvaa-review` skills. The nine public branding members and migration 00040 match the schema.
- `apps/frontend/src/routes/README.md` and the spike skill. Nothing they say about focus became untrue.
- The analytics page, which has its `share` row since plan 02, and the features page.
- `228-VERIFICATION.md`: info 2 already carries its dated correction (7d3c9d596e).

## Settings new since 1fe3f8ec2

Every one is in the developers' table and in the publishers' guide.

| Setting | Row |
| --- | --- |
| `header.showShare`, `frontPage.showSteps`, `frontPage.skipIntro`, `about.showOrganizationMatching`, `about.showSource`, `info.showElectionDate`, `intro.showSteps` | added here |
| `header.background` (replaces `headerStyle`), `video.waitingLoop`, `video.startMode` | was there |
| `matching.questionWeights`, `matching.distanceMetric` | was there |
| `questions.autoAdvance`, `.resultsPreview.*`, `.showQuestionNumber`, `.showArgumentsInBasicInfo` | was there |
| `elections.fewNominationsWarning.*`, `testConditions`, and `{trackingId}` in `survey.linkTemplate` | was there |

## CI limit

The workflow's rule is 1.5 times the slowest observed run, rounded up to a multiple of 5. The times are those of GitHub's jobs API for all 33 runs since 2026-12-01; the test counts are from the job logs.

| Run | Tests | Job | Scaled to 1337 | Times 1.5 | Limit |
| --- | --- | --- | --- | --- | --- |
| 50210216491, the plan's | 1110 | 62 min 15 s | 75.0 min | 112.5 | 115 |
| **51180746655**, 2026-12-22 | 1199 | **73 min 42 s** | 82.2 min | 123.3 | **125** |

- The slower run is on another branch's evidence push (`ci-evidence/274-ci-deps`) and is of the same job. 51146962610 took 73 min 35 s, so it is no outlier.
- That branch sets the same line to 110. Whichever merges second meets a conflict there.
- **`webkit-video`** keeps 70. The plan's 31.6 min is the suite alone; the job took 35 min 19 s with 594 tests. It now has 756, which gives 45 min and, by the rule, 70. One red run took 37 min 19 s with 514 tests, 12 of them outside the tests; it is not used.
- **Not changed:** `frontend-and-shared-module-validation` has 15 minutes and a comment naming 9 min 45 s. Its slowest run is 11 min 25 s, for which the rule gives 20.

## Todos

| Todo | Outcome |
| --- | --- |
| voter statement weights and live top results | closed, `completed/` |
| nominations page at 320 px | closed by plan 07 into `done/`; moved to `completed/`, which the plan names and most closed todos use |
| video playlist and captions | reduced to the playlist |
| Luxembourg and Danish changes | updated with what was ported and what remains |
| CI e2e job | measurements updated, limit raised; sharding remains |
| localized publisher logo | open; names PR #920 and the four commits |
| question numbering | open: `showQuestionNumber` chooses which number shows and cannot hide it |
| combined rich content for pages | updated: five pages done, the questions intro and the combined interface remain |
| stale claims in CLAUDE.md | item 2, the theme colours, settled; the rest open |
| persist the category selection | open; noted that this branch does not do it |
| question import: video and range label locales | **new**; confirmed by running the parser. An unknown locale in `rangeLabels` is not refused either |
| contrast of button and select labels | **new** |
| 7-point scale at 320 px | **new**, waits for the walk |

The other pending todos that name v2.20 do so as "adj" or only in passing. Their notes were read and not each checked against the code.

## Gates

Green: `yarn docs:generate` twice, the second time with no diff; docs `format:check` and `validate:links` (0 findings); `yarn lint:workflows`; all repository-gate tests with `scripts/vitest.config.ts` (620); the dev-seed tests that read `main.yaml` (43); `eventCatalogue.test.ts` and `settings.test.ts` (56); `yarn assert:comment-hygiene`; the link audit of the components skill. The drift audit no longer lists `components` or `matching`.

Not run: E2E, as no app file or spec changed; the frontend check and the complete set, which is plan 10's. The link audit of the matching skill reports 44 citations relative to the package, none of them from this plan.

## Deviations from Plan

- The limit is 125 instead of 115, see above. The plan's text and its check still say 115.
- `tests/README.md`, `context-reactivity.md` and the matching skill are not in the plan's file list.
- The gate tests run with `--config scripts/vitest.config.ts`.

## Early evidence on CI

Pushed 2026-12-23 by the orchestrator, by recipe R7 with every check: no `.planning/`, the same tree as 21ab715f90 otherwise, only the five allowed key files, and the four known variable names matching in test files only.

- Branch `ci-evidence/229-early`, commit de0d65bd6057963690d232f2c2df9190098ef889, parent `origin/main` 340a200708.
- Run https://github.com/OpenVAA/voting-advice-application/actions/runs/51238009370, queued when this was written. Plan 10 reads it.

## Self-Check: PASSED
