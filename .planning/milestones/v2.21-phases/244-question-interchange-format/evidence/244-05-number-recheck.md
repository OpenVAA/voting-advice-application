# 244-05 — migration, pgTAP and refusal-code number re-check

Checked 2026-12-13 ~14:30 UTC from `/home/user/wt-244` after
`git fetch origin feat/voter-production-readiness feat/v2.18-contestant-production feat/admin-content-editing akita-ship-wip`
(every fetch accepted; no local fallback ref was used).

## Refs checked

| Ref | Tip | Tip date / subject | Manifest entries | Last migration | Migrations `00028`+ | pgTAP files `79`+ | `OV0nn` codes in `schema/` |
|---|---|---|---|---|---|---|---|
| `origin/feat/voter-production-readiness` (v2.20) | `544e60fef` | 2026-12-13 14:15 `docs(221-02): complete the video data model and settings plan` | 26 | `00026_preference_order_questions.sql` | none | none (highest `77-question-choice-ids-unique.test.sql`) | OV001–OV010 |
| `origin/feat/v2.18-contestant-production` (v2.18) | `6c5d6bf6f` | 2026-12-13 11:37 `test: sweep identity-provider leftovers before seeding` | 27 | `00027_contestant_production_review.sql` | none | none (highest `75-name-request-clear-short-name.test.sql`) | OV001–OV010 |
| `origin/akita-ship-wip` (retro-review base) | `bd439c851` | 2026-12-13 11:23 `docs[planning]: add XC-56 (per-request i18n state) to the base re-review` | 29 | `00029_ranking_choice_id_blank_trimmed.sql` | `00028_preference_order_questions.sql`, `00029_ranking_choice_id_blank_trimmed.sql` | none (highest `77-question-choice-ids-unique.test.sql`) | OV001–OV010 |
| this branch, HEAD (`origin/feat/admin-content-editing`) | `fb0166ad1` | 2026-12-13 14:27 `docs(244-05): database and data skills …` | 29 | `00029_bulk_import_question_scope_links.sql` | `00028_question_integrity_guards.sql` (243), `00029_bulk_import_question_scope_links.sql` (244) | `79-question-integrity-guards.test.sql` (243), `80-bulk-import-question-scope-links.test.sql` (244) | OV001–OV012 (OV011 from 242-01 `9618af11d`, OV012 from 243-01 `7d66f39eb`) |

`akita-ship-wip`'s last six manifest entries: `00024_own_nomination_not_placeholder`, `00025_name_request_clear_short_name`,
`00026_feedback_limit_on_access_throttle`, `00027_contestant_production_review`, `00028_preference_order_questions`,
`00029_ranking_choice_id_blank_trimmed` (latest manifest commit `285646137 fix[db]: ask blank_trimmed for a blank choice id`).
Its merge base with this branch is `146c14b1d`, this branch's base. As agreed with that session, the retro-review fix run on
`akita-ship-wip` will add migrations that take `00030` onward at merge.

## Phase 243 on this branch

- `00028_question_integrity_guards.sql` (243-01, `7d66f39eb`) and `79-question-integrity-guards.test.sql` are committed.
- The manifest lists `00028_question_integrity_guards.sql` before `00029_bulk_import_question_scope_links.sql`
  (`yarn assert:migrations-frozen`: "29 migration(s) in the manifest … the frozen migrations match the manifest").
- Commits touching `schema/103-questions.sql` or `migrations/` since `146c14b1d`: `9618af11d` (242-01, `00027`),
  `7d66f39eb` (243-01, `00028`), `2431baf6d` (244-02, `00029`). None from Phase 241.

## Verdicts

| Number | v2.20 (`544e60fef`) | v2.18 (`6c5d6bf6f`) | Phase 243 on this branch | `akita-ship-wip` (`bd439c851`) |
|---|---|---|---|---|
| migration `00029` | free | free | free (243 holds `00028`) | **taken by `00029_ranking_choice_id_blank_trimmed.sql` on `akita-ship-wip`; renumber at merge** to the next free number after `akita-ship-wip`'s last migration and the retro-review fixes (`00030` onward), i.e. after them, together with this branch's `00027` and `00028`, in order |
| pgTAP `80` | free | free | free (243 holds `79`) | free |
| new `OV` code | none added by 244 | — | — | — |

- **No new OV code:** `git grep -c "OV013" HEAD -- apps/supabase/supabase/schema` prints nothing (exit 1), and
  `git log --grep='(244-0' -G 'OV0[0-9][0-9]' 146c14b1d..HEAD -- apps/supabase/supabase/schema` lists no commit.
- **Recorded, not changed:** `akita-ship-wip` also holds `00027_contestant_production_review.sql` and
  `00028_preference_order_questions.sql`, which collide with this branch's `00027_question_drafts.sql` (242, the known v2.18
  `00027` collision in STATE.md) and `00028_question_integrity_guards.sql` (243). At merge onto `akita-ship-wip`, this branch's
  `00027`–`00029` move, in order, behind its last migration and the retro-review fixes. Phase 248 (CLOSE-04) re-checks the
  numbers after the last rebase.

