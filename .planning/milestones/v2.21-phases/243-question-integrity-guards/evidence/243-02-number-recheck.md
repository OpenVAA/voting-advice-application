# 243-02 migration-number and refusal-code re-check

Checked 2026-12-13T10:05Z from `/home/user/wt-243` after
`git fetch origin feat/voter-production-readiness feat/v2.18-contestant-production feat/admin-content-editing`
(the fetch was allowed and succeeded; every ref below is freshly fetched).

Phase 243 holds migration `00028_question_integrity_guards.sql`, pgTAP file
`79-question-integrity-guards.test.sql` and refusal code `OV012`.

## Refs

| Ref | Commit | Last migrations (`git ls-tree --name-only <ref> apps/supabase/supabase/migrations/ \| tail -3`) | pgTAP files numbered 79+ | `OV0nn` in `schema/` |
|---|---|---|---|---|
| `origin/feat/voter-production-readiness` (v2.20) | `91aabba8c` | `00024_own_nomination_not_placeholder`, `00025_name_request_clear_short_name`, `00026_preference_order_questions` | none (highest `77-question-choice-ids-unique`) | `OV001`–`OV010` |
| `origin/feat/v2.18-contestant-production` (v2.18) | `c70cfd001` | `00025_name_request_clear_short_name`, `00026_feedback_limit_on_access_throttle`, `00027_contestant_production_review` | none (highest `75-name-request-clear-short-name`) | `OV001`–`OV010` |
| this branch, `HEAD` of `wt/243` | `eab996fed` | `00026_preference_order_questions`, `00027_question_drafts`, `00028_question_integrity_guards` | `79-question-integrity-guards` | `OV001`–`OV012` |
| `origin/feat/admin-content-editing` | `eab996fed` (same as HEAD) | as HEAD | as HEAD | as HEAD |

`migrations.manifest.json` on HEAD ends `00026_preference_order_questions.sql`,
`00027_question_drafts.sql`, `00028_question_integrity_guards.sql`; no `00029` entry exists on this branch
or on origin yet, so the `00028`-before-`00029` order has nothing to check against.

## Phase 244 on this branch at the time of the check

Read-only from `/home/user/wt-244` (branch `wt/244`, HEAD `45f54bae0`, one commit not yet on origin):

- committed: `80-bulk-import-question-scope-links.test.sql` (pgTAP `80`); its last committed migration is
  still 243's `00028`;
- in its working tree, uncommitted: `00029_bulk_import_question_scope_links.sql` and a manifest change;
- `OV0nn` in its `schema/`: up to `OV012` (243's); no `OV013` yet.

Phase 244's numbers (`00029`, `80`, and `OV013` if it adds one) equal none of 243's (`00028`, `79`,
`OV012`). No same-branch clash.

## Verdicts

| Number | v2.20 (`91aabba8c`) | v2.18 (`c70cfd001`) | this branch beside 244 |
|---|---|---|---|
| migration `00028` | free (last is `00026`) | free (last is `00027`) | 243's only; 244 takes `00029` |
| pgTAP `79` | free (highest `77`) | free (highest `75`) | 243's only; 244 takes `80` |
| refusal `OV012` | free (highest `OV010`) | free (highest `OV010`) | 243's only |

Carried, not caused here: v2.18's `00026_feedback_limit_on_access_throttle` and
`00027_contestant_production_review` already collide with this branch's `00026` / `00027` (the
collision STATE.md records); v2.20's `00026_preference_order_questions` is the same migration as this
branch's. Renumbering happens at merge, in wave order, per the roadmap: whichever branch lands second
renumbers its colliding migrations to the next free versions after the first's last (with 244's
`00029`, v2.18's two would become `00030` and later if v2.18 lands after this branch). Nothing of 243's
needs renumbering. Phase 248 re-checks after the last rebase.

## Fixtures unchanged

```
$ git log --format=%h --name-only --grep='(243-0' 146c14b1d..HEAD -- tests/tests tests/playwright.config.ts packages/dev-seed/src/templates
(no output; exit 0)
```

No 243 commit (`f51a321c1`, `7d66f39eb`, `af563ef6c`, `421caba05`, `eab996fed`) touched an E2E spec,
the Playwright config or a dev-seed template.
