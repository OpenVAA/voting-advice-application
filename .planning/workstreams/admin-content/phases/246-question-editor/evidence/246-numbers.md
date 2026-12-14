# Phase 246 — migration, pgTAP and SQLSTATE number check

Checked 2026-12-14 before any schema work, after `git fetch origin feat/admin-content-editing akita-ship-wip feat/voter-production-readiness` (all three refs fetched; none absent).

| Ref | Hash | Highest migration | Highest pgTAP file | OV codes |
|-----|------|-------------------|--------------------|----------|
| HEAD | `8d9600367` | `00036_admin_reorder_questions.sql` | `83-admin-reorder-questions.test.sql` | OV001 … OV013 |
| origin/feat/admin-content-editing | `8d9600367` | `00036_admin_reorder_questions.sql` | `83-admin-reorder-questions.test.sql` | OV001 … OV013 |
| origin/akita-ship-wip | `6896a4cbf` | `00032_merge_question_custom_data_locale.sql` | `79-admin-job-store.test.sql` | OV001 … OV010 |
| origin/feat/voter-production-readiness | `161a37952` | `00027_public_branding.sql` | `77-question-choice-ids-unique.test.sql` | OV001 … OV010 |

`git log --oneline origin/feat/admin-content-editing -- apps/supabase/supabase/migrations | head -5` tops out at `8fe17012a feat(245-12): admin_reorder_questions … migration 00036`: Phase 247 has not appended a migration on the shared branch.

`00037` is free on every ref.

Migration: 00037

- SQLSTATE: this phase adds no new OV code (OV013 stays the highest).
- pgTAP: this phase rewrites file `83-admin-reorder-questions.test.sql` rather than adding a new file.
- Phase 247 runs in the same wave; if it also appends a migration, the numbers are taken at merge in wave order and re-checked by 246-15.