## Forbidden-key re-check

Done at HEAD `fb0166ad1`, after `git pull --rebase origin feat/admin-content-editing` (Phase 243 complete on the branch,
Phase 241's commits through 241-08 pulled).

Columns from the `Row` types of `packages/supabase-types/src/database.ts` on HEAD (alphabetical, as generated):

- `question_categories` (19): `category_type color constituency_ids created_at custom_data draft election_ids election_rounds entity_type external_id id image info name project_id short_name sort_order subtype updated_at`
- `questions` (24): `allow_open category_id choices color constituency_ids created_at custom_data draft election_ids election_rounds entity_type external_id id image info name project_id required settings short_name sort_order subtype type updated_at`

Columns from `apps/supabase/supabase/schema/103-questions.sql` on HEAD (table order): `question_categories`: `id project_id name
short_name info color image sort_order subtype custom_data created_at updated_at category_type election_ids election_rounds
constituency_ids entity_type external_id draft`; `questions`: `id project_id name short_name info color image sort_order subtype
custom_data created_at updated_at type category_id choices settings election_ids election_rounds constituency_ids entity_type
allow_open required external_id draft`. The same sets as the `Row` types.

Columns at 244-01 (its first commit `9ad6c80c0`, same command on that commit's `database.ts`): identical lists for both tables.

**Diff since 244-01: none.** Phase 243's `7d66f39eb` touched `103-questions.sql` with functions and triggers only
(`validate_question_category_project`, `enforce_row_version`, …) and `database.ts` with function signatures only. Its
concurrency guard is the `enforce_row_version` trigger on `updated_at` (OV007 on a stale value), and `updated_at` is in
`INTERCHANGE_FORBIDDEN_KEYS` on HEAD (`['id', 'project_id', 'created_at', 'updated_at', 'category_id', 'election_ids',
'constituency_ids', 'image']`).

**Verdict: no new column.** `INTERCHANGE_FORBIDDEN_KEYS` covers every database-owned and concurrency column on HEAD; the
two app-shared files are unchanged and no fix commit was needed.

## Fixture check

`git log --format=%h --name-only --grep='(244-0' 146c14b1d..HEAD -- tests/tests tests/playwright.config.ts packages/dev-seed/src/templates`
printed nothing (0 lines): no commit of this phase touched an E2E spec, the Playwright config or a built-in dev-seed template.

## Re-fetch after the full run (correction, 2026-12-13 ~15:30 UTC)

The first `git fetch origin … akita-ship-wip` wrote `FETCH_HEAD` but left the remote-tracking ref
`origin/akita-ship-wip` at a stale `bd439c851`, so the `akita-ship-wip` row above describes that older tip. A second fetch
(`git fetch origin akita-ship-wip feat/voter-production-readiness feat/v2.18-contestant-production`) updated the refs:

| Ref | Tip | Manifest entries | Migrations `00026`+ | pgTAP files `78`+ | `OV0nn` codes |
|---|---|---|---|---|---|
| `origin/akita-ship-wip` | `42560169a` (2026-12-13 13:50) | 32 | `00026_feedback_limit_on_access_throttle`, `00027_contestant_production_review`, `00028_preference_order_questions`, `00029_ranking_choice_id_blank_trimmed`, `00030_category_type_info_or_opinion`, `00031_admin_jobs_job_store`, `00032_merge_question_custom_data_locale` | `78-category-type.test.sql`, `79-admin-job-store.test.sql` | OV001–OV010 |
| `origin/feat/voter-production-readiness` | `1c33f31aa` (2026-12-13 15:23) | 26 | `00026_preference_order_questions` | none | OV001–OV010 |
| `origin/feat/v2.18-contestant-production` | `6c5d6bf6f` (unchanged) | 27 | `00026_feedback_limit_on_access_throttle`, `00027_contestant_production_review` | none | OV001–OV010 |

Corrected verdicts for `akita-ship-wip`: migration `00029` **taken** (`00029_ranking_choice_id_blank_trimmed.sql`), as are
`00027` and `00028`; pgTAP `80` free there, but this branch's `78` and `79` are taken by akita's `78-category-type` and
`79-admin-job-store`. No new OV code on any ref (`OV011` and `OV012` exist only on this branch). The v2.20 and v2.18 verdicts
are unchanged (`00029` and `80` free on both).

The renumbering is now set in `.planning/todos/pending/2026-12-13-restack-on-akita-ship-wip.md` (pulled during this plan,
`872da96a8`): at the restack after Wave B, `00027`–`00029` become `00033`–`00035` and pgTAP `78`–`80` become `80`–`82`. That
note also names a semantic collision for this phase's format: akita's `00030` drops category type `default`, so
`INTERCHANGE_CATEGORY_TYPES` (`['info', 'opinion', 'default']`), its fixture, round-trip tests and dev-seed parity must drop
`default` at the restack (the dev-seed type-parity test fails until they do). Recorded, not changed here.
