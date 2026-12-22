# 246-15 — Final migration, pgTAP and SQLSTATE number check

Checked 2026-12-15 after `git fetch origin feat/admin-content-editing feat/voter-production-readiness akita-ship-wip` and `git fetch origin` (all refs fetched).

Migration: 00037

| Ref | Hash | Highest migration | Carries `00037`? | pgTAP `83` | OV codes | Clash |
|-----|------|-------------------|------------------|------------|----------|-------|
| HEAD | `cb437dddd` | `00037_question_order_keys.sql` | this phase's | `83-admin-reorder-questions.test.sql` (this phase's rewrite of 245's file) | OV001 … OV013 | — |
| origin/feat/admin-content-editing | `cb437dddd` | `00037_question_order_keys.sql` | this phase's | as HEAD | OV001 … OV013 | none |
| origin/akita-ship-wip | `6896a4cbf` | `00032_merge_question_custom_data_locale.sql` | no | none (no `8x` file) | OV001 … OV010 (no OV012) | none |
| origin/feat/voter-production-readiness (v2.20) | `6d773006b` (moved from `161a37952` since 246-01) | `00027_public_branding.sql` | no | none (no `8x` file) | OV001 … OV010 (no OV012) | none |

- Phase 247: no remote branch carries a `(247-…)` commit (every non-`ci-evidence` remote branch's log since 2026-11-01 searched), no `.planning/workstreams/admin-content/phases/247-*` directory exists, and `git log origin/feat/admin-content-editing -- apps/supabase/supabase/migrations` tops out at `37cbcc5e2 feat(246-04) … migration 00037`. Phase 247 has appended nothing; when it does, it appends after `00037` (wave order at merge: this phase merges first and keeps its number).
- OV012 here means "stored answers would break" (`00034_question_integrity_guards.sql`, 245); this phase adds no OV code and gives OV012 no new meaning. No other ref defines OV011–OV013.
- **Verdict: no clash** for migration `00037`, pgTAP `83` or `OV012`; no renumbering needed.

## For phase 247

- The interchange error code `invalid_number` (`packages/app-shared/src/data/interchange/questionInterchangeErrors.ts`) and the table codec `number` (`questionInterchange.schema.ts` / `questionInterchangeTable.ts`), added by 246-03 for fractional `sort_order`, are available to 247's import. 247's import message catalogue owes an `invalid_number` message.
