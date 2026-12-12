---
phase: 209-admin-nomination-review-and-party-confirmation
plan: 16
subsystem: docs
tags: [docs, skills, e2e, full-run, pgtap, validation]
requires:
  - phase: 209-01..209-15
    provides: the schema, RPCs, mail, Admin App screens, contestant notices and the admin-nomination-review E2E project
provides:
  - "Developer guide: Pending tasks, Nominations panel and Name-change requests sections of the Admin App page"
  - "Publishers' Guide: Reviewing parties and nominations in the Admin App"
  - "tests/README: the admin-nomination-review project (inventory row, section, scans)"
  - "database skill: item 12 (contestant_requests, review RPCs, OV008-OV010, audit actions, pgTAP 71-73), schema reference table and function rows, RLS map rows"
  - "components skill: AdminTable, EntityProfileFields, NameChangeRequest, NominationsPanel, createEntityNotices"
  - "The phase's full run tests/e2e-runs/209-full: 973/973 green, reconciled against 208.1-full"
affects: [210]
tech-stack:
  added: []
  patterns: []
key-files:
  created:
    - .planning/workstreams/contestant-production/phases/209-admin-nomination-review-and-party-confirmation/evidence/209-16-full-run.md
  modified:
    - apps/docs/src/routes/(content)/developers-guide/admin-app/+page.md
    - apps/docs/src/routes/(content)/publishers-guide/data-collection/data-from-final-election-lists/+page.md
    - tests/README.md
    - .claude/skills/database/SKILL.md
    - .claude/skills/database/schema-reference.md
    - .claude/skills/database/rls-policy-map.md
    - .claude/skills/components/SKILL.md
    - .planning/workstreams/contestant-production/phases/209-admin-nomination-review-and-party-confirmation/209-VALIDATION.md
key-decisions:
  - "fillNameRequest keeps its unbounded click: a visibility bound would shorten the button's allowance under load in the gating plan"
  - "The Pending tasks search placeholder's promise of a constituency search is deferred, not fixed, in a docs-only plan; the docs describe the search as it behaves"
requirements-completed: [ADMIN-05, ADMIN-06, ADMIN-08]  # proven by the full run; REQUIREMENTS.md is marked at phase completion
duration: ~1.6h
completed: 2026-12-05
---

# Phase 209 Plan 16: Docs, skills and the phase's full run Summary

**The admin review tools are documented for developers, publishers, test authors and agents, and the phase is green on one tree: the full E2E suite `tests/e2e-runs/209-full` passed 973 of 973 (wrapper exit 0, non-void, 0 failed / flaky / skipped / did not run), exactly `208.1-full`'s 926 plus `admin-nomination-review`'s 47; pgTAP on a reset database passed 81 files and 3774 tests; `yarn test:unit`, lint, format and every listed assert passed.**

## Performance

- **Started:** 2026-12-05T06:40Z (approx.)
- **Completed:** 2026-12-05T08:20Z
- **Tasks:** 2 of 2
- **Files:** 1 created, 8 modified (plus the operator decisions and deferred items)

## Accomplishments

- **Developer guide** (`developers-guide/admin-app`):
  - **Pending tasks:** the five kinds, the grouping key, the filters and the search, what Accept does (link, create, ambiguous), the single-row and bulk actions, the parent-required rule (`OV008`), that resolving does not confirm, the outcomes, the in-app notices and the mail, and the audit actions.
  - **Nominations panel:** what it lists, who writes, Edit nominations through act-as, confirmation kept by an admin's edit, conflicts and the audit.
  - **Name-change requests:** when one is offered (`OV009` otherwise), one pending per entity, approve and reject, the outcome, and act-as read-only.
  - The intro and the home-page line name Pending tasks.
- **Publishers' Guide** (final election lists): "Reviewing parties and nominations in the Admin App", in a publisher's terms, with no permission ids, RPC names or planning ids.
- **`tests/README.md`:** an inventory row, a section on the project (reserved rows, isolation, personas, hooks, conflicts and redraws, mail) and the list of its 14 scan pairs (28 scans).
- **Database skill:**
  - `SKILL.md` item 12 covers the table, the name key, the contestant's RPCs, the panel read, `admin_nomination_actions`, the audit actions, the queue, the claim and pgTAP 71 to 73.
  - The refusal-code paragraph gains `OV008`, `OV009` and `OV010`.
  - The pgTAP census is re-measured: 81 files, 80 with plans summing to 3765, `07` `plan (50)`.
