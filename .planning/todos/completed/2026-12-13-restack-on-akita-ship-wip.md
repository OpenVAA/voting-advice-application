---
created: 2026-12-13
title: Restack feat/admin-content-editing on akita-ship-wip, then the deferred retro-review fixes
area: workstream admin-content (v2.21)
when: after Wave B closes (Phases 241 and 244 complete with 241-full and 244-full green), before Phase 245 executes
source: operator decision relayed by the akita review-fix session (session_011oCVHYEx5HhUR4MfpVzPK2), 2026-12-13
resolved: 2026-12-18 at the close of milestone v2.21 (workstream `admin-content`, archived in .planning/milestones/v2.21-ROADMAP.md). The restack was done on 2026-12-13 (merge 0b56b57c9, restack-full 1044/1044) and redone on akita-ship-wip 77965c408 on 2026-12-17; deferred fixes 1-7 landed on this branch in 1b197aa66 (CMP-1, DSG-2, I18N-2, XC-55, CP-1, jobInfo types) and 1ad69b189 (RTE-1, I18N-6); item 8 needed nothing. The full run on the restacked tree is 248-gaps-full-4, 1169/1169.
---

## Status

The restack is done (2026-12-13): merge commit `0b56b57c9` of `42560169a` into `2837d4457`, renumbering and the
semantic checks below applied, every gate green and the full E2E run `restack-full` 1044/1044 against an expected
1044. See `.planning/workstreams/admin-content/restack/RESTACK.md`. The deferred fixes below were applied later (see `resolved:`).

## Base

`origin/akita-ship-wip` at `42560169a` or later (fully gated, full E2E `review-fix-akita-full` 1029/1029).
Merge base with this branch: `146c14b1d`; at the time of writing akita is 396 commits ahead, this branch 137.
Do not merge or rebase mid-phase.

## Renumbering at the restack (the akita session's "no clash" was wrong)

akita holds `00026_feedback_limit_on_access_throttle`, `00027_contestant_production_review`,
`00028_preference_order_questions` (this branch's `00026`, renamed byte-identically), `00029_ranking_choice_id_blank_trimmed`,
`00030_category_type_info_or_opinion`, `00031_admin_jobs_job_store` and `00032_merge_question_custom_data_locale`.

| This branch | After restack |
|---|---|
| `00026_preference_order_questions.sql` | dropped, it is akita's `00028` |
| `00027_question_drafts.sql` | `00033_question_drafts.sql` |
| `00028_question_integrity_guards.sql` | `00034_question_integrity_guards.sql` |
| `00029_bulk_import_question_scope_links.sql` | `00035_bulk_import_question_scope_links.sql` |
| pgTAP `78-question-drafts` | `80-…` (akita has `78-category-type`, `79-admin-job-store`) |
| pgTAP `79-question-integrity-guards` | `81-…` |
| pgTAP `80-bulk-import-question-scope-links` | `82-…` |

`OV012` is free on akita. Update `migrations.manifest.json`, regenerate `packages/supabase-types`, re-run
`assert-migrations-frozen`, the full pgTAP suite and `yarn db:lint:sql`; re-check skill listings and planning
references to the numbers.

## Semantic collisions to check at the restack

- akita `00030` drops category type `default` (enum is now `info | opinion`, NOT NULL, default `opinion`).
  The interchange format v1 (`INTERCHANGE_CATEGORY_TYPES = ['info', 'opinion', 'default']`), its fixture,
  its round-trip tests and dev-seed parity must drop `default`; 242's drafts and 243's guards must be checked
  against the new enum.
- akita `00031` replaces the job store (`liveJob.ts`, `admin_jobs` as the store); 241-07's JobDetails/FeatureJobs
  edits meet akita's keyed `JobMessage` and restyled controller widgets.
- akita `00032` `merge_question_custom_data_locale` must stay unchecked by 243's `enforce_row_version`
  (it must not name `updated_at`); akita pins it in pgTAP.
- Signicat and the PKCE callback path are removed on akita (Idura only, `AuthorizeResult.state` required).

## Deferred fixes, on top of the restacked base

Who applies them: the akita review-fix session offered to; tell it when the base is in.

1. CMP-1: move ProgressBar, InfoMessages, WarningMessages (+ `.type.ts`) to `lib/admin/components/jobs/`, export
   from its `index.ts`, fix the JobDetails import, delete `lib/components/controller` and its generated docs pages,
   spread restProps through `concatClass`; must pass `assert-admin-kit-markup`.
2. I18N-2 remainder: the abort `reason` template in `JobDetails.handleAbortJob` becomes a keyed message.
3. XC-55 remainder: `LanguageSelector name="language"` on `argument-condensation/+page.svelte`.
4. DSG-2 remainder: theme spacing in JobDetails.
5. CP-1 remainder: `getUUID()` → `$props.id()` in question-info and argument-condensation; delete `getUUID`.
6. RTE-1 / I18N-6 remainders: FeatureJobs/WithPolling usage examples name `ADMIN_FEATURE.FactorAnalysis`; sweep
   factor-analysis leftovers.
7. Rename `jobStore.type.ts` (e.g. `jobInfo.type.ts`) once nothing imports the old name.
8. I18N-1 is complete across both branches (title stays "Jobs Monitoring").

Then one full E2E run on the restacked tree, judged against akita's `review-fix-akita-full` (1029) plus this
branch's summed deltas.
