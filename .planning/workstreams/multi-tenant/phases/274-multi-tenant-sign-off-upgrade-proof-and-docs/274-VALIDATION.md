---
phase: 274
slug: multi-tenant-sign-off-upgrade-proof-and-docs
status: planned
nyquist_compliant: true
wave_0_complete: false
created: 2026-12-21
---

# Phase 274 — Validation Strategy

> Per-phase validation contract (Revision 1 applied: `274-PLAN-CHECK.md`; seven sequential waves). Source: `274-RESEARCH.md` § Validation Architecture and § Test strategy, brought in line with plans 274-01 to 274-07 and `274-OPERATOR-ROUND.md` (S1, S2, S5, S6 answered by the operator on 2026-12-21; S3, S4, S7, S8 at ★, revisable; every other item at ★).

## Test Infrastructure

| Property | Value |
|----------|-------|
| **Framework** | Playwright through `tests/scripts/e2e-run.sh` (the canonical suite in single mode; six opt-in projects; plant runs of `two-project-isolation`); Vitest (`tests/` utilities: `invitationConstants`, `e2eRunFrontendHostMode`; the full unit suite at the gates); pgTAP at the gates; a scripted before/after snapshot for the upgrade (`upgrade/snapshot.sh`, `upgrade/compare.sh`, phase directory) |
| **Quick run command** | `yarn test:unit:tests invitationConstants e2eRunFrontendHostMode` |
| **Full unit command** | `yarn test:unit`: fully green, no known or inherited failure |
| **Listing gates** | `cd tests && npx playwright test --list --grep-invert @probe` → `Total: 1199 tests in 167 files`, every project equal to `restack/E2E-EXPECTED.json`, none of the four new names; opt-in listings 11/9/6/8 (+ 6, 7) |
| **Judgement** | `wrapper-exit` (the wrapper's status) and `exit` (Playwright's) both 0; no `VOID-host-suspend.txt`; `preflight-failures` 0; `env-posture.txt` posture and `observed_*`; `node tests/scripts/e2e-evidence.mjs <dir>` (`summary.json` `byProject` vs `E2E-EXPECTED.json`); `node tests/scripts/e2e-spec-verdict.mjs <dir>` (bare, `--passed`, or `--failed-test`/`--failure-contains`/`--passed-test` for plants) |
| **Phase start** | `0a33c32e9` |
| **Estimated runtime** | quick ~10 s; `yarn test:unit` several minutes; pgTAP a few minutes; the full run 75–90 min per attempt (A1), two or three attempts budgeted; an opt-in run 1–4 min; the upgrade proof about 30–60 min (worktree install and two production builds); about 15 opt-in or plant wrapper runs |

## Sampling Rate

- **After every task commit:** the quick run when `tests/` changed; `yarn format:check`; the docs build when the docs changed.
- **After every plan:** `yarn test:unit` when code under `tests/` changed; the default listing (1199); `git diff --quiet -- apps/frontend/src tests/scripts` (no plant left).
- **Before `/gsd:verify-work`:** 274-04's gates, 274-06's full run and 274-07's opt-in and plant runs green.
- **Max feedback latency:** quick run under 30 s.

## Requirement → check map

