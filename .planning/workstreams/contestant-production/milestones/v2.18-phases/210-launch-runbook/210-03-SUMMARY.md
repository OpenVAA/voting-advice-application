---
phase: 210-launch-runbook
plan: 03
subsystem: docs
tags: [docs, runbook, contestant-app, operations, navigation, infra-readme]
status: complete

requires:
  - phase: 210-01
    provides: "infra/scripts/contestant-access.sql and infra/scripts/check-contestant-access.sh, the settings command every step of the runbook calls"
  - phase: 210-02
    provides: "posthog-read.sh --mode exception-count, the PostHog error read of the support section"
provides:
  - "apps/docs/src/routes/(content)/developers-guide/deployment/contestant-app-launch/+page.md: the launch runbook of nuorten-2027 (settings command, before launch, opening, locking, re-opening, closing, maintenance page, rolling back, errors and support, capacity with the fill-in marker, what it does not cover)"
  - "links into it from Operations (top and § Rollback), Deployment, User support and App settings"
  - "infra/README.md § Scripts rows for contestant-access.sql and check-contestant-access.sh, and the posthog-read.sh row naming five questions"
  - "the docs navigation entry at HEAD, committed from the index alone"
affects: [210-05, 210-06, 210-07]

actuals:
  tokens: 11198
  tasks: 3
  commits: 3
plan_head_before: f20d084ee39503a386aa2a649ca9af2a6441f2ea
plan_head_after: ef7b8572e4807988a5d8a938ef2a3c117df4ad18
requirements-addressed: [OPS-04]
requirements-completed: []

tech-stack:
  added: []
  patterns:
    - "a navigation entry committed from a scratch worktree's patch with `git apply --cached` and a pathless commit, leaving another agent's working-tree copy of the file untouched"

key-files:
  created:
    - apps/docs/src/routes/(content)/developers-guide/deployment/contestant-app-launch/+page.md
  modified:
    - apps/docs/src/routes/(content)/developers-guide/deployment/operations/+page.md
    - apps/docs/src/routes/(content)/developers-guide/deployment/+page.md
    - apps/docs/src/routes/(content)/publishers-guide/after-publishing-the-vaa/user-support/+page.md
    - apps/docs/src/routes/(content)/publishers-guide/app-settings/+page.md
    - infra/README.md
    - apps/docs/src/lib/navigation.config.ts (HEAD only, through the index)

key-decisions:
  - "The page's headings follow RESEARCH § The runbook page"
  - "The rehearsal's dated staging observations are not in the page yet: plan 07 adds them from the session's record. The open, lock, re-open and close steps cite the E2E specs that prove their effect"
  - "The checks the todo allows only off production (its checks 2 and 3, the bank sign-in, the shared budget) are described as staging and local checks"
  - "Closing the Contestant App is documented as not refusing a signed-in candidate's write; the page tells the operator to lock editing first (210-03-A)"
  - "Opening runs the registration modes and the editing value before contestantApp=true, so the app opens in its launched state"

patterns-established:
  - "A docs navigation entry in a tree whose navigation.config.ts holds someone else's uncommitted change: generate in a detached scratch worktree at HEAD, strip the generator's `// New` marker, apply the diff with `git apply --cached`, commit without paths"

duration: 10min
completed: 2026-12-08
---

# Phase 210 Plan 03: The Contestant App launch runbook Summary

**One docs page, `developers-guide/deployment/contestant-app-launch`, takes the operator of `nuorten-2027` from closing the bootstrapped app and the read-only pre-launch checks through opening, locking, re-opening and closing, with the settings command's line for every step, the maintenance page's limits, the three rollback layers with their commands, the support tools and error reads, and the capacity section's `<!-- capacity-figure-pending -->` fill-in; four existing pages link to it, the infra README lists its commands, and HEAD's docs navigation lists it.**

## Performance

- **Started:** 2026-12-08T22:30:24Z
- **Completed:** 2026-12-08T22:40Z (host clock)
- **Tasks:** 3 of 3
- **Files:** 1 created, 5 modified, plus the navigation file at HEAD only

## Accomplishments

