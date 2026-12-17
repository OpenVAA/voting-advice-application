---
phase: 207-portrait-caching-and-election-scale-load
plan: 04
subsystem: dev-seed
tags: [LOAD-05, dev-seed, load-test, templates, portraits]
requires:
  - "207-01 (dev-seed uploadPortrait cache constant; same package)"
provides:
  - "Template.portraits (strict schema, boolean): false skips the writer's portrait pass and yields { portraits: 0 }; absent uploads as before"
  - "writer.write options.portraits; cli/seed.ts passes template.portraits; the E2E caller setupFromTemplate is untouched"
  - "built-in templates `load` and `load-served` (prefix load_, 5000 candidates + 5000 candidate nominations, 20 Likert-5 opinion questions, info category with longText + short text, portraits: false)"
  - "LOAD_CANDIDATE_COUNT and LOAD_OPINION_QUESTION_COUNT exported from packages/dev-seed/src/templates/load.ts"
affects: [207-05, 207-02, 207-07, 207-08, 207-09]
tech-stack:
  added: []
  patterns:
    - "a template that must leave its project's settings untouched states `app_settings: { count: 0 }` and is named in the contestantApp settings census's WRITES_NO_SETTINGS set"
key-files:
  created:
    - packages/dev-seed/src/templates/load.ts
    - packages/dev-seed/tests/templates/load.test.ts
  modified:
    - packages/dev-seed/src/template/types.ts
    - packages/dev-seed/src/template/schema.ts
    - packages/dev-seed/src/writer.ts
    - packages/dev-seed/src/cli/seed.ts
    - packages/dev-seed/src/cli/help.ts
    - packages/dev-seed/src/templates/index.ts
    - packages/dev-seed/README.md
    - packages/dev-seed/tests/writer.test.ts
    - packages/dev-seed/tests/template.test.ts
    - packages/dev-seed/tests/templates/built-in-templates-contestant-app.test.ts
decisions:
  - "207-04: Q = 20 Likert-5 opinion questions; one info category with one long-text (custom_data.longText) and one short-text question, both not required; one election, one constituency group, one constituency, 8 synthetic organizations"
  - "207-04: load-served = load with app_settings { count: 0 }, so seeding the served project never merges settings into it"
  - "207-04: load's settings are MINIMAL_BASE_APP_SETTINGS unchanged; it already opens the Contestant App for editing (access.contestantApp true, underMaintenance false, contestantEditing 'open', candidates served with email and code registration)"
  - "207-04: local runs use a scratch template file that spreads loadTemplate with lower counts, importing load.ts by absolute path; no new CLI flag"
metrics:
  duration: "about 30 min"
  completed: 2026-12-06
  tasks: 2
  files: 12
---

# Phase 207 Plan 04: Portraits-off switch and the load templates Summary

dev-seed can now seed the load test's election: a template-level `portraits: false` skips the writer's portrait pass, and the new `load` / `load-served` built-ins seed 5,000 `load_` candidates, each with one nomination, in one election with 20 Likert-5 opinion questions and an info category holding a long-text biography and a short-text motto. `load` writes the minimal perm settings that open the Contestant App for editing; `load-served` writes no settings row.

## Decisions recorded (from the plan)

- Q = 20 opinion questions (Likert-5, `singleChoiceOrdinal`, required); one info category with one long-text (`custom_data: { longText: true }`) and one short-text question, both `required: false` so no profile gate holds a candidate; one election, one constituency group, one constituency; 8 synthetic organizations (the plan named none; 8 as in `default`).
- `load-served` = `{ ...loadTemplate, app_settings: { count: 0 } }`.
- Local runs: a scratch template file `{ ...loadTemplate, candidates: { count: N }, nominations: { count: N } }`, importing `packages/dev-seed/src/templates/load.ts` by absolute path (a file outside the repository cannot resolve `@openvaa/dev-seed`). Verified: such a file resolves through the CLI's `resolveTemplate` and yields `portraits: false`, 50 candidates, 50 nominations, 22 questions.
- Settings fields that admit editing (all already in `MINIMAL_BASE_APP_SETTINGS`, used unchanged): `access.contestantApp: true`, `access.underMaintenance: false`, `access.contestantEditing: 'open'`, `contestantApp.servedEntityTypes: { candidate: { registrationModes: ['email', 'code'] } }`. Terms of use and the editor grant are per-account and come from 207-05's `load-accounts create`; the project row and its base settings row from `load-accounts ensure-project`.

## Tasks

