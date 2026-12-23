---
phase: 273-two-project-isolation-proof
plan: 06
subsystem: phase close
tags: [isolation, host-mode, preflight, close, res-05]
requires: [273-01, 273-02, 273-03, 273-04, 273-05]
provides:
  - "Phase 273 closed on four green scoped runs; RES-05 complete"
affects: [274]
key-files:
  modified:
    - .planning/workstreams/multi-tenant/REQUIREMENTS.md
    - .planning/workstreams/multi-tenant/ROADMAP.md
    - .planning/workstreams/multi-tenant/STATE.md
decisions:
  - "Phase start 94e4919e2 is an ancestor of the tip; no rebase during the phase"
  - "No full run (operator S1, 2026-12-21, under the E2E policy of 2026-12-18): the last full run is still tests/e2e-runs/270.1-full-4, 1199/1199"
  - "P5 seen red on the ticket path with the suite project seeded for one run (operator decision 2026-12-21, option (c))"
  - "Run 4 started at a 1-minute load of 4.06 (5-minute 3.08) straight after run 3's stack restore; it was green and not void, so it stands"
metrics:
  completed: 2026-12-21
---

# Phase 273 Plan 06: Phase close

Phase 273 is closed on the tip `d0916094c` (this records commit is on top). The close made gates and four green scoped runs. No full run was made (S1). The last full run is still `tests/e2e-runs/270.1-full-4`, 1199/1199.

## Baseline and numbers

- **Phase start:** `94e4919e2` is an ancestor of HEAD.
- **Unchanged since the phase start:**
  - nothing under `apps/supabase`, `packages` or `instance`;
  - `CLAUDE.md` and `restack/E2E-EXPECTED.json`;
  - the two Phase 272 scratch spec files.