- The page (302 lines, 14 `**When:**` lines) names the deployment, its domain `https://nuortenvaalikone.openvaa.org`, its branch `deploy/nuorten-2027` and the production project only by the root `infra/envs/nuorten-2027/supabase` of `OpenVAA/deploy-nuortenvaalikone`. Commands that need the project's address use `$PROJECT_URL` and `<project id>` placeholders; no ref, key, address or uuid is written.
- § The settings command: the run form, a four-key table, the output lines with an example set, the exit statuses, when a change reaches whom, `voterApp` against `open_for_voters`, the bootstrapped project's open default, and the notification set in Studio.
- § Before launch: closing the app first (`contestantApp=false`, by hand, outside any checking session), then seven read-only checks on production (probe from an upstream checkout at the deployed commit, the wrong-secret POST to `identity-callback`, `check-deployment-settings.sql`, `default_locale = fi`, the `dynamic.appName` override, the boot-log Logs Insights count, the launch-state read), then the four checks made off production and why.
- § Incident: rolling back: the gh run guard, `terraform output` for the names, `running-image-digest.sh` to record `R`, `aws ecr describe-images` for `P`, the plan gate (exactly the task-definition replacement and the service update), apply, `aws ecs wait services-stable`, `/api/health`, the restore with `R`, the 50-image window, forward-only functions and migrations.
- Task 3's patch, as committed: 4 insertions, 0 deletions, one item `{ title: 'Contestant App launch', route: '/developers-guide/deployment/contestant-app-launch' }` after Operations in the deployment section. The generator had added a `// New` comment above it, removed by hand in the scratch copy before the diff was taken again.

## Task Commits

1. **Task 1: the runbook page** - `9c73a7aef` (docs)
2. **Task 2: links into the runbook, and the infra README rows** - `f45347ff0` (docs)
3. **Task 3: the navigation entry, committed alone from the index** - `ef7b8572e` (docs)

## Plan checks (each command as run; no E2E process: `pgrep -fl 'e2e-run.sh|playwright test'` printed nothing, exit 1)

| Check | Result |
|---|---|
| Task 1 name gate (13 names) | `contestant-access.sql=14`, `running-image-digest.sh=1`, `exception-count=1`, `probe-hosted.mjs=1`, `check-deployment-settings.sql=1`, `candidate-load-check.sh=1`, `identity-callback=3`, `underMaintenance=4`, `nominationsLocked=3`, `/admin/pending-tasks=1`, `deploy/nuorten-2027=3`, `deploy-nuortenvaalikone=3`, `nuortenvaalikone.openvaa.org=4` |
| `capacity-figure-pending` | 1 |
| `[a-z]{20}\.supabase\.co` | 0 |
| `ref_words`, `other_uuids` | 0, 0 |
| `D-[0-9]{2}\|210-0[0-9]` on the page | 0 |
| `^\*\*When:\*\*` | 14 (>= 9) |
| Task 2 greps | Operations 2, Deployment 1, User support 1, App settings 1; `contestant-access.sql` in infra/README.md 2; `check-contestant-access.sh` 3; `five fixed questions` 1; `four fixed questions` 0 |
| `yarn workspace @openvaa/docs validate:links --check` | exit 0 after Task 1 and after Task 2: 0 findings in every class (566 md links, 310 anchors, 640 GitHub links) |
| `node_modules/.bin/prettier --check` (from `apps/docs`) on the five docs pages | exit 0 |
| `node_modules/.bin/prettier --check infra/README.md` | `readme_fmt_exit=0` |
| Task 3 verify | `show_exit=0`, route count in HEAD's navigation 1, `staged_files=0`, `scratch_worktrees=0`; `git show --stat` of `ef7b8572e`: `1 file changed, 4 insertions(+)` |
| Other agents' working tree | `navigation.config.ts` working copy: same `shasum` before and after (`ee6c8254…`); `git diff --stat` identical except that file's line, now `252 insertions(+), 256 deletions(-)` against the new HEAD (the four lines of the entry read as removed); still identical after the docs build |
| `yarn assert:comment-hygiene` | exit 0, 0 violations, 2844 files |
| `yarn workspace @openvaa/docs build` (in the background) | exit 0, `Wrote site to "build"`; the page is in the server output. It builds the working tree, so the navigation it used is the other agents' copy, without the entry |
| E2E | none: no served change (`apps/docs/` and `infra/README.md` only) |

