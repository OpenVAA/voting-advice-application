# Phase 209 executor brief (read before your plan)

Sequential mode, on the main working tree. Stay on branch `feat/v2.18-contestant-production`: no branch switching, no worktrees, no pushing (the orchestrator pushes).

## Read first
- your PLAN, plus the SUMMARY of every plan already done in this directory, especially their deviations and notes for later plans
- 209-CONTEXT.md, 209-RESEARCH.md, 209-PATTERNS.md, 209-VALIDATION.md, deferred-items.md
- .planning/PROJECT.md, ../../STATE.md, .planning/config.json
- CLAUDE.md, /root/.claude/CLAUDE.md, .agents/code-review-checklist.md, and the project skills your files call for

## Rules
- Run every gsd-sdk query with `--ws contestant-production`. `state.*` commands take flags (`--phase`, `--summary`, `--stopped-at`, …), not positional arguments.
- Run E2E only as `flock "$HOME/.openvaa-e2e-v2.lock" bash -c 'openvaa-stack-up; tests/scripts/e2e-run.sh --run-dir tests/e2e-runs/<name> --no-db-reset --no-watch --project <p>'`. Apply the CLAUDE.md E2E hard rule:
  - make targeted runs only: each new test red then green, plus one targeted green run per affected project after your last code commit;
  - record per-project deltas and title diffs against `208.1-full` (926 tests).
- If `admin-account-flows.spec.ts:161` (open in deferred-items.md) recurs, do not rerun until green. Capture the trace and dev-server log, append them to deferred-items.md, and report it.
- Run pgTAP on a freshly reset database. If the schema changes, also run `db:lint:sql`, `check:schema-equivalence` and the assert scripts. When you regenerate types, do it after the suite has installed the pgTAP helpers.
- Typecheck the Edge Functions with `yarn workspace @openvaa/supabase typecheck`.
- Do not touch the uncommitted `_auto_chain_active` flag in `.planning/config.json`.
- **The operator is away.** Never block on a question. When something needs the operator's judgement:
  - choose the most conservative, easily reversible option and carry on;
  - add an entry to `209-OPERATOR-DECISIONS.md` in this directory: what was decided, the alternatives, why, and how to reverse it;
  - mention it in your report.

## gsd-sdk defects: fix these by hand after each command
- `roadmap.update-plan-progress` overwrites ROADMAP's coverage row for 209. Restore it to exactly `| 209 | D | ADMIN-05, ADMIN-06, ADMIN-08 | 3 |`.
- A decision written as `[Phase ?]` must read `[Phase 209]`.
- Check STATE's `stopped_at` and its plan counter. The done set is the plans that have a SUMMARY.

## Commits
Use conventional commits with the `(209-NN)` scope and the `[db]`/`[package]` tags where they apply. End each message with:
Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
Claude-Session: https://claude.ai/code/session_01SWZj9DgXGFLrovKmecLKUD

## Done means
- all tasks are committed;
- the targeted E2E run is green;
- `209-NN-SUMMARY.md` is committed, with a Self-Check section;
- STATE is updated;
- `gsd-sdk query roadmap.update-plan-progress 209 NN complete --ws contestant-production` has been run and the ROADMAP row fixed afterwards.

## Report
The commits, the checks with their results, the E2E run directory and its deltas, deviations, operator decisions, and notes for later plans.
