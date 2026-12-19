# Restack of feat/admin-content-editing on akita-ship-wip (2026-12-13)

- Merged: `origin/akita-ship-wip` at `42560169a` into `feat/admin-content-editing` at `2837d4457`, merge base
  `146c14b1d`, as the merge commit `0b56b57c9` (a merge, not a rebase: the branch is shared). 47 files conflicted;
  the merge commit's message states the conflict policy.
- Follow-up commits: `08899e125` (category type `default` dropped from the interchange format), `19728841d`
  (supabase-types regenerated on a freshly reset 00001-00035 database), `8f5f8c7af` (references to the renumbered
  migrations and pgTAP files), `debf838e5` (`merge_question_custom_data_locale` pinned outside the version guard),
  `08974b3d5` (admin-a11y-scan reads the contestant page's fields through the page object), `13ef83bb0` (copy-link
  refusal in the kit's alert banner), `5c6f6f70b` (the expected E2E run, `E2E-EXPECTED.md`, committed before it).

## Renumbering

| This branch                                | After the restack                                              |
| ------------------------------------------ | -------------------------------------------------------------- |
| `00026_preference_order_questions.sql`     | dropped: akita's `00028`, byte-identical (sha256 `b8dea906…`) |
| `00027_question_drafts.sql`                | `00033_question_drafts.sql`                                    |
| `00028_question_integrity_guards.sql`      | `00034_question_integrity_guards.sql`                          |
| `00029_bulk_import_question_scope_links.sql` | `00035_bulk_import_question_scope_links.sql`                 |
| pgTAP `78-question-drafts`                 | `80-question-drafts`                                           |
| pgTAP `79-question-integrity-guards`       | `81-question-integrity-guards` (plan 36 -> 37)                 |
| pgTAP `80-bulk-import-question-scope-links` | `82-bulk-import-question-scope-links`                         |

`00033` carries one changed comment (its pgTAP file's new number); its manifest hash is updated, as no database has
applied it under that version. `OV012` was free on akita. Applied versions after `yarn db:reset`: `00001` through
`00035`, no gap.

## Gates (head `5c6f6f70b`)

| Gate                                                                   | Result                                                                                           |
| ---------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------ |
| `yarn install --immutable`                                             | ok                                                                                               |
| `yarn build`                                                           | ok                                                                                               |
| `yarn workspace @openvaa/frontend check`                               | 3970 files, 0 errors, 0 warnings                                                                 |
| `yarn typecheck`, `yarn typecheck:tests`                               | ok                                                                                               |
| `yarn lint:check` (incl. admin-kit markup guard, comment hygiene)      | ok; markup guard 95 files, 0 findings                                                            |
| `yarn format:check`                                                    | ok                                                                                               |
| `yarn test:unit` (in a stack hold)                                     | all workspaces green; frontend 12324 passed / 33 skipped, dev-seed 1361, supabase 1794, tests 545, infra 1044 |
| every `assert:*` script in `package.json` (25)                         | all exit 0; migrations frozen: 35 in the manifest                                                |
| `yarn db:reset`, `test:db`, `db:lint:sql`, `check:schema-equivalence`  | ok; pgTAP 90 files, 4039 tests, PASS                                                             |
| `supabaseDataWriter.integration`, `check:shutdown-exit`                | ok                                                                                               |
| full E2E `restack-full`                                                | 1044 passed, 0 failed, 0 flaky, 0 skipped, 0 did not run; wrapper exit 0, not void; 54.3 min |

The full run's title set equals the expectation in `E2E-EXPECTED.md` test for test, per project.
`restack-full.summary.json` and `restack-full.provenance.txt` are the wrapper's evidence, copied from the
gitignored run directory.