Commits ran no hook: this checkout's `core.hooksPath` is `/dev/null`, so the prettier, link and hygiene checks above are the gates.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 1 - Bug] The closed app's database enforcement was overstated in the plan's inputs**
- **Found during:** Task 1
- **Issue:** the plan and RESEARCH state that the database enforces `contestantApp=false` on the next write. In the schema, `private.project_contestant_app_closed` is called only by `private.invitation_mode_allowed` and `public.identity_provider_entity_types`; no policy reads it (`301-auth-functions.sql`, the comment beside its grant). A signed-in candidate's write is therefore not refused by the switch.
- **Fix:** the page says what the database does (no entity invitation honoured, no identity-provider registration) and tells the operator to lock editing first when closing. Recorded as operator decision 210-03-A.
- **Commit:** `9c73a7aef`

**2. [Rule 2 - Missing critical] Docker's prerequisite lists name the new check**
- **Found during:** Task 2
- **Issue:** `infra/README.md` says Docker is "needed only by" a list of scripts (§ Prerequisites) and names Docker's users above § Scripts; the new `check-contestant-access.sh` row needs Docker, which both lists would contradict.
- **Fix:** `check-contestant-access.sh` added to both sentences.
- **Commit:** `f45347ff0`

**3. Placement of the check's row.** The plan places it "beside the bootstrap check's" row, but § Scripts has no `check-bootstrap.sh` row. It sits directly after the `contestant-access.sql` row, which follows the `check-deployment-settings.sql` row.

**4. Task 3: the page was not copied into the scratch worktree.** The worktree was made at HEAD after Task 1's commit, so it already held the page.

## Operator decisions

- **210-03-A** (appended to `210-OPERATOR-DECISIONS.md`): closing the Contestant App is documented as not refusing a signed-in candidate's write, and the runbook pairs the close with `contestantEditing=locked`. To reverse: a gap round making the contestant-write policies refuse while the app is closed.

## Deferred Issues

None new. The red gates of `deferred-items.md` are unchanged by this plan.

## Notes for later plans

- **For the orchestrator:** the working-tree copy of `apps/docs/src/lib/navigation.config.ts` (the other agents' change) still lacks the entry, so its diff against HEAD now also shows the four lines as removed. A later commit of that copy as it stands would drop the entry; regenerating the file keeps it, because the page exists. Plan 07 re-checks HEAD.
- **210-05/06 (guide, sitting):** the page's anchors are `#the-settings-command`, `#before-launch`, `#closing-the-contestant-app-until-launch-day`, `#checks-on-the-production-project`, `#checks-made-off-production`, `#opening-the-contestant-app`, `#locking-answers`, `#re-opening`, `#closing-the-contestant-app`, `#incident-the-maintenance-page`, `#incident-rolling-back`, `#incident-errors-and-support`, `#capacity`. The sitting's production reads are the page's checks 1 to 7, in that order.
- **210-06 Task 1 / 210-07 (capacity, staging observations):** the marker is the single line `<!-- capacity-figure-pending -->` followed by five list items, each "to be filled from the staging load run" (figure, bound, date, build, peak and assumptions). Replace the marker and the five items together. The open, lock, re-open, close, maintenance and rollback sections hold no dated staging observation yet; add them after their "Expected:" text, in the form of Operations ("On staging, on <date>, …", with a GitHub link to the record).
- **A gap candidate for the operator:** 210-03-A, and 210-Q1's maintenance-page limit, both close with a schema change if the operator wants them.
- OPS-04 is not marked complete here: 210-07 closes it.

## Self-Check: PASSED

- Files: the runbook page, the four linked pages and `infra/README.md`: all FOUND; `git show HEAD:apps/docs/src/lib/navigation.config.ts` lists the route once.
- Commits `9c73a7aef`, `f45347ff0`, `ef7b8572e`: all FOUND as ancestors of HEAD; none deletes a file.
- `git rev-list --count f20d084ee..ef7b8572e` = 3, the `commits:` above.
- Nothing staged; no `nav-210` worktree and no scratch directory left; the other agents' `apps/docs` changes were never staged (`git diff --cached --name-only` checked before each commit).
