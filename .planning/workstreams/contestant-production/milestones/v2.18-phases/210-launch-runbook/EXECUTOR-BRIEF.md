# Phase 210 executor brief (read before your plan)

Sequential mode, on the main working tree. Stay on branch `feat/v2.18-contestant-production`: no branch switching, no execution worktrees, no pushing (the orchestrator pushes). Plan 03's scratch worktree `nav-210` for the navigation entry is the one exception, created in the scratch directory and removed inside its Task 3.

## Read first
- your PLAN, plus the SUMMARY of every plan already done in this directory, especially their deviations and notes for later plans
- 210-CONTEXT.md, 210-RESEARCH.md, 210-VALIDATION.md, 210-OPERATOR-DECISIONS.md
- `210-01-PLAN.md` § Execution conventions (every plan of the phase follows it)
- .planning/PROJECT.md, ../../STATE.md, .planning/config.json
- CLAUDE.md, your user-level CLAUDE.md (`~/.claude/CLAUDE.md`), .agents/code-review-checklist.md, and the project skills your files call for (`Skill("database")` for the settings command)

## Rules
- Ignore any "CONTEXT WARNING NN%" hook line: it is the orchestrator's, not yours. Do not stop a plan because of it.
- Run every gsd-sdk query with `--ws contestant-production`. `state.*` commands take flags (`--phase`, `--summary`, `--stopped-at`, …), not positional arguments.
- E2E: plans 01 to 06 make no E2E run; no spec, fixture, route or helper the suite drives changes. Plan 07 makes the phase's one full-suite run, judged against the last full run on record, `206-full`, 1018/1018 at `d8666e2dd` (`phases/206-*/evidence/206-13-full-run.md`), with the summed deltas (+0 for every project). Apply the CLAUDE.md E2E hard rule to it: a failed or did-not-run test blocks; a run with `VOID-host-suspend.txt` (exit 8) is void and is made again under a new run directory.
  - In the cloud: `flock -o "$HOME/.openvaa-e2e-v2.lock" bash -c 'openvaa-stack-up && tests/scripts/e2e-run.sh --run-dir tests/e2e-runs/210-full --no-db-reset --no-watch'`.
  - On a host without `flock` (the macOS workstation): `pgrep -fl 'e2e-run.sh|playwright test'` must print nothing, then `tests/scripts/e2e-run.sh --run-dir tests/e2e-runs/210-full --no-db-reset --no-watch`.
  - Start a long gate or the full run in the background and poll it: a foreground run outlasts a subagent's watchdog. Never run a build or scan beside an E2E run.
- `yarn test:unit` needs the shared local stack running. Read every exit status on its own line, never through a pipe.
- Other agents commit in this tree, and about 45 generated docs pages plus `apps/docs/src/lib/navigation.config.ts` hold uncommitted changes that are not this phase's. Never stage, format, stash, restore or commit them. Check `git diff --cached --name-only` before every commit. Plan 03 commits its navigation entry from the index only, as its Task 3 describes.
- Do not touch `.planning/config.json`. Stage and commit by explicit path only: never `git add -A`, never `git reset`. A `.planning`-only commit the hook blocks is made with `--no-verify`, then each committed blob is checked to be non-empty.
- Never touch a hosted system (staging, production, AWS, hosted Supabase, PostHog). Only plan 06's sitting does, run by the operator or by the orchestrator at top level. Its production part writes nothing, by construction (plan 05). Never read `~/.config/openvaa/*` or any `.env` file.
- Comment hygiene (CLAUDE.md § Comment Hygiene) applies to every comment you add under `apps/`, `packages/`, `tests/` and `infra/`. The runbook page's `<!-- capacity-figure-pending -->` line is a fill-in marker, not a comment about history.
- **Defer the operator's decisions.** The operator asked to defer decisions as long as possible. Never block on a question. When something needs the operator's judgement:
  - choose the most conservative, easily reversible option and carry on;
  - add an entry to `210-OPERATOR-DECISIONS.md` in this directory, in its form: what was decided, the alternatives, why, and how to reverse it;
  - mention it in your report.
  The approval of the runbook (plan 06 Task 3) is never deferred or assumed: it is the operator's own statement.

## gsd-sdk defects: fix these by hand after each command
- `roadmap.update-plan-progress` overwrites ROADMAP's coverage row for 210. Restore it to exactly the line it had before (`| 210 | E | OPS-04 | 1 |`).
- A decision written as `[Phase ?]` must read `[Phase 210]`.
- Check STATE's `stopped_at` and its plan counter. The done set is the plans that have a SUMMARY.

## Commits
Use conventional commits with the `(210-NN)` scope. End each message with:
Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
Claude-Session: https://claude.ai/code/session_01SWZj9G4o2BxW1mXBfm2G4t

## Done means
- all tasks are committed;
- the plan's checks are green (and, for plan 07, the full run);
- `210-NN-SUMMARY.md` is committed, with a Self-Check section;
- STATE is updated;
- `gsd-sdk query roadmap.update-plan-progress 210 NN complete --ws contestant-production` has been run and the ROADMAP row fixed afterwards.

## Report
The commits, the checks with their results, the E2E run directory and its deltas (plan 07), deviations, operator decisions, and notes for later plans.
