---
phase: 274-multi-tenant-sign-off-upgrade-proof-and-docs
plan: 01
subsystem: planning / release records
tags: [sc4, operator-round, rebase-base, migrations, pgtap]
requires: []
provides:
  - "274-OPERATOR-ROUND.md § Answers applied (every item at its ★; no stop)"
  - "the SC4 record at the 2026-12-20 rebuild (base, PR #960, prerequisites, migration / pgTAP / refusal-code tables, v2.20 hand-over)"
affects: [274-02, 274-03, 274-04, 274-05, 274-06, 274-07]
tech-stack:
  added: []
  patterns: []
key-files:
  created:
    - .planning/workstreams/multi-tenant/phases/274-multi-tenant-sign-off-upgrade-proof-and-docs/274-01-SUMMARY.md
  modified:
    - .planning/workstreams/multi-tenant/phases/274-multi-tenant-sign-off-upgrade-proof-and-docs/274-OPERATOR-ROUND.md
decisions:
  - "Every operator-round item stands at its ★; no plan or task changes"
  - "SC4 met at the 2026-12-20 rebuild: base 1fe3f8ec2 unmoved, PR #960 clean, the three prerequisites on the base and in HEAD, only 00038-00046 added"
requirements: [CLOSE-02]
metrics:
  duration: "~10 min"
  completed: 2026-12-21
---

# Phase 274 Plan 01: Operator round and SC4 record Summary

The operator round is read and every item stands at its ★, with no stop. SC4 is recorded from git and the PR API. The base `akita-ship-wip` is still `1fe3f8ec2`. PR #960 is clean and based on it. XC-4, SRV-1 and XC-56 are ancestors of both the base and HEAD. The branch adds only `00038`–`00046` and pgTAP `85`–`99a`. The v2.20 collision (`00033`–`00035` and two function bodies) is handed over.

## Tasks