| Req | Criterion | Check | Type | Negative control | Plan |
|---|---|---|---|---|---|
| CLOSE-01 | SC1 | the guide states both modes, a subdomain-project procedure, the bootstrap, the central callback, a downstream-contract link, an upgrade passage; five functions; `support-notify` in the no-JWT list and on the Edge Functions page | grep + `yarn workspace @openvaa/docs build` (link validation) | — | 03 |
| CLOSE-01 | SC1 | `components` skill: `AppLogo`, the locale-subset switcher, a dated Freshness entry | grep + `audit-skill-drift.sh` | — | 03 |
| CLOSE-01 | SC1 | `database` skill headline counts equal the Freshness commands on a reset database | commands' outputs vs `SKILL.md:3,13,27,37,39` | — | 04 |
| CLOSE-02 | SC2 | the four scratch specs are canonical opt-in projects, the same tests | four `--list` title pairs (project segment dropped); default listing byte-equal before/after; `git diff -M` renames | — | 02 |
| CLOSE-02 | SC2 | the address prefixes join the frozen list | unit `invitationConstants.test.ts` | red first on the missing members | 02 |
| CLOSE-02 | SC2 | each renamed project green once after the move | E2E targeted runs | — | 02 |
| CLOSE-02 | SC2 | gates green on the final tip | build, unit, lint, format, three typechecks, `db:lint:sql`, pgTAP, docs build | — | 04 |
| CLOSE-02 | SC2 | one full single-mode run green, 1199 = `E2E-EXPECTED.json` + 0, titles equal the tip's `--list` (and `776c54572`'s) | E2E full + evidence + verdict + per-project `node -e` | — | 06 |
| CLOSE-02 | SC2 | the two-project host-mode spec green | E2E opt-in `two-project-isolation` (FE) | — | 07 |
| CLOSE-02 | SC2 | the canonical two-project spec keeps its teeth | E2E plant runs | P1–P4 each red in 273's tests with 273's failure texts | 07 |
| CLOSE-03 | SC3 | no setting change: one `deployment.env` and one `functions.env` (v2.21's key sets, same `sha256` before and after), no host-mode variable; the functions serve the fresh project (`call` line) | scripted | — | 05 |
| CLOSE-03 | SC3 | no difference outside the allowlist committed before observation; v2.21's columns of settings and project unchanged, added columns at A9's defaults; v2.21's functions shown served before (`support-notify` absent), the tip's after | `upgrade/compare.sh before after` exit 0 | `UNLISTED` → hand back | 05 |
| CLOSE-03 | SC3 | no `project_domains` row; single mode serves the pinned project on any host | snapshot `project-domains-count.txt` = 0; `/` on `anything.localhost` | — | 05 |
| CLOSE-03 | SC3 | the real downstream builds unchanged; Terraform single-mode cases | overlay build; `terraform-checks.sh test-modules` or cited defaults | — | 04 |
| CLOSE-03 | SC3 | behaviour by the suite on the upgraded database | the full run of 06 on that database (bridge writes named; NULL-column count; `after-bridge` = `after`) | — | 06 |
| (SC4) | SC4 | base `1fe3f8ec2`, PR #960, migrations vs v2.20/v2.21, XC-4/SRV-1/XC-56 | git + REST | — | 01, re-check 07 |

## E2E runs (operator E2E policy, 2026-12-18; S5 of 2026-12-21)

The milestone's one full run since `270.1-full-4` is made in this phase, on the database upgraded from v2.21 (S5 ★ (a)), judged against `restack/E2E-EXPECTED.json` (1199) with the summed deltas 0 (271) + 0 (272) + 0 (273) + 0 (274: the four moves are opt-in, no key) and against the tip's titles; `270.1-full-4` is not on this host, so the title reference is `--list` on the tip, with `--list` at `776c54572` (the rebuilt image of 270.1's close) for continuity. The four scratch specs are integrated before it (274-02). One run at a time (one stack, port 5173); the wrapper keeps only its last `--project`. Before every `two-project-isolation` run: `support-throttle-clear.psql`. After every host-mode run: the stack clean (psql). Plants are applied from `phases/273-two-project-isolation-proof/plants/*.patch` just before their run and reverted after it; the clean green run precedes them. A red or did-not-run test blocks; a void run (`wrapper-exit` 8, `VOID-host-suspend.txt`) is kept and repeated, never diagnosed.

Host flags below: **F** = `FRONTEND_PORT=5173 PLAYWRIGHT_FRONTEND_HOST_MODE=1`; **FE** = F plus `PLAYWRIGHT_EDGE_HOST_MODE=1`. Commands are `tests/scripts/e2e-run.sh --run-dir tests/e2e-runs/<run> --no-db-reset --no-watch [--project <p>]`.

| Run | Flags, project, plant | Database | Expected | Plan |
|---|---|---|---|---|
| `274-02-downstream-fixture` | `PLAYWRIGHT_DOWNSTREAM_FIXTURE=1`, `downstream-fixture` | reset | 11 green, `instance=fixture` | 02 |
| `274-02-central-bank-id` | F, `central-bank-id` | reset | 9 green, `frontend_mode=host` | 02 |
| `274-02-central-recovery` | FE, `central-recovery` | reset | 6 green | 02 |
| `274-02-two-project-isolation` | FE, `two-project-isolation` | reset | 8 green | 02 |
| `274-full` (or `-2`, …) | none, full suite | **upgraded from v2.21**, seed bridge | 1199 green, `frontend_mode=single`, `edge_mode=single`, `instance=repo`, `no_deps=0`, every project equal to `E2E-EXPECTED.json` | 06 |
| `274-07-two-project-isolation` | FE, `two-project-isolation` | reset | 8 green (SC2's two-project spec; the plants' clean run) | 07 |
| `274-07-central-recovery` | FE | reset | 6 green | 07 |
| `274-07-central-bank-id` | F | reset | 9 green | 07 |
| `274-07-downstream-fixture` | `PLAYWRIGHT_DOWNSTREAM_FIXTURE=1` | reset | 11 green | 07 |
| `274-07-edge-host-mode` | `FRONTEND_PORT=5173 PLAYWRIGHT_EDGE_HOST_MODE=1` | reset | 6 green, `edge_mode=host` | 07 |
| `274-07-consent-free` | `PLAYWRIGHT_ANALYTICS_STANDALONE=1 ANALYTICS_PROVIDER=log ANALYTICS_CONSENT_MODE=free` (wrapper resets) | reset by the wrapper | 7 green | 07 |

Every plant run: `wrapper-exit` 1 and `exit` 1; the texts that count as a plant's reach for (6)/(7) are fixed in the SUMMARY before the first plant run, and a timeout never counts.

| Plant run | Flags, project, plant | Database | Expected | Plan |
|---|---|---|---|---|
| `274-07-p1-root-load-cache-red` | FE, P1 | reset | (1), (2) red with `answers crossed`; (0), (3), (4), (5) green; (6), (7) predicted green | 07 |
| `274-07-p2-locale-memo-red` | FE, P2 | reset | (3), (4) red with `answers crossed`; (2), (5) red; (0), (1) green; (6), (7) predicted green | 07 |
| `274-07-p3-shared-i18n-scope-red` | FE, P3 | reset | (2) red with `answers crossed`, crossed count > 0; (3)–(5) may go red only through `lang`; (0), (1) green; (6), (7) predicted green | 07 |
| `274-07-p4-admission-cache-red` | FE, P4 | reset | (6) red with `bare 404`; (0)–(5) green; (7) predicted green | 07 |

A predicted green that goes red is read before the run is judged: the plant's own reach (measured reason recorded, the verdict command changed for that plant only) or a defect (fixed, the clean run and the plants again).

## Wave 0 Requirements

- [ ] `tmp/274-02-list/before-*.titles` written before the move — 274-02 Task 1
- [ ] the three address-prefix expectations in `invitationConstants.test.ts`, red first — 274-02 Task 1
- [ ] `tmp/274-04-list/tip-default.txt` and `base-776c54572-default.txt` (whole-tree extraction) — 274-04 Task 3
- [ ] `upgrade/ALLOWLIST.md`, `upgrade/snapshot.sh`, `upgrade/compare.sh`, committed before any stack step of the proof — 274-05 Task 1

## Manual-Only Verifications

| Behaviour | Requirement | Why manual | Instructions |
|---|---|---|---|
| A hosted upgrade from v2.21 on staging (and the hosted `pg_net` → `support-notify` reach) | CLOSE-03 (beyond the local proof) | irreversible hosted migration pushes; operator touchpoint (S2) | `274-HUMAN-UAT.md` item 1 |
| The deferred human items of 271, 272, 273 | — (milestone close) | operator review; 271-3 needs a person at a browser | `274-OPERATOR-ROUND.md` § Deferred human items |
| Applying the `CLAUDE.md:52` text | — | `CLAUDE.md` changes only on the operator's word | 274-02 SUMMARY § Handed back |

## Assumptions to settle in execution

| Id | Assumption | Settled by | Fallback |
|---|---|---|---|
| A1 | The full run takes 75–90 min here | 274-06's first attempt | none; the phase takes longer |
| A2 | Titles at `776c54572` equal the tip's | 274-04 Task 3 | each difference explained by a commit before the reference is accepted |
| A3 | `db reset --no-seed` at 00037 then `migration up` reproduce a hosted `db push` upgrade | 274-05 (`migration list` 37 then 46) | hand back |
| A4 | A worktree with no slot shares the `openvaa-local` volume, and the edge runtime serves the starting checkout's functions | 274-05 Task 2 (`migration list` 46 from the worktree before its reset; `support-notify` absent before, present after) | hand back |
| A5 | v2.21's dev-seed `--project-id` fills a bootstrapped non-default project | 274-05 Task 2 | seed with the template's own project and record it |
| A6 | No spec sweeps `seed_` rows, so the scratch deployment's data does not disturb the full run | 274-06 Task 1 grep; the run | remove the deployment's project before the run (recorded; the database is still the upgraded one) |
| A7 | The tip builds with `deploy-nuortenvaalikone`'s overlay unchanged | 274-04 Task 2 | a CLOSE-03 finding: hand back |
| A8 | The three prefixes join `INVITATION_ADDRESS_PREFIXES` without a clash | 274-02 Task 1 unit test | only the downstream prefix (D3's alternative) |
| A9 | The milestone audit treats 264 and 269 as Known Gaps needing the operator's choice | after 274 (not planned) | — |
| A10 | `seed.sql` applied to the upgraded database adds the suite's local fixtures without changing the deployment's rows (its two `DO UPDATE`s write equal values; its `UPDATE auth.users` finds no NULL column on the deployment's users) | 274-06 Task 1 (NULL count; `after-bridge` = `after`) | U1's alternative (274-05 resets with the seed) |

## Validation Sign-Off

- [x] All tasks have `<automated>` verify
- [x] Sampling continuity: no 3 consecutive tasks without automated verify
- [x] Wave 0 covers all MISSING references
- [x] No watch-mode flags
- [x] Feedback latency < 30 s for the quick run
- [x] `nyquist_compliant: true` set in frontmatter

**Approval:** pending execution