- **Changed:**
  - Under `apps/frontend/src`, only `routes/admin/[[project=uuid]]/(protected)/layout.server.test.ts`.
  - Of the canonical specs and config, only `tests/playwright.config.ts` (273-02's project entry).
- **No plant in the tree.** All eight patches under `plants/` (W1–W3, P1–P5) pass `git apply --check`.

## Gates (on `d0916094c`)

`yarn db:reset` was done first. Then these all exited 0:
- `yarn build` (14/14)
- `yarn test:unit` (27/27)
- `yarn lint:check`
- `yarn format:check`
- `yarn typecheck`
- `yarn workspace @openvaa/frontend typecheck`
- `yarn typecheck:tests`
- `yarn db:lint:sql` (no errors; three earlier advisory foreign-key-index warnings)
- the docs build

## Counts and titles

Counts listed before the runs:

| Listing | Tests |
|---|---|
| Default `--list --grep-invert @probe` | 1199 in 167 files. All 148 projects equal `E2E-EXPECTED.json`; no `scratch-` project |
| `scratch-central-bank-id` | 9 |
| `scratch-central-recovery` | 6 |
| `scratch-two-project-isolation` | 8 |
| `invitation-contract` | 18 |

Titles:
- **`invitation-contract`:** listed on the base (extracted to `tmp/273-base`, removed after) and on the tip. The title sets are equal, so the canonical delta is 0.
- **The two 272 scratch projects:** titles equal the `results.json` of `272-close-central-bank-id` and `272-close-central-recovery`.
- **The new project:** titles equal `273-05-two-project-2`.

## Closing runs (all at `d0916094c`)

In every run:
- `wrapper-exit` and `exit` were 0, and the run was not void;
- `preflight-failures` was 0;
- 0 unexpected, 0 skipped, 0 did not run;
- `e2e-spec-verdict.mjs` returned OK.

| # | Run dir (`tests/e2e-runs/`) | Flags | Project | Result | Preflight line |
|---|---|---|---|---|---|
| 1 | `273-close-invitation-contract` | none | `invitation-contract` | 18 passed, frontend and edge single | `E2E SERVED PROJECT OK …00e2` |
| 2 | `273-close-central-recovery` | `FRONTEND_PORT=5173`, both host flags | `scratch-central-recovery` | 6 passed, frontend and edge host | `… (host e2e.localhost)` |
| 3 | `273-close-central-bank-id` | `FRONTEND_PORT=5173`, frontend host flag | `scratch-central-bank-id` | 9 passed, frontend host, edge single | `… (host e2e.localhost)` |
| 4 | `273-close-two-project-isolation` | `FRONTEND_PORT=5173`, both host flags | `scratch-two-project-isolation` | 8 passed, frontend and edge host | `… (host e2e.localhost)` |

psql after runs 2–4 found the tenant zone back to NULL, and none of the following left behind:
- `localhost` hosts;
- test helpers;
- rows of `…273a01` or `…273b01`;
- `e2e-273-%` users;
- `TICKET-_-273-%` tickets.

The only rows left are run 4's own support-throttle windows. The throttle clear before the next run removes them.

## Plants

Every plant ran from a patch file, was reverted right after its run, and the tree was checked clean.

| Plant | What it leaks | Red run | Outcome |
|---|---|---|---|
| W1 | The dev server spawned in single mode | `273-01-w1-single-spawn-red-2` | Wrapper exit 6 at `resolution-by-host`; 0 tests started |
| W2 | The tenant host mapped to the default project | `273-01-w2-other-project-red-2` | Exit 6 at `database-mapping`, naming `…0001` and `…00e2` |
| W3 | The tenant host not mapped | `273-01-w3-unmapped-red-2` | Exit 6 at `database-mapping` ("maps no project") |
| P1 | An unkeyed cache in the root load | `273-03-p1-root-load-cache-red` | (1) 48/48 and (2) 4/4 answers crossed; (0), (3), (4), (5) green |
| P2 | A locale memo with one shared key | `273-03-p2-locale-memo-red` | (2) 16/96, (3) 24/48, (4) 70/192 crossed; (5) red; (0), (1) green |
| P3 | One i18n scope shared by concurrent requests | `273-03-p3-shared-i18n-scope-red` | (2) 77/96 crossed in the burst step; the one-at-a-time step and all other tests green |
| P4 | Admin admission cached per user | `273-04-p4-admission-cache-red-2` | (6) red: a foreign `/admin/<B>` answered 307 to the login page, not a bare 404; (0)–(5) green |
| P5 | The page's project from an unkeyed cache | `273-05-p5-page-project-cache-red-2` (suite project seeded) | (7) red at `lands in its own project`: both tickets landed in `…00e2`. (1), (2), (5) red; (0), (3), (4), (6) green |

Notes on the plants:
- **The first W3 run** (`273-01-w3-unmapped-red`) aborted at the checkout clause, naming no project. That led to fix `d4ea4061b`, which reads the database mapping first.
- **The first P5 run** (`273-05-p5-page-project-cache-red`, suite project empty) never reached the form.
- **The unit test of `projectChoices`:** two planted controls turned it red (the admin filter dropped; `current` taken from the first row).

## Operator answers as applied

| Item | Answer | Where |
|---|---|---|
| S1 | The full single-mode run moves to Phase 274 | ROADMAP SC3 dated note; 274's canonical-suite paragraph |
| S2 | All five plants are seen red | 273-03, 04, 05 |
| S3 | (b) A unit test of `projectChoicesFor`, plus browser 404s | 273-04 |
| P5 (handed back by 273-05) | (c) Seed the suite project for one run | 273-05 § P5 seeded run |

The other items are at ★; see `273-OPERATOR-ROUND.md` § Answers applied.

## Assumptions as found

| Id | Assumption | Outcome |
|---|---|---|
| A1 | Vite dev SSR shares module state across requests | Holds. P1's module cache, filled by global setup, was served to both projects |
| A2 | 3 rounds × 8 requests are enough for P3 to cross | Holds. 77 of 96 crossed on the first attempt |
| A3 | Under P4 the layout's answer is not a bare 404 | Holds. It was a 307 to the login page |
| A4 | The support form files for the page's project | Holds, by run. With the suite project seeded, P5's tickets landed in `…00e2` |
| A5 | Run cost | About 1–4 minutes per host-mode run; preflight aborts are shorter |
| A6 | The default project has no custom host | Holds (0 rows, checked before W2) |

## Hand-overs

- **To 274:**
  - `two-project-isolation.scratch.spec.ts` joins the canonical suite: opt-in, both host-mode flags, inventory row, `E2E-EXPECTED.json` decision. The ROADMAP 274 paragraph names it beside 271's and 272's scratch specs.
  - SC2's two-project host-mode spec is a run of that project.
  - The eight plant patches can be re-run there. Under P5, a seeded suite project is expected (as in the canonical suite).
  - The full single-mode run.
- **To the operator:**
  - The `CLAUDE.md` § E2E preflight sentence proposed in `273-01-SUMMARY.md` § Handed back.
  - The `CLAUDE.md` host-mode sentence naming `scratch-two-project-isolation`, proposed in `273-02-SUMMARY.md`.

## Pending operator review (reversible executor choices)

- **273-01:**
  - The host-mode gate reads the database mapping before the checkout clause (fix `d4ea4061b`), so W2/W3 record 0 preflight success lines.
  - The test's console capture is set up at module level, for the lint rule.
- **273-02:**
  - `project_for_host` is read anonymously over PostgREST, as global setup does, not with the service role.
  - No dependency for the new project (D-05).
- **273-03:** The P1 patch is three hunks in one file, and P2 uses double quotes.
- **273-04:**
  - `pageAnswer` reads the first answer of a redirect chain.
  - P4 is two hunks in one file, holding a closure map in the handle factory.
- **273-05:**
  - P5 is two hunks in one file.
  - The seeded P5 run's one-off scripts lived outside the repository.
  - The suite project's `app_settings.settings` row was saved and restored, because the canonical teardown does not restore it.
  - Mailpit keeps the green runs' notices; readers filter by ticket reference.
