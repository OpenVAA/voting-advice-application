---
phase: 242-draft-questions-and-categories
verified: 2026-12-13
status: passed
score: 5/5 success criteria, 4/4 requirements
method: inline (no verifier agent available in this session)
---

# Phase 242 Verification

| # | Success criterion | Evidence | Verdict |
|---|---|---|---|
| 1 | Draft flag defaults to published; writers and fixtures unchanged; full run green with no fixture change | `draft boolean NOT NULL DEFAULT false` on both tables (`103-questions.sql`, migration `00027`); 78's defaults + `bulk_import` section; dev-seed `permittedKeys` carries `draft`; fixture query over `146c14b1d..HEAD` empty (`evidence/242-03-v2.20-recheck.md`); `242-full` 1028/1028 (`evidence/242-03-full-run.md`) | PASS |
| 2 | Drafts absent for anon / candidate / organization editor on policies, `get_questions`, Supabase provider, local adapter; pgTAP role matrix; no question with a missing category | `302-rls.sql` four policies, `505-question-rpcs.sql`; 78's six-identity matrix (anon, candidate_a, organization_a, admin_b, editor, admin_a) green, red 41/41 at `00026`; a question in a draft category is hidden with its category (`question_category_is_draft` in both question policies and `get_questions`); local adapter `withoutDrafts` (242-02, red 9/15 → green 15/15, negative control red) | PASS |
| 3 | `project.edit_questions` holder reads drafts through own session; signed-in admin sees exactly the anon question set in the voter app | 78: editor and admin_a read drafts by table; admin-equals-anon section compares `get_questions` sets; negative control dropping the `edit_questions` arm → 4 failures | PASS |
| 4 | Answer to a draft question refused; answers stored before a return to draft survive | `validate_answers_jsonb` raises `OV011` (five `throws_ok` in 78); retention round trip in 78; negative control dropping OV011 → 5 failures | PASS |
| 5 | Checklist line amended in the same change; phase closes on a green full run | `.agents/code-review-checklist.md` Supabase line in `9618af11d`; `242-full` 1028/1028, 0 failed/flaky/skipped/did-not-run, 138 projects equal to `240-full` | PASS |

## Requirements

- MODEL-01 — criterion 1: satisfied.
- MODEL-02 — criterion 2: satisfied.
- MODEL-03 — criterion 3 (voter preview read as the voter app viewed by a signed-in admin, as the roadmap states): satisfied.
- MODEL-04 — criterion 4: satisfied.

## Gates

Full pgTAP 86 files / 3920 tests PASS; `db:lint:sql` 0 errors (two accepted `SAME_PERMISSION_ALLOW` entries, operator decision); `check:schema-equivalence` EQUAL with a red control; `assert:migrations-frozen`, comment hygiene, rpc-nullability, adapter-casts 0; typecheck (loose env) 25/25; frontend and dev-seed unit tests green.

## Open items (not blocking)

- `origin/feat/v2.18-contestant-production` also holds a `00027` migration: renumber `00027_question_drafts.sql` at merge if that branch lands first.
- `yarn typecheck` under turbo's strict env fails `@openvaa/supabase#typecheck` on this host (Deno certificate, `DENO_CERT` stripped); environment-only, passes with `--env-mode=loose` and directly.
- A subset `supabase test db <files>` run fails 07's witness census because fixtures are not mounted; the full suite passes.
