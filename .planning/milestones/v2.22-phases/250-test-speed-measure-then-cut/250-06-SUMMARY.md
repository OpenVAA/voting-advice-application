---
phase: 250-test-speed-measure-then-cut
plan: 06
subsystem: e2e-harness
tags: [e2e, playwright, scheduling, identity-provider, measurement]
requires: [250-05]
provides:
  - "contestant-identity-provider runs its describes side by side; contestant-identity-provider-matrix runs the two settings-row writers after it, in one worker"
  - "tests/e2e-runs/250-final: the phase's green full run, 2.5 min (Playwright) / 2.6 min (wrapper) faster than 250-baseline"
  - "250-MEASUREMENT.md complete: final run, every candidate's result, storage volume, --vite-debug cost"
affects: [251, 252]
tech-stack:
  added: []
  patterns: ["grep/grepInvert over one named regex to split a spec across two projects"]
key-files:
  created: []
  modified:
    - tests/playwright.config.ts
    - tests/tests/specs/contestant/contestant-identity-provider.spec.ts
    - tests/README.md
    - tests/IDURA-TEST-RUNBOOK.md
    - .planning/workstreams/test-speed-debt/phases/250-test-speed-measure-then-cut/250-MEASUREMENT.md
decisions:
  - "C4 taken on a SAFE per-describe audit: the nine non-matrix describes write no project-wide row, mint every identity and address they touch, and read mail, accounts and entities only by those"
  - "The final run is faster than the baseline by 148 s (Playwright) and 156 s (wrapper wall), in the same --vite-debug posture"
  - "The storage todo is closed as measured: the volume equals storage.objects (182 MB) and did not grow over a full run"
metrics:
  duration: "about 75 min (about 60 min of it E2E over 3 runs)"
  completed: 2026-12-13
requirements-completed: [SC-1, SC-2, SC-3, SC-5]
---

# Phase 250 Plan 06: Identity-provider Split and the Final Full Run Summary

The identity-provider spec now runs its describes side by side over three slots, and the two describes that write the project's settings row run after them in a project of their own. The phase's one full run, `tests/e2e-runs/250-final`, is green (1030/1030, zero unexpected, flaky or did-not-run), holds the baseline's titles exactly, and is 2.5 min faster than `250-baseline` by Playwright's duration (52.9 -> 50.4 min) and 2.6 min by wrapper wall (53.5 -> 50.9 min), in the same `--vite-debug` posture.

## Tasks

| Task | Commit | Files |
|------|--------|-------|
| 1: audit; split the identity-provider tail | 3b1305405 | tests/playwright.config.ts, contestant-identity-provider.spec.ts, tests/README.md, tests/IDURA-TEST-RUNBOOK.md |
| 2: storage before; --vite-debug pair | 7fea5426e | 250-MEASUREMENT.md |
| 3: full run, judgement, ledger, todos | 98a2a3a5b | 250-MEASUREMENT.md, five todos |

## Branch check (before editing)

`git log --oneline $(git merge-base HEAD origin/<br>)..origin/<br> --` the spec, the config, identityProviderFlow.fixture.ts, tests/tests/setup/contestant/ and base.setup.ts:
- origin/feat/voter-production-readiness: `836744f95` (config, one line: a soft-assertion budget).
- origin/feat/admin-content-editing: `68df53905` (config: an admin-a11y-scan project).
- origin/akita-ship-wip: `fc0e10348` (config, one line), `70c7c88e0` (fixture, IdP setup/teardown, base.setup).
- origin/feat/v2.18-contestant-production: `6c5d6bf6f` (fixture, IdP setup/teardown, base.setup).

None touches the spec. The change edits the config near the IdP projects only, and none of the four protected files; no cherry-pick was needed. `tests/README.md` and `tests/IDURA-TEST-RUNBOOK.md` got one sentence each (see Deviations); `68df53905`, `836744f95` and `5df36c0f7` touch those files elsewhere.

## Task 1: per-describe audit

Columns: (a) writes a project-wide row (settings, project, matrix, provider mode); (b) every identity, user, address and entity it touches is minted inside it; (c) reads a count, list or "latest" row another describe's writes could change; (d) relies on a previous describe having run; (e) rate limits. Evidence lines are of the spec at 7fea5426e unless named.

