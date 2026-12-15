# 247-01: migration, pgTAP and SQLSTATE number check

Checked 2026-12-15 after `git fetch origin feat/admin-content-editing akita-ship-wip feat/voter-production-readiness feat/multi-tenant-foundations` (every ref present; `feat/multi-tenant-foundations` force-updated `4a95dcd7c` -> `68e4de9e2`). Gathered with `git ls-tree --name-only <ref> apps/supabase/supabase/migrations/` and `.../tests/database/`, and `git grep -h -o "OV0[0-9][0-9]" <ref> -- apps/supabase apps/frontend/src | sort -u`.

Migration: 00039
pgTAP: 84

| Ref | Hash | Highest migration | Highest pgTAP | Has `00039_*`? | Has `84-*`? | OV codes |
|-----|------|-------------------|---------------|----------------|-------------|----------|
| HEAD | `76ac620e0` | `00038_question_order_keys_finite.sql` | `83-admin-reorder-questions.test.sql` | no | no | OV001 … OV013 |
| origin/feat/admin-content-editing | `76ac620e0` | as HEAD | as HEAD | no | no | OV001 … OV013 |
| origin/feat/voter-production-readiness (v2.20) | `690a2949a` | `00028_account_mail_branding.sql` | `78-account-mail-branding.test.sql` | no | no | OV001 … OV010 |
| origin/feat/multi-tenant-foundations | `68e4de9e2` | `00041_per_project_settings.sql` | `94-per-project-settings.test.sql` | yes (`00039_feedback_refused_when_archived.sql`) | yes (`84-project-domains.test.sql`) | OV001 … OV013 |
| origin/akita-ship-wip | `7822821c0` | `00032_merge_question_custom_data_locale.sql` | `79-admin-job-store.test.sql` | no | no | OV001 … OV010 |

- `00039` and pgTAP `84` are free on HEAD, on this branch's origin, on v2.20 and on akita. This phase takes them.
- **No new SQLSTATE.** Staleness reuses `OV007`, stored-answer breakage reuses `OV012`. `OV011`/`OV012`/`OV013` carry the same meanings on `feat/multi-tenant-foundations` (they came from this branch).

## `origin/feat/multi-tenant-foundations`: an operator merge-order item

As 246-18 recorded, this ref is a separate lineage whose migration and pgTAP numbers collide with this branch's. It has since been rebased: its merge base with HEAD is now `f297d2c68` (246-18), so it carries this branch's `00033` … `00037` and pgTAP `80` … `83` unchanged, and the old `00029` … `00032` collision 246-18 described is gone. The collision has moved:

- Migrations: it appends `00038_tenancy_data_model`, `00039_feedback_refused_when_archived`, `00040_authority_queue_and_audit`, `00041_per_project_settings`. HEAD already has `00038_question_order_keys_finite.sql` (246's review fix `b8bae6cd5`, after that fork point), so `00038` collides before this phase; this phase's `00039` adds to the same overlap.
- pgTAP: it has `84` … `94` (`84-project-domains.test.sql`); this phase's `84` file shares the prefix, not the file name.

Whichever branch merges second renumbers its migrations after the other's highest and its pgTAP prefixes. This is carried forward as an operator merge-order item, as in 246-18; it is not a renumbering this phase makes. 247-16 re-checks the four refs.
