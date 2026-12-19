# 246-18 — Migration, pgTAP and SQLSTATE number re-check

Checked 2026-12-15 after `git fetch origin` (all refs fetched), against the hashes `246-15-numbers.md` recorded.

Migration: 00037

| Ref | 246-15 hash | Hash now | Highest migration | Carries `00037`? | pgTAP `83` | OV codes | Verdict |
|-----|-------------|----------|-------------------|------------------|------------|----------|---------|
| HEAD | `cb437dddd` | `97d97ddaa` | `00037_question_order_keys.sql` | this phase's | `83-admin-reorder-questions.test.sql` | OV001 … OV013 | moved (246-16/246-17 commits); no file under `apps/supabase` changed since `cb437dddd` — no clash |
| origin/feat/admin-content-editing | `cb437dddd` | `97d97ddaa` | `00037_question_order_keys.sql` | this phase's | as HEAD | OV001 … OV013 | as HEAD — no clash |
| origin/akita-ship-wip | `6896a4cbf` | `04b6fd763` | `00032_merge_question_custom_data_locale.sql` | no | none | OV001 … OV010 | moved; re-checked — no clash |
| origin/feat/voter-production-readiness (v2.20) | `6d773006b` | `167bf03ce` | `00027_public_branding.sql` | no | none | OV001 … OV010 | moved; re-checked — no clash |

- Phase 247: no remote branch carries a `(247-…)` commit since 2026-11-01 and none has a `.planning/workstreams/admin-content/phases/247-*` directory (every remote branch except `ci-evidence/*` searched); no local `247-*` directory either. Phase 247 has appended nothing.
- Every remote branch was also scanned for `00037_*`, a pgTAP `83-*` file and `OV012` (one pass over all refs). Only `origin/feat/admin-content-editing` carries `00037`. One other ref carries a pgTAP `83-*` file and `OV012`; it is outside this check's scope (neither in 246-15's table nor a 247 branch) and recorded below for the operator.
- **Verdict: no clash** for migration `00037`, pgTAP `83` or `OV012` on the checked refs; no renumbering needed.

## Outside the check's scope: `origin/feat/multi-tenant-foundations`

`4a95dcd7c` (2026-12-14, "docs(267): Phase 267 complete …"), forked from this branch at `ee1234fa1` (243-02). It is a separate lineage whose migrations already diverge from this branch's before this phase:

- Its `00027_question_drafts.sql` / `00028_question_integrity_guards.sql` are this branch's `00033_question_drafts.sql` (one line differs) / `00034_question_integrity_guards.sql` (identical); its `00029_tenancy_data_model` … `00032_per_project_settings` occupy numbers this branch uses for other migrations (`00029` … `00032`).
- `OV011` / `OV012` carry the same meanings on both (draft refusal; "stored answers would break"); no meaning clash.
- pgTAP: it has `80` … `89` (`83-audit-scope.test.sql`), where this branch has `83-admin-reorder-questions.test.sql` (phase 245's file, rewritten here); the prefixes collide, the file names do not.
- It has no `00037`. This phase adds no number that branch uses: `00037` is free there, `83` and `OV012` predate this phase (245).

The collision is a cross-workstream merge-order matter from before phase 246 (whichever branch merges second renumbers its migrations after the other's highest and its pgTAP prefixes); it is carried forward as an operator item, not a phase-246 clash.