| Describe (line) | (a) | (b) | (c) | (d) | Evidence |
|---|---|---|---|---|---|
| registration (141) | no | yes | no | no | `mintIdentity` / `registerWithIdentityProvider` per test; `freshAddress()` per test; mail read by `confirmationLinkToOpen(address)`; locale read from a cookie of the test's own context (fixture ~242-251) |
| identification failures (191) | no | yes | no | no | `mintIdentity(context, { outcome })` per test; `expectNoAccountFor(sub)` by its own sub (fixture 300) |
| accessibility scans (223) | no | yes | no | no | `declareScans` twins each mint their own identity (spec header, "each twin mints its own identity") |
| a returning identity (244), nested scans | no | yes | no | no | `returnWithNoAddress` / `returnWithProvedAddress` (113-140) mint per call; `removeGrant(sub, ...)` removes its own account's grant (fixture 604) |
| an address awaiting its link (383), nested scans, phone widths, fi/sv | no | yes | no | no | `registerWithPendingAddress` mints; `expectConfirmationMailCount(address, n)` and `giveBackMailSlot(address)` are per address (fixture 497, 543); `addressAnotherAccountHolds` makes a fresh account under the spec's prefix (fixture 395-401) |
| a link that confirms an address (548) | no | yes | no | no | `twoIdentitiesGiveOneAddress` mints one fresh address for its two identities (533-546); `openedContexts` is describe-local and closed after each test |
| an account given a second candidate (861) | no | yes | no | no | `grantSecondCandidate(sub)` creates a candidate edited by its own account (fixture 327); `entitiesOf(sub)` reads that account only |
| an address an open invitation holds (897) | no | yes | no | no | `addressAnOpenInvitationHolds` seeds an invitation for a fresh address on the dataset's one candidate (fixture 410-419); `expectInvitationOpen` / `expectNoMailFor` read by that address; removed in its afterEach. No other describe reads invitations |
| a sign-in with the identity provider (929) | no | yes | no | no | registers its own identity; `signInWithIdentityProvider`; `expectNoAccountFor(sub)` |
| *both entity types registered with the provider (648)* | yes | | | | beforeAll/afterAll `setIdentityProviderMatrix` (settings row): moved to the matrix project |
| *what the type cookie and the matrix refuse (799)* | yes | | | | beforeAll/afterEach `setIdentityProviderMatrix`, one test switches the mode off: moved to the matrix project |

- **Mock issuer.** `mintIdentity` sets the selector cookie on the test's own browser context only, and the mock turns it into a one-exchange code (fixture docblock line 40: two tests side by side cannot select for each other).
- **Settings state seen by the moved-later describes.** In the baseline order, the last three describes ran after the matrix describe's afterAll had written `{ candidate: [identity_provider, email, code], organization: [] }`. Now every non-matrix describe sees the setup's state, `{ candidate: [identity_provider, email, code] }` with no organization key, which the first six describes already ran under in the baseline. None of the three reads anything organization-specific: the profile selection test asserts groups `['candidate']`, the invitation and sign-in tests start the flow for a candidate. The full run is green with them under that state.
- **(e) Rate limits.** `config.toml` `[auth.rate_limit]`: `sign_in_sign_ups = 30`, `token_verifications = 30` per 5 minutes per address of origin, `email_sent = 2` per hour (SMTP-only; the spec's mail goes through the application's own function and its one-mail-a-minute slot, which the spec gives back per address). The baseline ran the whole spec, about 110 verifications, within 285 s, so every 5-minute window already held all of them; spreading the same tests over three slots cannot put more than that total in any window. `tests/README.md` records that the local stack does not enforce the verification limit. Within limits as measured: the full run had no 429 and no failure.
- **No top-level `test()`** outside a describe (checker note): the spec's top level holds only `test.describe` blocks, constants and helpers.

**Verdict: SAFE.** C4 made.

### The change

