# 248-07: migration and pgTAP number re-check, v2.20 boundary

Checked 2026-12-16 after `git fetch origin` (the fetch moved `feat/multi-tenant-foundations` `8a38eecfa` -> `dc5ec46f8`, `feat/voter-production-readiness` `68ebcd12d` -> `6adf008cd` and `feat/v2.18-contestant-production` `84e8eb8bd` -> `32d94b83e`). Gathered with `git ls-tree --name-only <ref> apps/supabase/supabase/migrations/` and `.../tests/database/`, `git merge-base HEAD <ref>`. No restack ordered (D-01; operator ruling 2026-12-16: run on the current base).

Migration: 00039
pgTAP: 84

| Ref | 248-RESEARCH hash | Hash now | Merge base with HEAD | Highest migration | Highest pgTAP | `00033`–`00039` / pgTAP `80`–`84` there | Verdict |
|-----|-------------------|----------|----------------------|-------------------|---------------|------------------------------------------|---------|
| HEAD / origin/feat/admin-content-editing | — | `933392ab0` | itself | `00039_admin_import_questions.sql` | `84-admin-import-questions.test.sql` | this branch's own files | own |
| origin/feat/voter-production-readiness (v2.20) | `5fa1bc683` | `6adf008cd` (moved, 11 commits; none touches `migrations/`, `tests/database/` or a shared file) | `990f5f4ee` | `00028_account_mail_branding.sql` | `78-account-mail-branding.test.sql` | none | fresh check: free |
| origin/akita-ship-wip | `77965c408` | `77965c408` | `42560169a` | `00032_merge_question_custom_data_locale.sql` | `79-admin-job-store.test.sql` | none | unchanged since 248-RESEARCH: free |
| origin/feat/multi-tenant-foundations | `4fc3bd9a5` | `dc5ec46f8` (moved, 12 commits; none touches `migrations/` or `tests/database/`) | `f297d2c68` (246-18) | `00042_per_project_locales.sql` | `95-project-locales.test.sql` | `00033`–`00037` and pgTAP `80`–`83` are this branch's own files (same names, inherited at 246-18); **`00038_tenancy_data_model`, `00039_feedback_refused_when_archived`, `84-project-domains`** collide by number | fresh check: collision unchanged in kind |
| origin/feat/v2.18-contestant-production | (not in the research table) | `32d94b83e` | `fab013bb7` (248-02) | `00039_admin_import_questions.sql` | `84-admin-import-questions.test.sql` | this branch's own files only (it merged this branch at 248-02); nothing above `00039` / `84` | fresh check: no collision |

- Every remote ref carrying a `(247-` or `(248-` commit was checked: only `origin/feat/admin-content-editing` (this branch) and `origin/feat/v2.18-contestant-production`. Every such commit on the latter is already in HEAD (`git log HEAD..<ref> | grep -E '\((247|248)-'` empty); it is an integration branch that merged this branch at `fab013bb7`.
- Observation (not acted on): `origin/feat/v2.18-contestant-production` carries `84e8eb8bd`, which dates `perm-question-drafts`' election by `SEED_ELECTION_DATE`, a dev-seed anchor that exists only on that branch. On this branch every perm template still names the literal `'2026-06-15'`, so the template is consistent with its siblings here; the change arrives with that integration.
- `00039` and pgTAP `84` are free on v2.20 and akita.

## v2.20 boundary (D-11)

Merge base with v2.20: `990f5f4ee`. "This branch" is measured from the akita restack base `42560169a` (`git diff --stat 42560169a HEAD -- <file>`), because the diff from `990f5f4ee` also contains akita's commits the restack merged.

| File or resource (STATE.md § v2.20 ownership) | Owner | This branch since `42560169a` | v2.20 since `990f5f4ee` |
|---|---|---|---|
| `apps/frontend/src/routes/admin/(protected)/+page.svelte` | v2.20 | 7+/8− : `bc53df3f1` (240, factor-analysis button removed), `b112f359f` (245, Questions card), `379edff65` (248-02, Jobs label from the catalogue) — the recorded exceptions and the planned card | 6+ : `0426f2985` Branding button |
| `apps/frontend/src/lib/layouts/main/Header.svelte` | v2.20 | untouched (empty diff) | 25+/47− (218-01 and later) |
| `apps/frontend/src/lib/layouts/main/Layout.svelte` | v2.20 | untouched (empty diff) | 11+/6− (221-xx video player) |
| `apps/frontend/src/lib/dynamic-components/navigation/admin/AdminNav.svelte` | admin-content | 2+/6− : `bc53df3f1` (240 fixes), `b112f359f` (245 Questions item) | 1+ : `0426f2985` Branding `NavItem` (uncoordinated) |
| `apps/frontend/messages/*/adminApp.common.json` | v2.20 | 42− in 7 files: the `adminApp.common.pager` block akita added, dropped by the restack merge `0b56b57c9` in favour of the kit's own pager keys; no key v2.20 holds is changed (v2.20's file has no `pager` block; nothing in `apps/frontend/src` reads `adminApp.common.pager`) | untouched |
| `app_settings` keys (`packages/app-shared/src/settings/`) | v2.20 | untouched (empty diff) | 26 files, 1940+/200− (branding and others) |
| Migration numbers | first to merge | `00033`–`00039`, pgTAP `80`–`84` | up to `00028`, pgTAP `78`: no collision |

### Observed boundary event: v2.20's Branding item in admin-content's `AdminNav.svelte`

`0426f2985` (`feat(220-10): the branding page, its navigation entry and its Admin home button`, still on v2.20's tip `6adf008cd`) adds `<NavItem href={getRoute.current('AdminAppBranding')} … text={t('adminApp.branding.title')} />` to `AdminNav.svelte`, which STATE.md assigns to admin-content, without coordination. Recommendation at merge: keep both the Questions item (245) and the Branding item; v2.20's diff is one inserted line beside lines this branch also changed (the Jobs label and the removed factor-analysis item), so the merge resolves by hand. Nothing is removed or changed here.

### This branch's front-page exceptions

1. Phase 240 (`bc53df3f1`): the disabled factor-analysis button removed. At rebase take v2.20's file and delete any `AdminAppFactorAnalysis` link.
2. Phase 248-02 (`379edff65`): the Jobs button's `text="Jobs Monitoring"` becomes `text={t('adminApp.jobs.title')}` (English identical). At rebase re-apply the one line if v2.20 still has the literal (its tip still does, beside the new Branding button).

Plus the planned Questions card of Phase 245 (`b112f359f`).

## Multi-tenant-foundations collision (operator merge-order item)

`origin/feat/multi-tenant-foundations` (`dc5ec46f8`, stacked on this branch at `f297d2c68`, 246-18) appends `00038_tenancy_data_model`, `00039_feedback_refused_when_archived`, `00040_authority_queue_and_audit`, `00041_per_project_settings`, `00042_per_project_locales` and pgTAP `84-project-domains` … `95-project-locales`. This branch has `00038_question_order_keys_finite`, `00039_admin_import_questions` and `84-admin-import-questions`. So `00038`, `00039` and pgTAP `84` collide by number (different names); the newer files sit above ours. Same collision as 247-16 recorded, plus `00042` and pgTAP `95` since.

Recommendation: v2.21 merges first; multi-tenant-foundations, stacked on this branch at 246-18, renumbers its `00038…` and pgTAP `84…` after ours; whoever merges second re-checks `unservedLocales: 'drop'` (247-17, export and import check) against per-project locales (`00042_per_project_locales`). No renumber in this phase.
