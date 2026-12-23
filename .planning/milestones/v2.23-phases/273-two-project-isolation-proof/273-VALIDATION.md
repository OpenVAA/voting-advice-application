---
phase: 273
slug: two-project-isolation-proof
status: planned
nyquist_compliant: true
wave_0_complete: false
created: 2026-12-21
---

# Phase 273 — Validation Strategy

> Per-phase validation contract. Source: `273-RESEARCH.md` § Validation Architecture and § Test strategy, brought in line with plans 273-01 to 273-06 and `273-OPERATOR-ROUND.md` (S1, S2, S3 answered by the operator on 2026-12-21; every other item at ★).

## Test Infrastructure

| Property | Value |
|----------|-------|
| **Framework** | Vitest (`tests/` harness utilities: the served-project checks of both modes; `apps/frontend`: the protected Admin layout's project choices), Playwright through `tests/scripts/e2e-run.sh` (scratch project `scratch-two-project-isolation` under both host-mode flags; the 272 host-mode scratch projects; one single-mode canonical project) |
| **Quick run command** | `yarn test:unit:tests servedProject preflight servedLocales` (harness); `cd apps/frontend && yarn vitest run "admin/[[project=uuid]]/(protected)/layout.server.test"` (choices) |
| **Full unit command** | `yarn test:unit` (includes `test:unit:tests` and `test:unit:infra`): fully green, no known or inherited failure |
| **Database** | no migration, no pgTAP file (research F12); `yarn db:lint:sql` at the close; `support-throttle-clear.psql` gains A's and B's keys |
| **Guards** | `yarn lint:check`, `yarn format:check`, `yarn typecheck:tests`; the default listing 1199 with no `scratch-` project after every config edit |
| **Phase start** | `94e4919e2` |
| **Estimated runtime** | quick ~10 s; `yarn test:unit` several minutes; a host-mode wrapper run ~4–6 min, a preflight abort less (A5); about 19 wrapper runs in the phase; no full run |

## Sampling Rate

- **After every task commit:** the quick run of the touched workspace; `yarn test:unit` before each commit.
- **After every plan:** `yarn test:unit`, the typechecks, lint, format, the default listing (1199), `git diff --quiet -- apps/frontend/src tests/scripts` (no plant left).
- **Before `/gsd:verify-work`:** 273-06's gates and four scoped runs green.
- **Max feedback latency:** quick run under 30 s.

## Requirement → check map

| Req | Criterion | Check | Type | Negative control | Plan |
|---|---|---|---|---|---|
| RES-05 | SC1 | `assertServedProjectByHost`: H1 (database mapping), H2 (served id), H3 (a fresh unmapped host and the central `/` answer 404); each failure names the observed id, the expected id and the database's answer; success line | unit `tests/tests/utils/servedProject.test.ts` | red on the missing exports; planted H3 skip → the single-mode-server and central-page cases red | 01 |
| RES-05 | SC1 | single mode unchanged: the moved `assertServedProject` differs only by `export`; its texts pinned | unit `servedProject.test.ts`; body diff against `94e4919e2` | — | 01 |
| RES-05 | SC1 | aborts on a real server, naming both ids, before any spec body | E2E planted wrapper runs | W1 single-mode spawn, W2 tenant host mapped to `…0001`, W3 unmapped → each `wrapper-exit` 6 (`exit` 1) | 01 |
| RES-05 | SC1 | host mode green; single mode green | E2E `scratch-central-bank-id` (9), `invitation-contract` (18) | — | 01, 06 |
| RES-05 | SC2 | the stage: both modes served, both hosts mapped to and serving their projects, the central `/` 404 | E2E scratch test (0) | red before the hooks (`273-02-two-project-red`) | 02 |
| RES-05 | SC2 | data (election tag in every locale) and settings (contact token) under bursts | E2E scratch test (1) | plant P1 (unkeyed root-load cache) | 03 |
| RES-05 | SC2 | translation overrides (`APPNAME-` token) under bursts | E2E scratch test (2) | plants P1, P2, and **P3, whose real target it is** (P3 shares the scope that holds the overrides) | 03 |
| RES-05 | SC2 | default locale under bursts | E2E scratch test (3) | plant P2 (P3 only through `lang`: `data-default-locale` is rendered from `event.locals`) | 03 |
| RES-05 | SC2 | locale subset and its redirects under bursts | E2E scratch test (4) | plant P2 (P3 only through `lang`: `data-locales` is rendered from `event.locals`) | 03 |
| RES-05 | SC2 | hydrated view in two parallel contexts | E2E scratch test (5) | plants P2, P5 (green under P1: hydration repairs the title from the client's own fetch) | 03 |
| RES-05 | SC2 | `projectChoices` per caller in host mode (α, β, γ) | unit `layout.server.test.ts` | admin-shape filter dropped → α sees B | 04 |
| RES-05 | SC2 | Admin App landing, γ in both, exact bare 404s cross-project (page and jobs API), tenant `/admin` 404 | E2E scratch test (6) | plant P4 (admission cached per user) | 04 |
| RES-05 | SC2 | a ticket lands in its own project, its queue only, its admins' notices only, links on the central origin | E2E scratch test (7) | plant P5 (page project from an unkeyed cache) | 05 |
| RES-05 | SC3 | each plant red in one run, the spec green without them | E2E scratch + patch files | P1–P5 | 03, 04, 05 |
| RES-05 | close | gates; `yarn db:reset`; listing 1199; patches apply; four scoped runs; stack restored; SC3's dated note | E2E (scoped) | — | 06 |

## E2E runs (operator E2E policy, 2026-12-18; S1 of 2026-12-21)

No full run in this phase: Phase 274 makes it and judges it against `tests/e2e-runs/270.1-full-4` (1199/1199) with the milestone's summed deltas; 273's canonical delta is 0. The new spec is a scratch spec under `tests/tests/specs/_scratch/` (opt-in project, refused without `--project`, no `tests/README.md` inventory row, no `E2E-EXPECTED.json` entry), seen red then green, **to be integrated into the canonical suite at milestone close (Phase 274)** as an opt-in project needing both host-mode flags. One run at a time (one stack, port 5173); the wrapper keeps only its last `--project`. Before every run of `scratch-two-project-isolation`: `support-throttle-clear.psql`. After every host-mode run: the stack clean (psql). Plants are applied from `plants/*.patch` just before their run and reverted after it. In each plan the clean green run comes **before** its plants, so a test wrong on the clean tree is never read as plant evidence. Every red run is judged by `tests/scripts/e2e-spec-verdict.mjs` with `--failed-test`/`--failure-contains` for the tests the plant must break (tying each red to its failure text: `answers crossed`, `bare 404`, `lands in its own project`) and `--passed-test` for the tests it must leave green; the script also fails on any test that did not run. Every green run checks `wrapper-exit` 0 (`exit` holds Playwright's own status), `observed_expected`, `observed_unexpected=0` and `observed_skipped=0` in `env-posture.txt`.

Expected default count: `cd tests && npx playwright test --list --grep-invert @probe` → 1199 in 167 files, every project equal to `.planning/workstreams/multi-tenant/restack/E2E-EXPECTED.json`, no `scratch-` project. The new project's `--list` (both flags) → 8 (10 if 273-02 takes D-05's `data-setup-base` fallback).

Host flags below: **F** = `FRONTEND_PORT=5173 PLAYWRIGHT_FRONTEND_HOST_MODE=1`; **FE** = F plus `PLAYWRIGHT_EDGE_HOST_MODE=1`. Every command is `tests/scripts/e2e-run.sh --run-dir tests/e2e-runs/<run> --no-db-reset --no-watch --project <p>`.

| Run | Flags, project, plant | Expected | Plan |
|---|---|---|---|
| `273-01-w1-single-spawn-red` | F, `scratch-central-bank-id`, W1 | `wrapper-exit` 6, `exit` 1 (Playwright's status), `preflight-failures` ≥ 1, `preflight-successes` 1 (the checkout clause passed before the served-project check), no `E2E SERVED PROJECT OK` line, no spec body; `resolution-by-host`, suite id named | 01 |
| `273-01-w2-other-project-red` | F, `scratch-central-bank-id`, W2 | as W1; `…0001` and `…00e2` named | 01 |
| `273-01-w3-unmapped-red` | F, `scratch-central-bank-id`, W3 | as W1; "no project" and `…00e2` named | 01 |
| `273-01-preflight-host` | F, `scratch-central-bank-id` | 9 green, `frontend_mode=host`, host-mode OK line | 01 |
| `273-01-preflight-single` | none, `invitation-contract` | 18 green, `frontend_mode=single` | 01 |
| `273-02-two-project-red` | FE, `scratch-two-project-isolation` (test (0) only, no hooks) | test (0) red, failure text naming `e2e-273-a.localhost`; preflight confirmed | 02 |
| `273-02-two-project` | FE, same | 1 green, `frontend_mode=host`, `edge_mode=host` | 02 |
| `273-03-two-project` | FE | 6 green, before the plants | 03 |
| `273-03-p1-root-load-cache-red` | FE, P1 | (1), (2) red with `answers crossed`, (5) red; (0), (3), (4) green; none did not run | 03 |
| `273-03-p2-locale-memo-red` | FE, P2 | (3), (4) red with `answers crossed`, (2), (5) red; (0), (1) green | 03 |
| `273-03-p3-shared-i18n-scope-red` | FE, P3 | (2) red with `answers crossed`, crossed count > 0 recorded; (3)–(5) may go red through `lang` only (recorded); (0), (1) green | 03 |
| `273-04-two-project` | FE | 7 green, before the plant | 04 |
| `273-04-p4-admission-cache-red` | FE, P4 | (6) red with `bare 404`, the response recorded (A3); (0)–(5) green | 04 |
| `273-05-two-project` | FE | 8 green, before the plant | 05 |
| `273-05-p5-page-project-cache-red` | FE, P5 | (7) red with `lands in its own project` (the tickets land in the suite project, which global setup's request cached); (1), (2), (5) red; (0), (3), (4), (6) green (A4) | 05 |
| `273-close-invitation-contract` (1) | none, `invitation-contract` | 18 green, `frontend_mode=single`; titles equal `--list` at `94e4919e2` | 06 |
| `273-close-central-recovery` (2) | FE, `scratch-central-recovery` | 6 green; titles equal `272-close-central-recovery` | 06 |
| `273-close-central-bank-id` (3) | F, `scratch-central-bank-id` | 9 green; titles equal `272-close-central-bank-id` | 06 |
| `273-close-two-project-isolation` (4) | FE, `scratch-two-project-isolation` | 8 green; titles equal `273-05-two-project` | 06 |
| full suite | not run in this phase | — | Phase 274 (S1) |

## Wave 0 Requirements

- [ ] `tests/tests/utils/servedProject.test.ts` (and the exports it needs in `servedProject.ts`) — 273-01
- [ ] `plants/W1-single-mode-spawn.patch`, `W2-other-project.patch`, `W3-unmapped.patch` — 273-01
- [ ] the `scratch-two-project-isolation` project, its spec file and A's and B's throttle keys — 273-02
- [ ] `plants/P1-root-load-cache.patch`, `P2-locale-memo-unkeyed.patch`, `P3-shared-i18n-scope.patch` — 273-03
- [ ] the three-caller `describe` in `layout.server.test.ts`; `plants/P4-admission-per-user.patch` — 273-04
- [ ] `plants/P5-page-project-cache.patch` — 273-05

Each is written by the task that needs it, red first (the E2E tests' red under their plants or before their hooks).

## Manual-Only Verifications

None. Every behaviour is checked by a unit test or a wrapper run; there is no operator touchpoint in this phase.

## Assumptions to settle in execution

| Id | Assumption | Settled by | Fallback |
|---|---|---|---|
| A1 | Vite dev SSR shares one module graph across requests, as `adapter-node` does | 273-03 P1 red run | if P1 does not cross hosts, the plants say little about production: hand back |
| A2 | 3 rounds × 8 requests per host interleave enough for P3 to cross | 273-03 P3 red run | raise rounds and burst size in the spec (a commit), run again; each attempt recorded |
| A3 | Under P4 the protected layout answers something other than a bare 404 | 273-04 P4 red run | widen the plant to the layout's admission as well; run again |
| A4 | The support form files with the page data's `projectId` from the root server load | 273-05 P5 red run | hand back: P5 does not reach the path RES-05 names |
| A5 | A host-mode wrapper run costs ~4–6 min; a preflight abort less | 273-01's first run | none needed; the phase takes longer |
| A6 | The default project `…0001` has no custom host, so W2's mapping and teardown are clean | psql before W2 (273-01 Task 3) | hand back before W2 |

## Validation Sign-Off

- [x] All tasks have `<automated>` verify
- [x] Sampling continuity: no 3 consecutive tasks without automated verify
- [x] Wave 0 covers all MISSING references
- [x] No watch-mode flags
- [x] Feedback latency < 30 s for the quick run
- [x] `nyquist_compliant: true` set in frontmatter

**Approval:** pending execution
