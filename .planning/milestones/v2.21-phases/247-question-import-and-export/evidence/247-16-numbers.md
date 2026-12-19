# 247-16: migration and pgTAP number re-check

Checked 2026-12-16 after `git fetch origin` (which moved `feat/multi-tenant-foundations` `8deda8997` -> `6cdbfd79a` and `feat/voter-production-readiness` `6fd908be0` -> `8a34b0bbe` during the fetch). Gathered with `git ls-tree --name-only <ref> apps/supabase/supabase/migrations/` and `.../tests/database/`.

Migration: 00039
pgTAP: 84

| Ref | 247-01 hash | Hash now | Highest migration | Highest pgTAP | `00039_*` | `84-*` | Verdict |
|-----|-------------|----------|-------------------|---------------|-----------|--------|---------|
| HEAD / origin/feat/admin-content-editing | `76ac620e0` | `8716af8dc` (pre-fix; `6e8653a4b` after the gate fix) | `00039_admin_import_questions.sql` | `84-admin-import-questions.test.sql` | this phase's | this phase's | this phase's own files |
| origin/feat/voter-production-readiness (v2.20) | `690a2949a` | `8a34b0bbe` (moved) | `00028_account_mail_branding.sql` | `78-account-mail-branding.test.sql` | no | no | fresh check: free |
| origin/akita-ship-wip | `7822821c0` | `77965c408` (moved) | `00032_merge_question_custom_data_locale.sql` | `79-admin-job-store.test.sql` | no | no | fresh check: free |
| origin/feat/multi-tenant-foundations | `68e4de9e2` | `6cdbfd79a` (moved) | `00041_per_project_settings.sql` | `94-per-project-settings.test.sql` | **yes** (`00039_feedback_refused_when_archived.sql`) | **yes** (`84-project-domains.test.sql`) | fresh check: collision unchanged in kind |

- No remote branch carries a `(248-…)` commit outside this branch (`git log <ref> --not origin/feat/admin-content-editing | grep '(248-'` empty for every `origin/*` ref).
- `00039` and pgTAP `84` are free on v2.20 and akita.

## `origin/feat/multi-tenant-foundations`: the open operator merge-order item

Its merge base with HEAD is still `f297d2c68` (246-18). It appends `00038_tenancy_data_model`, `00039_feedback_refused_when_archived`, `00040_authority_queue_and_audit`, `00041_per_project_settings` and pgTAP `84` … `94`; this branch has `00038_question_order_keys_finite.sql`, `00039_admin_import_questions.sql` and `84-admin-import-questions.test.sql`. So `00038` and `00039` collide by number (different file names) and pgTAP `84` shares a prefix. SQLSTATE codes on that ref are still `OV001` … `OV013`, the same meanings (this phase added no new code).

This is the same collision 247-01 recorded, not a new one. Per the orchestrator's direction it is recorded, **not renumbered**: whichever branch merges second renumbers its migrations after the other's highest and its pgTAP prefixes. It stays an open operator merge-order item.
