---
phase: 253-tech-debt-test-hardening-and-close
verified: 2026-12-14T15:21:27Z
status: passed
score: 4/4 success criteria verified
overrides_applied: 0
deferred:
  - truth: "SC1 — e2e/base carries a non-empty external-id prefix (literal)"
    addressed_in: "after the v2.20 restack (ROADMAP phase 253 'Deferred by the branch check')"
    evidence: "v2.20 changes base.ts; the portrait hazard is closed in the writer (7a4242ffc). Accepted deviation per the verification brief."
  - truth: "SC2 — the three no-useless-assignment disables removed (upstream fix shipped)"
    addressed_in: "after the v2.20 restack (ROADMAP phase 253 'Deferred by the branch check')"
    evidence: "Fix is in svelte-eslint-parser 1.10.1; yarn.lock resolves 1.8.1. Four disables remain, each citing eslint-plugin-svelte#1478; todo carries '## Deferred by phase 253 (2026-12-14)'."
  - truth: "SC2 — Phase 176 item 2 (prospective task state) written once"
    addressed_in: "after the v2.20 restack (ROADMAP phase 253 'Deferred by the branch check')"
    evidence: "Split to pending/2026-12-14-prospective-task-state-built-twice.md with '## Why it waits (phase 253, 2026-12-14)'."
---

# Phase 253: Tech Debt, Test Hardening and Milestone Close — Verification Report

**Phase Goal:** The small tech-debt and test-hardening todos are closed, and the milestone closes on a green full run.
**Verified:** 2026-12-14T15:21:27Z
**Status:** passed
**Re-verification:** No — initial verification

Scope checked: phase code `028ff8e93..84a640fce`, plus the conflict resolution in merge `19b74a062` (`tests/scripts/e2e-run.sh`, `yarn.lock`). `git diff 19b74a062 HEAD -- ':!.planning'` is empty, so the run head `bf51269ff` and the current HEAD equal the merge tree outside `.planning/`.

## Goal Achievement

### Observable Truths (ROADMAP success criteria)

| # | Truth | Status | Evidence |
|---|-------|--------|----------|
| 1 | Test hardening: reach proof matches login pathname; `/required/i` made exact; `e2e/base` prefix hazard; anon RLS guard scoped + errors surfaced | VERIFIED (prefix via accepted deviation) | `tests/tests/utils/contestantReachUrl.ts` tests `new URL(url).pathname` only, called from `contestantAxeScan.ts` (`75dcea5f9`), unit-tested in `contestantReachUrl.test.ts`. `expectRequiredBadge` is now a hard `toHaveText('Required')` on the `.sr-only` badge span (`931cccaee`). `writer.ts` filters the portrait selection to `writtenExternalIds(bulkData.candidates)` (`7a4242ffc`), so an empty prefix cannot give portraits to foreign candidates; the literal prefix stays `''` (v2.20 owns `base.ts`). `default-template.integration.test.ts` asserts `error` null on both role-control reads and on the seeded-nominations read, and counts only `get_nominations` rows whose id is a `seed_` nomination of the project (`58060daa6`). |
| 2 | Tech debt: `dataWriter` keeps RPC nullability; 176's twice-written rules once; `no-useless-assignment` disables per upstream status | VERIFIED (two items deferred by the ROADMAP's own branch-check note) | `supabaseDataWriter.ts` destructures `first_name`/`last_name`/`subtype`/`sort_order` at declared types rather than through the untyped cast (`fe6dbe3f7`, red case `deda41596`). 176 items: `closedReasonOf` in `$lib/contestant/tasks/closedReason.ts` used by the entity home and `ContestantNav.svelte` (`d197070ef`); `listedElections` in `$lib/routes/selectionOrder.ts` used by both elections steps (`e3d22eae3`); catalogue reader `catalogue.testUtils.ts` (`07a74ae09`); `chooseConstituencyFirst`/`restoreConstituencyFirst` in `permStateSteps.ts`, imported by both perm fixtures (`773219904`). Item 2 split to a pending todo. Disables: upstream fix exists (1.10.1) but is not installed (lockfile 1.8.1); all four disables cite eslint-plugin-svelte#1478 and the todo records the deferral — consistent with the ROADMAP's "Deferred by the branch check". |
| 3 | Every closed todo in `completed/` with `resolves_phase:`; every put-back todo carries the reason | VERIFIED | Milestone-wide diff `674bfe133^..HEAD -- .planning/todos`: renames/adds into `completed/` carry `resolves_phase` 250 (4), 251 (17), 252 (10), 253 (8) = 39, matching the four SUMMARY ledgers. The one other file new in `completed/`, `2026-08-28-reintroduce-the-local-data-adapter.md`, came from akita's `f12ab7745` via merge `db7eefe31` — not this milestone's closure. Put-back todos spot-checked (13 files): each has a dated heading — e.g. `Checked in phase 250 (2026-12-13)`, `Re-measured (phase 251, 2026-12-13)`, `Deferred by phase 252 (2026-12-14)` ×4, `Why it was split off (phase 252, 2026-12-13)`, `Left pending by phase 253 (2026-12-14)` ×3, `Deferred by phase 253 (2026-12-14)`, `Why it waits (phase 253, 2026-12-14)`. |
| 4 | One complete full E2E run, green, judged against the last full run with summed deltas, on a branch updated onto then-current `akita-ship-wip` | VERIFIED | `git fetch`: `origin/akita-ship-wip` = `cf200e601`; `git merge-base --is-ancestor origin/akita-ship-wip HEAD` true; `19b74a062` is a two-parent merge (`84a640fce`, `cf200e601`). `tests/e2e-runs/253-final`: wrapper-exit 0, exit 0, no `VOID-*` file, `summary.json` `void: null`, worktree-status empty, restore ok (four functions OPTIONS 200), 1034 total / 1034 passed / 0 failed, flaky, skipped, didNotRun; every test exactly one result (own parse of `results.json`). Title multiset (project, file, describes, title): equal to `253-rebased-ref` (also 1034/1034 green, not void); vs `252-final-2` (1033) differs only by `invitation-landing › a mailed link on the confirm page › when the page scripts fail to load, Continue posts the form itself and signs in` = summed delta +1. |