| Task | Commits | What |
|---|---|---|
| 1 | `367180276` (red), `b5cc13c8b` (green) | `Template.portraits?: boolean` with TSDoc, strict schema field, `writer.write` option (pass 4 runs unless `false`), `cli/seed.ts` passes `template.portraits` (docblock step 8 updated); README template-shape bullet |
| 2 | `5dd4027c4` (red), `499f26b84` (green) | `templates/load.ts` (`loadTemplate`, `loadServedTemplate`, `LOAD_CANDIDATE_COUNT`, `LOAD_OPINION_QUESTION_COUNT`), registered in `templates/index.ts` and `cli/help.ts`; README section; settings census exception |

## Red runs

Task 1, `yarn workspace @openvaa/dev-seed vitest run tests/writer.test.ts tests/template.test.ts` (3 failed | 53 passed):

```
 ❯ tests/template.test.ts (22 tests | 2 failed)
     × accepts portraits: false and portraits: true
     × rejects a non-boolean portraits with field-path error
 ❯ tests/writer.test.ts (34 tests | 1 failed)
         × uploads nothing when the template turns portraits off
```

Green: `vitest run tests/writer.test.ts tests/template` 11 files, 411 passed.

Task 2, `vitest run tests/templates/load.test.ts`:

```
 FAIL  tests/templates/load.test.ts
Error: Cannot find module '../../src/templates/load'
```

Green: 16 passed.

## Checks

| Check | Result |
|---|---|
| `yarn workspace @openvaa/dev-seed test:unit` | exit 0: 75 files, 1199 passed |
| `yarn workspace @openvaa/dev-seed typecheck` | exit 0 |
| `yarn typecheck:tests` (the E2E caller of the writer) | exit 0 |
| `yarn assert:comment-hygiene` | exit 0, 0 violations |
| eslint on every touched file | exit 0 (the package has pre-existing lint errors in untouched generator files; out of scope) |
| prettier on touched files | clean |
| `git diff --stat 367180276~1 HEAD -- tests/` | empty: `setupFromTemplate` untouched |
| acceptance greps | `portraits?: boolean` in types.ts: 1; `portraits:` in schema.ts: 1; `template.portraits` in seed.ts: 1; `load_` and `portraits: false` in load.ts; `load:` and `'load-served'` in index.ts |

## E2E

No E2E run (phase convention, plan text). The served change is the writer's portrait switch, whose default keeps portraits on; the E2E data setup passes no `portraits` option, so its behaviour is unchanged. Browser proof is **pending 207-02**. Before its covering run, plan 02 records `git diff --stat 499f26b84 HEAD -- <this plan's files_modified>`. Per-project test-count deltas against `209-full-2` (973) plus the phase 206 deltas (1016): **+0 everywhere**, no title changes. Cumulative for phase 207 so far: 207-01 +0, 207-06 +0, 207-03 +0, 207-04 +0.

## Deviations from Plan

1. **[Rule 3 - Blocking] The contestantApp settings census refused `load-served`.** `tests/templates/built-in-templates-contestant-app.test.ts` walks every built-in and requires `app_settings.fixed[0].settings`; `load-served` has none by design, which failed 3 cases. The census now names `WRITES_NO_SETTINGS = new Set(['load-served'])`: those templates are checked to be registered and to state exactly `app_settings: { count: 0 }`, and the registry-wide "checked in every built-in" count still covers all of them. File outside `files_modified`. Commit `499f26b84`.
2. **Schema tests in `tests/template.test.ts`** (the plan's verify glob `tests/template` matches it; `files_modified` did not list it). Commit `367180276`.
3. **README:** a `portraits` bullet in the template-shape reference, a `load` / `load-served` section with the small local variant, and the perm section's "every built-in other than …" list extended. `files_modified` did not list the README.
4. **`LOAD_CANDIDATE_COUNT`** exported beside the plan's `LOAD_OPINION_QUESTION_COUNT`, so tests and the local variant name 5000 once.

## Notes for later plans

- **207-05:** `yarn db:seed --template load --project-id <id>` after `ensure-project`; the summary line shows `portraits: 0`. Candidates' external ids are `load_<generated>`; list them by the `load_` prefix. Question external ids: opinions `load_q_opinion_1` … `load_q_opinion_20`; info long text `load_q_info_biography`, short text `load_q_info_motto`; categories `load_cat_opinion`, `load_cat_info`. For the local small run, the scratch file must import `load.ts` by absolute path (see the README example).
- **207-02:** add the dev-seed files of this plan to the diff-stat record (base `499f26b84`). No E2E project seeds `load`/`load-served`.
- **207-07/08:** the info category is sorted first (`sort_order` 0), the opinion category second.
- LOAD-05 is left unchecked in REQUIREMENTS.md, as 207-01, 06 and 03 left it: the load test itself is measured in 07–09.

## Known Stubs

None.

## Threat Flags

None beyond the plan's register: T-207-07a (`load-served` writes no settings, tested) and T-207-07b (`portraits: false` on both, writer test) are mitigated.

## Self-Check: PASSED

All four commits and both created files exist.