- **Schema reference:** the `contestant_requests` table, two trigger rows, the audit CHECK's eight new actions and a function table of 14 rows.
- **RLS map:** now 111 policies (96 in `public`, measured), with a `contestant_requests` row, an authority section for the review functions and three assertion rows.
- **Components skill:** a section on `AdminTable`, `EntityProfileFields`, `NameChangeRequest`, `NominationsPanel` with its three actions' contract, and `createEntityNotices` / `parentNoticeOf` / `parentNoticeSentence`.
- **The full run and its reconciliation:** see `evidence/209-16-full-run.md`. `209-VALIDATION.md`: every row is green, Wave 0 and the sign-off are ticked, `nyquist_compliant: true`, `wave_0_complete: true`.

## Task Commits

1. **Task 1:** `5e0c06427` docs(209-16): document Pending tasks, the Nominations panel and name-change requests
2. **Decisions log:** `2274c97d6` docs(209-16): log the plan's operator decisions and the search placeholder deferral (this was the run's HEAD)
3. **Task 2:** `d7584ab07` docs(209-16): record the phase's full run, 973/973 green, and fill the validation map

## Checks

- **Task 1 acceptance:**
  - "pending tasks" appears 6 times in the developer guide and 5 times in the Publishers' Guide.
  - `admin_nomination_actions` appears 3 times in the schema reference, `contestant_requests` 4 times in the RLS map and `AdminTable` twice in the components skill.
  - Planning ids (`D-NN`, `209-NN`) appear 0 times on both docs pages, and `admin_` / `nomination.confirm` 0 times on the Publishers' Guide.
  - `yarn format:check` exit 0, `validate:links` 0 findings and docs unit tests 48/48.
  - `audit-skill-links.sh` adds no new dangling citation. `nomination.merge` carries a `skill-link-allow` marker, as the existing dotted audit-action names are flagged too.
- **Database:** under the lock, `openvaa-stack-up`, `yarn db:reset` (exit 0) and `209-db-check.sh` (exit 0). Migrations `00001` to `00023` applied. `test:db` PASS with Files=81 and Tests=3774. `db:lint:sql` gave 0 errors and the 3 existing warnings. `check:schema-equivalence` was EQUAL.
- **Unit and gates:**
  - `yarn build` 0 and `yarn test:unit` 0, with 27/27 tasks, both before and after the run.
  - `TURBO_ENV_MODE=loose yarn lint:check` 0, with 25/25 tasks including the Edge Functions' `deno check`.
  - Each of the nine asserts exited 0 (`e2e-coverage-tags` 973, `migrations-frozen` 23).
- **Full E2E** (`tests/e2e-runs/209-full`, HEAD `2274c97d6`): 973 expected, 0 unexpected, 0 flaky, 0 skipped. Wrapper exit 0, no void marker, preflight 1/0, restore ok, 58.9 min.
  - **Per project against `208.1-full`:** `admin-nomination-review` 0 → 47 (+25 from plan 14, +22 from plan 15). Every other one of the 136 projects is unchanged.
  - **Titles:** 47 added, all in that project and the same 47 as `209-15-admin-nomination-review`. None removed or renamed.
  - **Other phases:** none merged since `a4569c417`.
- **`admin-account-flows.spec.ts:161`** passed in this run. The deferred entry stays open, because its root cause was never found.

## Deviations from Plan

None in what was built.

- **The command form:** the database step ran as `openvaa-stack-up; yarn db:reset; 209-db-check; test:db` under `flock`, then the full run was made under a second `flock` with `openvaa-stack-up` first, as the brief requires. These are the commands the plan names, run in two lock sessions.
- **One correction to the docs** came from reading the code. The search placeholder says the queue searches constituencies, which it does not. The docs describe the actual behaviour, and the mismatch is logged in `deferred-items.md`.

## Operator decisions (logged in `209-OPERATOR-DECISIONS.md` § 209-16)

- `fillNameRequest`'s optional visibility bound was not added.
- The search placeholder mismatch is deferred, not fixed.
- The Publishers' Guide names roles, not permissions.

## Notes for the phase close

- Do not tick ADMIN-05, ADMIN-06 and ADMIN-08 in REQUIREMENTS.md here. The orchestrator ticks them at phase close.
- **Open in `deferred-items.md`:**
  - the 209-01 lost Sign-in click (`admin-account-flows.spec.ts:161`), which did not recur here;
  - the Pending tasks search placeholder.
- The next full run's baseline is `209-full`: 973 tests across 137 projects at `2274c97d6`.

## Known Stubs

None.

## Self-Check: PASSED

- FOUND: `evidence/209-16-full-run.md`, `tests/e2e-runs/209-full/results.json` (wrapper-exit 0, no `VOID-host-suspend.txt`)
- FOUND commits `5e0c06427`, `2274c97d6`, `d7584ab07`
- No tracked file was deleted between `5e0c06427~1` and `d7584ab07` (`git diff --diff-filter=D` empty)