**Score:** 4/4 success criteria verified

### Deferred Items

| # | Item | Addressed In | Evidence |
|---|------|-------------|----------|
| 1 | Literal non-empty `e2e/base` prefix | After v2.20 restack | ROADMAP branch-check note; hazard closed in writer |
| 2 | Remove `no-useless-assignment` disables | After v2.20 restack | parser 1.8.1 installed; todo deferred with dated note |
| 3 | 176 item 2, prospective task state | After v2.20 restack | `pending/2026-12-14-prospective-task-state-built-twice.md` |

### Required Artifacts

| Artifact | Status | Details |
|----------|--------|---------|
| `tests/tests/utils/contestantReachUrl.ts` (+test) | VERIFIED | wired into `contestantAxeScan.ts` |
| `tests/tests/fixtures/contestant/contestantProfilePage.fixture.ts` | VERIFIED | hard exact assertion |
| `packages/dev-seed/src/writer.ts` | VERIFIED | written-set filter wired into pass 4 |
| `packages/dev-seed/tests/integration/default-template.integration.test.ts` | VERIFIED | scoped counts, errors asserted |
| `apps/frontend/src/lib/api/adapters/supabase/dataWriter/supabaseDataWriter.ts` | VERIFIED | nullable columns typed |
| `apps/frontend/src/lib/contestant/tasks/closedReason.ts` | VERIFIED | exported, two callers |
| `apps/frontend/src/lib/routes/selectionOrder.ts` (`listedElections`) | VERIFIED | two callers |
| `apps/frontend/src/lib/i18n/tests/catalogue.testUtils.ts` | VERIFIED | used by `entityDescriptor.test.ts` |
| `tests/tests/utils/permStateSteps.ts` | VERIFIED | imported by both perm fixtures |
| `apps/supabase/package.json` `lint` script | VERIFIED | `@openvaa/supabase:lint` runs inside `yarn lint:check` |

### Key Link Verification

| From | To | Status |
|------|----|--------|
| `contestantAxeScan.assertContestantReach` | `isInsideContestantApp` / `isContestantLogin` | WIRED |
| `Writer.write` pass 4 | `uploadPortraits(prefix, writtenExternalIds(...))` | WIRED |
| Entity home + `ContestantNav.svelte` | `closedReasonOf` | WIRED |
| root `lint:check` (`turbo run lint`) | `@openvaa/supabase#lint` | WIRED (seen in lint log) |

### Behavioral Spot-Checks (re-run by verifier at HEAD 340977474)

| Command | Result | Status |
|---------|--------|--------|
| `yarn test:unit:tests` | 29 files, 593 passed | PASS |
| `yarn workspace @openvaa/dev-seed test:unit` | 82 files, 1365 passed | PASS |
| `yarn workspace @openvaa/supabase lint` | exit 0 | PASS |
| `yarn workspace @openvaa/supabase test:unit` | 43 files, 1797 passed | PASS |
| `yarn lint:check` | exit 0 | PASS |
| `yarn dedupe --check` | exit 0 | PASS |
| `bash -n tests/scripts/e2e-run.sh`; no conflict markers in `yarn.lock` | clean | PASS |

E2E not re-run (per brief); judged from the run directories' `summary.json`, `results.json`, `wrapper-exit`, `restore.txt`, `worktree-status.txt` and `stdout.log`.

### Probe Execution

Not applicable — no probes declared by the phase.

### Anti-Patterns Found

None. No `TBD`/`FIXME`/`XXX` debt markers in phase-touched files (the one `XXXX-XXXX-XXXX` hit in `supabaseAdminClient.ts` is a code-format description). No stubs.

### Notes (info)

- Both 253 full runs took ~61 min vs 49.6 min for `252-final-2`; speed is not a criterion of this phase and the SUMMARY attributes it to the host, measured before the merge.
- The base update is a `--no-ff` merge of akita, not a rebase; the brief accepts a real merge of the then-current tip.

### Human Verification Required

None.

### Gaps Summary

No gaps. Each success criterion is met in the codebase and run artifacts. The three items not done literally are the ones the ROADMAP's phase-253 "Deferred by the branch check" note already defers to after the v2.20 restack, and each has a pending todo with a dated reason.

---

_Verified: 2026-12-14T15:21:27Z_
_Verifier: Claude (gsd-verifier)_