- Config: `IDENTITY_PROVIDER_MATRIX_DESCRIBES` (one regex over the two describe titles); `contestant-identity-provider` gets it as `grepInvert`; new `contestant-identity-provider-matrix` after it, same `testDir`, `testMatch` and `use`, `grep` the same regex, `workers: 1`, `fullyParallel: false`, `dependencies: ['contestant-identity-provider']`.
- Spec: the file-level `test.describe.configure({ mode: 'default' })` and its comment are gone; each of the 11 top-level describes opens with it; the header's ordering sentence now says describes run side by side and the matrix writers run after them in their own project. `git diff -U0 -- tests/tests/specs | grep -E "^[-+]\s*test\("` prints nothing.
- `--list --grep-invert @probe` for the two projects: 34 + 14 = 48 (the baseline's 48), the matrix project lists exactly the 14 tests of the two describes, no title in both.
- Graph: `e2e-project-graph.mjs` guards pass; plan 01's phase builder gives 99 phases, with the matrix project alone in phase 64, after phase 63 (`contestant-identity-provider`, `admin-access`) and before `data-setup-perm-closed-project` (65). The closed-project node picks the new leaf up by derivation.
- `yarn eslint`, `yarn typecheck:tests`, `yarn assert:comment-hygiene` (0 violations) and Prettier pass.

## Runs

| Run dir | Scope | Window (UTC) | Exit | Result |
|---|---|---|---|---|
| 250-06-vd-on | `--project contestant-entity-selection`, `--vite-debug` | 16:32:57-16:37:31 | 0 | 56 passed, not void; Playwright 244.5 s |
| 250-06-vd-off | same, no `--vite-debug` | 16:37:36-16:42:09 | 0 | 56 passed, not void; Playwright 241.5 s |
| 250-final | full run, `--vite-debug --no-watch --no-db-reset` | 16:42:29-17:33:25 | 0 | 1030 passed, 0 failed/flaky/skipped/did-not-run, not void; Playwright 3025.0 s |

No run was void or repeated.

## Final run against 250-baseline

- Count 1030 = 1030 + summed deltas (0). Per project all equal except the move `contestant-identity-provider` 48 -> 34, `contestant-identity-provider-matrix` 0 -> 14.
- Title multiset (`specFile › file › title`) symmetric difference: empty.
- Playwright 52.9 -> 50.4 min (**-2.5 min**, 148.3 s); wrapper wall 53.5 -> 50.9 min (**-2.6 min**, 156 s).
- Where: phase 2 -54.1 s and phase 3 -25.4 s (C1), the IdP phases -49.1 s (C4); the untouched perm chain (-18.5 s) and wrapper start (-12.0 s) are run-to-run variation. Per-phase table in 250-MEASUREMENT.md "Final run".
- `--vite-debug` itself: about 16 s of a full run by one pair of runs, within noise.
- Storage volume: 179 MB / 182.1 MB / 327 objects / 182 130 747 bytes before and after: unchanged.

## Todos

- Moved to `.planning/todos/completed/` with `resolves_phase: 250` and a "Resolved in phase 250" section: `2026-11-29-env-posture-expected-workers-ignores-override.md`, `2026-08-26-146-select-election-walk-path-nondeterministic.md`, `2026-10-09-175-e2e-steps-that-work-around-a-missing-shared-step.md`.
- Moved with a "Measured in phase 250" section: `2026-10-09-175-local-storage-volume-holds-gigabytes-no-row-accounts-for.md` (no growth; volume equals `storage.objects`).
- Left pending with the phase's note: `2026-10-10-voter-journey-category-intro-red-under-load-on-a-cold-server.md`.

## Deviations from Plan

1. **[Rule 2 - Docs accuracy] Two doc sentences followed the split.** `tests/README.md`'s auth-budget paragraph said the spec verifies its tokens "serially"; it now says its describes run side by side. `tests/IDURA-TEST-RUNBOOK.md` named only `contestant-identity-provider` as the project that drives the spec; it now names the matrix project too. Both were in the Task 1 commit.
2. **The storage "before" was taken before the two --vite-debug targeted runs**, as the plan orders, so "after" covers those runs and the full run together. Neither changed the volume.
3. **Follow-up observed, not made:** phase 63 now ends with `admin-access`, which queued behind the identity-provider describes and started 110.8 s into the phase (32.1 s of slack). Queuing it first (it is 17 tests over about 70 s) would take most of that; left for a later phase since this plan's full run is the phase's last.

## Known Stubs

None.

## Self-Check: PASSED

- FOUND commits 3b1305405, 7fea5426e, 98a2a3a5b.
- FOUND tests/e2e-runs/250-final (wrapper-exit 0, no VOID marker), 250-06-vd-on and 250-06-vd-off (wrapper-exit 0).
- FOUND the four moved todos in .planning/todos/completed/ with `resolves_phase: 250`; the cold-server todo in pending with the note.