| Task | Name | Commit | Files |
|---|---|---|---|
| 1 | Operator round answers applied | `725e53eb1` | `274-OPERATOR-ROUND.md` |
| 2 | SC4 record | (this SUMMARY's commit) | `274-01-SUMMARY.md` |

## Operator round

The round was read at tip `5654d8c31` on 2026-12-21. Eight boxes are ticked: the ★ of S1–S8, which covers the locked S1, S2, S5 and S6 and S3, S4, S7 and S8 answered at ★. No other box is ticked, so every open item (D1/Q1, D2/Q3, D3, D4, Q2, Q4–Q8, U1, C1) takes its ★. No stop box is ticked, and every later plan runs as written. Deferred human items: 271-1, 271-2, 271-3, 272-4 and 273-1 are unticked and stay open for 274-07 Task 3 to record. 273-2 is resolved by `35c89b3b5`. 272-1..3 are hosted and stay a Known Gap (S6). The full lines are in `274-OPERATOR-ROUND.md` § Answers applied.

## SC4 record

Read on 2026-12-21 at tip `725e53eb1`, after Task 1's commit. The record and HEAD differ only in `.planning/`. Every command is read-only.

### Base and PR #960

```
$ git fetch origin akita-ship-wip feat/admin-content-editing feat/voter-production-readiness
 * branch                akita-ship-wip -> FETCH_HEAD
 * branch                feat/admin-content-editing -> FETCH_HEAD
 * branch                feat/voter-production-readiness -> FETCH_HEAD
   d262fa148..08d7ec66d  feat/voter-production-readiness -> origin/feat/voter-production-readiness
$ git rev-parse --short origin/akita-ship-wip
1fe3f8ec2
$ git merge-base --is-ancestor origin/akita-ship-wip HEAD
exit 0
$ git rev-list --count origin/akita-ship-wip..HEAD
543
$ gh api repos/OpenVAA/voting-advice-application/pulls/960 --jq '{base:.base.ref, base_sha:.base.sha, head:.head.ref, head_sha:.head.sha, state, draft, mergeable_state}'
{"base":"akita-ship-wip","base_sha":"1fe3f8ec2f4c128b47c0d541e37493fddb80bc36","draft":true,"head":"feat/multi-tenant-foundations","head_sha":"5654d8c31356a5e2105aa55b0aac0fb12b3bd095","mergeable_state":"clean","state":"open"}
$ git ls-remote origin akita-ship-wip feat/multi-tenant-foundations
1fe3f8ec2f4c128b47c0d541e37493fddb80bc36	refs/heads/akita-ship-wip
5654d8c31356a5e2105aa55b0aac0fb12b3bd095	refs/heads/feat/multi-tenant-foundations
```

| Ref | sha | Date | In HEAD | Relation |
|---|---|---|---|---|
| `origin/akita-ship-wip` | `1fe3f8ec2` | 2026-12-19 | yes (ancestor, exit 0) | **the base**, unmoved since the 2026-12-20 rebuild; HEAD is 543 commits ahead |
| `origin/feat/admin-content-editing` (v2.21) | `e2cfc601a` | 2026-12-19 | no (exit 1) | squashed into the base; migrations and pgTAP byte-equal to the base's |
| `origin/feat/voter-production-readiness` (v2.20) | `08d7ec66d` | 2026-12-21 | no (exit 1) | still on its old base `77965c408` (merge-base with akita); moved from the research's `d262fa148` by 6 planning commits (`docs(228)`), no change under `apps/supabase` (`git diff --stat d262fa148 08d7ec66d -- apps/supabase` empty) |
| `origin/main` | `340a20070` | 2026-10-23 | no | akita → main is draft PR #910 |
| PR #960 | head `5654d8c31` | open, draft | — | base `akita-ship-wip` @ `1fe3f8ec2`, `mergeable_state: clean` |

### Prerequisites

```
fc0e10348 2026-12-13 fix: stored settings accept only the values their type allows, one name for organization matching, voterApp and adminApp retired (XC-3, NOM-2, XC-4)
  on base exit 0
  in HEAD exit 0
f12ab7745 2026-12-13 fix(frontend): remove the static-file data mode (SRV-1) and unused Data API utilities (SRV-4)
  on base exit 0
  in HEAD exit 0
5be3ce6cf 2026-12-13 fix(frontend): one localized-value tier in core; the default locale and translation overrides are per request and per project; pre-Paraglide locale helpers removed (CR-2, XC-54, XC-56)
  on base exit 0
  in HEAD exit 0
```

(`git merge-base --is-ancestor <c> origin/akita-ship-wip` and `git merge-base --is-ancestor <c> HEAD`.)

### Migrations and pgTAP over the base

```
$ git diff --name-status origin/akita-ship-wip HEAD -- apps/supabase/supabase/migrations apps/supabase/supabase/tests/database
A  migrations/00038_tenancy_data_model.sql
A  migrations/00039_feedback_refused_when_archived.sql
A  migrations/00040_authority_queue_and_audit.sql
A  migrations/00041_per_project_settings.sql
A  migrations/00042_per_project_locales.sql
A  migrations/00043_mail_names_in_project_locales.sql
A  migrations/00044_project_primary_host.sql
A  migrations/00045_support_tickets.sql
A  migrations/00046_central_admin_recovery.sql
M  tests/database/07-rpc-security.test.sql
M  tests/database/09-column-restrictions.test.sql
M  tests/database/34-feedback-project-guard.test.sql
M  tests/database/38-get-public-app-settings.test.sql
M  tests/database/63-candidate-mail-locale.test.sql
M  tests/database/64-admin-audit-log.test.sql
M  tests/database/66-admin-entity-writes.test.sql
M  tests/database/72-admin-nomination-actions.test.sql
A  tests/database/85-project-domains.test.sql … 99-support-queue.test.sql (15 files)
A  tests/database/99a-central-admin-recovery.test.sql
$ git diff --name-status origin/akita-ship-wip HEAD -- apps/supabase/supabase/migrations | grep -v '^A' | wc -l
0
$ git diff --quiet origin/feat/admin-content-editing origin/akita-ship-wip -- apps/supabase/supabase/migrations
exit 0
$ git diff --quiet origin/feat/admin-content-editing origin/akita-ship-wip -- apps/supabase/supabase/tests/database
exit 0
$ git ls-tree --name-only origin/feat/voter-production-readiness apps/supabase/supabase/migrations/ | tail -5
…/00031_admin_jobs_job_store.sql
…/00032_merge_question_custom_data_locale.sql
…/00033_public_branding.sql
…/00034_account_mail_branding.sql
…/00035_public_posters.sql
$ git merge-base --is-ancestor origin/feat/voter-production-readiness HEAD
exit 1
$ git diff --name-status 77965c408 origin/feat/voter-production-readiness -- apps/supabase/supabase/migrations apps/supabase/supabase/tests/database
A  migrations/00033_public_branding.sql
A  migrations/00034_account_mail_branding.sql
A  migrations/00035_public_posters.sql
M  tests/database/38-get-public-app-settings.test.sql
M  tests/database/63-candidate-mail-locale.test.sql
A  tests/database/78-account-mail-branding.test.sql
```

Files per ref: base 37 migrations / 92 pgTAP; v2.21 37 / 92; v2.20 35 / 88; HEAD 46 / 108.

| Number | Base `1fe3f8ec2` | v2.21 `e2cfc601a` | v2.20 `08d7ec66d` | HEAD |
|---|---|---|---|---|
| `00001`–`00032` | as v2.21 | same | same (shared ancestor `77965c408`) | unchanged |
| `00033` | `question_drafts` | same | **`public_branding`** (collides) | `question_drafts`, unchanged |
| `00034` | `question_integrity_guards` | same | **`account_mail_branding`** (collides) | unchanged |
| `00035` | `bulk_import_question_scope_links` | same | **`public_posters`** (collides) | unchanged |
| `00036` | `question_order_keys` | same | — | unchanged |
| `00037` | `admin_import_questions` | same | — | unchanged |
| `00038`–`00046` | — | — | — | added (tenancy … central admin recovery) |
| pgTAP `78` | `78-category-type` | same | `78-category-type` + **`78-account-mail-branding`** | `78-category-type` |
| pgTAP `80`–`84` | question drafts … admin import | same | — | unchanged |
| pgTAP `85`–`99`, `99a` | — | — | — | added (16 files) |

### Refusal codes

```
$ git grep -ho "OV1[0-9][0-9]" <ref> -- apps/supabase/supabase/migrations | sort -u
HEAD:                    OV101 OV102 OV103 OV104 OV105 OV106 OV107
origin/akita-ship-wip:   (none)
v2.21 e2cfc601a:         (none)
v2.20 08d7ec66d:         (none)
```

### Hand-over: the v2.20 collision (for whichever lands second)

- v2.20's `00033_public_branding`, `00034_account_mail_branding` and `00035_public_posters` share numbers with the base's `00033_question_drafts`, `00034_question_integrity_guards` and `00035_bulk_import_question_scope_links`. Whichever branch lands second renumbers its own migrations after the other's.
- Function bodies both lines re-issue, which must be merged by whichever lands second:
  - `public.get_public_app_settings`: v2.20 `00033:23` and `00035:23`; this branch `00041_per_project_settings.sql:392`.
  - `public.account_access_mail_settings`: v2.20 `00034:21` (`LANGUAGE sql`); this branch `00041:427` and `00042_per_project_locales.sql:201` (`LANGUAGE plpgsql`).
- pgTAP: both lines change `38-get-public-app-settings` and `63-candidate-mail-locale`, so those need a merge. v2.20's new `78-account-mail-branding` shares its number with the base's `78-category-type`. Both files coexist (names differ) and nothing on this branch is affected.
- v2.20 adds no `OV1xx` code, so `OV101`–`OV107` are free of collision.

**SC4 verdict:** met at the 2026-12-20 rebuild. No rebase is due (S1 (a)). 274-07 Task 3 re-runs the base and ancestor checks.

## Findings

1. **v2.20's tip moved** from `d262fa148` (research, CONTEXT) to `08d7ec66d`. The six new commits are planning-only (`docs(228)`) and change nothing under `apps/supabase`, so the collision record is unchanged. 274-07's re-check should expect `08d7ec66d` or later for v2.20. Only the base must not move.
2. **pgTAP changes over the base are not purely additive.** Eight earlier pgTAP files are modified: `07`, `09`, `34`, `38`, `63`, `64`, `66`, `72`. None is renumbered or removed. This is test maintenance for the new behaviour, not a numbering collision, and the plan's verify checks only migrations for non-`A` lines. Migrations are purely additive (0 non-`A` lines). The truth "changes no earlier one" holds for migrations. For pgTAP it holds for numbering only.
3. **Research F7 correction:** measured from its own base `77965c408`, v2.20 changes pgTAP `38` and `63` and adds `78`. It does not change `07-rpc-security`. The research's `07` came from diffing against akita, which carries v2.21's change to `07`.
4. PR #960's head equals the remote branch at `5654d8c31`. The local branch is now ahead by this plan's commits (not pushed, per instructions).

## Handed back to 274-07 (the orchestrator records)

- **STATE.md:126**: replace the base line with "Base: `akita-ship-wip` `1fe3f8ec2` (v2.21 squashed in, 2026-12-20 rebuild); the old base for the next rebase is `1fe3f8ec2`".
- **PROJECT.md:17**: replace the stale "migration collision 00038, 00039, pgTAP 84" note with the current v2.20 collision: v2.20's `00033_public_branding`, `00034_account_mail_branding` and `00035_public_posters` collide by number with the base's `00033`–`00035`. Their `get_public_app_settings` and `account_access_mail_settings` bodies merge with this branch's `00041`/`00042`, and pgTAP `38`/`63` merge too, by whichever lands second.
- The v2.20 ref for the SC4 re-check is `08d7ec66d` (finding 1).

## Deviations from Plan

None in what was done. The record adds three observations the plan did not expect (findings 1–3): v2.20's tip moved, eight earlier pgTAP files are modified, and the research's pgTAP `07` claim is corrected. None of them changes SC4's verdict. No file outside the phase directory was changed.

## Self-Check: PASSED

- `274-OPERATOR-ROUND.md` § Answers applied has a line for every id (Task 1 verify: OK).
- Commit `725e53eb1` exists. The Task 2 verify (base `1fe3f8ec2`, ancestors, migrations only `A`, "SC4 record" in this file, no change outside `.planning`) was run before this commit.
