---
phase: 273-two-project-isolation-proof
plan: 05
subsystem: e2e-harness
tags: [host-mode, edge-host-mode, multi-tenant, e2e, scratch-spec, support, planted-leaks, RES-05]
requires: ["273-04"]
provides:
  - "test (7) of two-project-isolation.scratch.spec.ts: tickets filed through the form on both tenant hosts at once, each in its own project, its own admin's queue and its own admin's mail, with the link on the central host"
  - "α's and β's notification opt-ins in beforeAll"
  - "plants/P5-page-project-cache.patch"
affects: [273-06, 274]
tech-stack:
  added: []
  patterns: ["a notice's absence is read only after the paired notice has arrived and both tickets' notification state is final"]
key-files:
  created:
    - .planning/workstreams/multi-tenant/phases/273-two-project-isolation-proof/plants/P5-page-project-cache.patch
  modified:
    - tests/tests/specs/_scratch/two-project-isolation.scratch.spec.ts
decisions:
  - "The queue is read through admin_support_tickets with each admin's own session, searched by the run tag both markers share, so one call proves both 'lists its own' and 'not the other's'."
  - "P5's ticket-path red is shown with the suite project seeded with e2e/base for one run (operator decision 2026-12-21, option (c)): the seed is the body of base.setup.ts run as a one-off script outside committed code, torn down by the body of base.teardown.ts, with the suite project's settings row restored and the two leaked tickets deleted with psql."
  - "Under P5 in an unseeded scratch run, the ticket path is never reached. The cache is primed by global setup with the suite project, which holds no elections outside a full run. Every page that reads the root data, on the tenant hosts and on the central host, then renders the root ErrorMessage, which offers no way to open the support form. Test (7) goes red at the page, not at `lands in its own project`, and A4 is not settled by this run. Recorded and handed back; no plant variant was invented."
metrics:
  started: 2026-12-21T12:05:00Z
  completed: 2026-12-21T12:40:00Z
  duration: ~35 min
  tasks: 2
  commits: 2
---

# Phase 273 Plan 05: Support tickets between two projects Summary

Test (7) files a support ticket through the form on `e2e-273-a.localhost` and one on `e2e-273-b.localhost` at the same moment, in two browser contexts. It passed in the green run, the first run of the full spec at 8 of 8. It shows that:
- each ticket lands in its own project;
- each admin's queue lists their own project's ticket and not the other's;
- each opted-in admin gets exactly one notice of their own ticket, with a link to it in the Admin App on `http://admin.localhost:5173`;
- neither admin gets a notice of the other project's ticket.

**Plant P5 turns test (7) red at `lands in its own project`, with the suite project seeded (operator decision 2026-12-21).** In the first P5 run the suite project was empty, so P5 never reached the support form: every page showed the root error message and (7) failed at the page load. The must-have was not met and the decision was handed back. The operator chose to seed the suite project with `e2e/base` for one more P5 run. In that run both tickets, the one filed on A's host and the one filed on B's, landed in the suite project. (7) went red with `the ticket filed on e2e-273-a.localhost lands in its own project`, and A4 is settled by a run. The must-have is **met**. See § P5 seeded run (operator decision 2026-12-21). The first run's record is kept below.

## Commits

| Task | Commit | Message |
|---|---|---|
| 1 | `992b2e5e7` | test(273-05): a support ticket stays in its project and notifies only its admins, in host mode |
| 2 | none | No test changed after the green run. |
| P5 seeded run | (docs) | docs(273-05): P5 seen red on the support path with the suite project seeded |

## Task 1: test (7) and the P5 patch

**`beforeAll`** (the hand-over from 273-02, D-07): after `createAdmins`, α opts in on A and β on B through `setContactOptIn`, each with their own access token. The tenant hosts are still mapped last. The opt-ins go when the projects and users are deleted (`ON DELETE CASCADE` on both foreign keys of `private.admin_contact_opt_ins`).

**Test (7)**, `two-project isolation: a support ticket lands in its own project and notifies only its own admins`:
1. **Filing.** `Promise.all` runs over two fresh contexts, each with `routeSupportFilings`, which gives every filing its own `cf-connecting-ip`. Each context opens `/` on its tenant host and checks the status is 200. It then opens the menu through `createVoterNav` and clicks the button `support.contactSupport` in the project's default locale (A `en`, B `fi`). The dialog is found by `support.title` in the same locale. Each context chooses `results`, types the marker `TICKET-<A|B>-273-<run tag>` followed by the host, sends, and reads the reference from `expectSent()`. The contexts are closed in `finally`.
2. **Projects.** `ticketsByMarker(service, own, marker)` equals `[reference]`, with the message `the ticket filed on <label>.localhost lands in its own project`. `ticketsByMarker(service, other, marker)` is empty.
3. **Queues.** `admin_support_tickets` is called with the admin's own token, the project, and a search for `273-<run tag>`, which both markers contain. It must equal `[own reference]`, with the message `<α|β>'s queue of <label> lists its own ticket and not the other's`.
4. **Notices.** First `expectNotifyState(…, 'sent')` for both tickets. Then, for each admin, a poll waits until their notice arrives, after which the test asserts that the admin has exactly one notice and that its text holds `${centralOrigin}/admin/<project>/support?ticket=<id>` at a word boundary. Only once both admins' notices have arrived does it assert that α has none of B's reference and β none of A's. That is the witness pattern (P14, T-273-17). There is no `waitForTimeout`.

The header list now has item 7, and "What it writes" names the opt-ins and the tickets. No planning path or plan id is cited.

**P5** is two hunks in `apps/frontend/src/routes/+layout.server.ts`:
- a module-level `let cachedProjectId: string | null | undefined`;
- `projectId:` returns the cached value, which is set from `locals.projectId ?? null` on first use.

As with P4, there are two hunks because the declaration has to sit outside `load`; it is one file and one leak. The patch passes `git apply --check`, and the tree was clean afterwards.

**Gates:**
- `yarn typecheck:tests`, `yarn lint:check` and `yarn format:check` all exit 0 (import order fixed by `eslint --fix` before the commit).
- The `--list` with both flags shows **8** tests, the ceiling.

## Task 2: runs

Every run used `FRONTEND_PORT=5173 PLAYWRIGHT_FRONTEND_HOST_MODE=1 PLAYWRIGHT_EDGE_HOST_MODE=1 tests/scripts/e2e-run.sh --run-dir tests/e2e-runs/<dir> --no-db-reset --no-watch --project scratch-two-project-isolation`. `support-throttle-clear.psql` ran before each one: `DELETE 0` before run 1, and `DELETE 6` before run 2, clearing the windows run 1 left. A process check before each run found no stray wrapper, Playwright or Vite process. The runs were made one at a time. Neither was void. Each preflight printed `E2E SERVED PROJECT OK …00e2 (host e2e.localhost)`, and both runs had `frontend_mode=host` and `edge_mode=host`.

| # | Run dir | Tree | wrapper-exit / exit | Result | Verdict |
|---|---|---|---|---|---|
| 1 | `273-05-two-project` | HEAD `992b2e5e7`, no plant | 0 / 0 | **8 passed** (48.0 s); expected 8, unexpected 0, skipped 0 | green. `e2e-spec-verdict.mjs --passed two-project-isolation.scratch.spec.ts`: `passed 8, failed 0, did not run 0` |
| 2 | `273-05-p5-page-project-cache-red` | HEAD + P5 | 1 / 1 | 5 failed, 3 passed (52.3 s); expected 3, unexpected 5, skipped 0. See the table below | The plan's verdict command **exits 1**: (6) is red, not green, and (7)'s failure lacks `lands in its own project`. The measured-outcome command (`--failed-test` for (7), `never cross` and `admits each admin…`, `--passed-test` for (0), (3) and (4)) exits 0: `passed 3, failed 5, did not run 0` |

**Revert check.** P5 was reverted (`git apply -R`) right after the wrapper exited. `git diff --quiet -- apps/frontend/src tests/scripts` passed.

**psql after each run** found:
- `tenant_zone` NULL
- 0 `*.localhost` rows in `project_domains`
- 0 `test_project_%` helpers
- 0 projects `…273a01`/`…273b01`
- 0 `e2e-273-%` users
- 0 opt-ins of those users
- 0 tickets marked `TICKET-_-273-%` anywhere
- 0 tickets in the suite project (under P5 nothing was filed)

The Mailpit notices of run 1 (two to α and β, plus one to each project's published contact `contact-<a|b>-273@example.org`) remain. Their subjects hold that run's references, and every reader of Mailpit filters by reference, so they cannot count in a later run.

### Run 2, test by test (P5)

| Test | Outcome | Measured cause |
|---|---|---|
| (0) both served on their own hosts | green | `data-project-id` and the host mapping are rendered from `event.locals` |
| (1) data and settings | **red**: `48 of 48 answers crossed`, each `no TWOPROJ-<P>-273; no contact-<p>-273` | the page data came from the suite project. `data-project-id` stayed correct, so only the loaded data was wrong |
| (2) translation overrides | **red** at the one-at-a-time step: titles `Election Compass` / `Vaalikone` / `Valkompassen` lack `APPNAME-<P>-273 <locale>` | the suite project's customization was loaded |
| (3) default locale | green | from `event.locals` |
| (4) locale subset | green | from `event.locals` |
| (5) hydrated pages | **red**: title `Vaalikone` lacks `APPNAME-B-273 fi` | as (2) |
| (6) Admin App admission | **red, not expected**: `locator('#email')` never visible on the central host's `/admin/login` | The central host's login request names no project, so its `projectId` should be `null`, and the root universal load should build no adapter. Under P5 it is the suite project. The root layout then reads that project's elections, finds none (it is not projectless and not closed), and renders `ErrorMessage` in place of the login form. Seen in the trace: `A DataProvider returned an invalid result.` and then `Error loading election data` in every context |
| (7) support tickets | **red, not at the expected line**: `the post-navigation focus reset never landed (… the page did not hydrate)` in `fileOnTenantHost` | Same cause on the tenant hosts. The trace's last frame of each context shows the root `ErrorMessage` ("Something went wrong, sorry!" / "Jotakin meni pieleen, anteeksi!") with the default contact. That screen has no support opener: `SupportModal` is mounted, but nothing on `ErrorMessage` opens it. No form was shown, so nothing was filed |

**Why this differs from the plan's model.** The plan, and research A4, assumed that under P5 the tenant pages would render the suite project and that (7)'s tickets would land there. That holds only when the suite project holds data. In this opt-in scratch run it has **0 elections and 0 constituencies**: global setup creates the project row, and no `data-setup-*` project runs. So the leaked project's page is an error screen, and every route on every host fails before the form.

**A4** (the form files for the page project) is therefore **not settled by a run**. From the code, it holds: `SupportForm.svelte:98` derives `projectId` from `page.data?.projectId ?? bodyProjectId()`, and `page.data.projectId` is what P5 replaces.

## P5 seeded run (operator decision 2026-12-21)

The operator chose option (c): seed the suite project for exactly one more P5 run, then tear the seed down. Nothing in the product, the spec or the harness changed.

**Seeding, reproduced from the canonical suite.** `data-setup-base` (`tests/tests/setup/shared/base.setup.ts`) calls `setupFromTemplate('e2e/base', { extraTeardownPrefix: ['e2e-perm-', 'e2e-bankauth-'] })` and then `removeIdentityProviderUsersAndEntities(new SupabaseAdminClient())`. `data-teardown-base` (`base.teardown.ts`) unregisters `TEST_CANDIDATE_EMAIL` and `TEST_TERMS_PENDING_CANDIDATE_EMAIL` and calls `runTeardownAsserted('test-e2e-base-', client)`. These two bodies were run, unchanged, as two one-off scratch scripts outside the repository. They import the committed helpers by absolute path and are run with `npx --no-install tsx` from `tests/`, with `SUPABASE_URL=http://127.0.0.1:54321`, `SUPABASE_SECRET_KEY` from the root `.env`, and `E2E_PROJECT_ID` unset. Unset, the id resolves to `…00e2`, the same as the wrapper's `e2e_project_id` in `env-posture.txt`. No committed helper was needed.
- The `scratch-two-project-isolation` project depends on nothing, so the seed carried into the run unchanged. Global setup only creates the project row, idempotently.
- `setupFromTemplate` REPLACEs the suite project's `app_settings.settings` row, and the canonical teardown leaves that row alone. So the row was saved before seeding and written back after the teardown.

**Runs.** Each run used `FRONTEND_PORT=5173 PLAYWRIGHT_FRONTEND_HOST_MODE=1 PLAYWRIGHT_EDGE_HOST_MODE=1 tests/scripts/e2e-run.sh --run-dir tests/e2e-runs/<dir> --no-db-reset --no-watch --project scratch-two-project-isolation`.
- Before each run:
  - `support-throttle-clear.psql` ran: `DELETE 0` before run 3, and `DELETE 3` before run 4, the windows run 3 left, cleared during the cleanup.
  - A process check found no stray wrapper, Playwright or Vite process.
- Each preflight printed `E2E SERVED PROJECT OK 00000000-0000-0000-0000-0000000000e2 (host e2e.localhost)`.
- Both runs had `frontend_mode=host` and `edge_mode=host`. Neither was void, and each ended with `restore: ok`.

| # | Run dir | Tree | Suite project | wrapper-exit / exit | Result | Verdict |
|---|---|---|---|---|---|---|
| 3 | `273-05-p5-page-project-cache-red-2` | HEAD `fb8989d4e` + P5 | `e2e/base` seeded (2 elections, 6 constituencies, 49 candidates, 10 organizations, 28 questions, 75 nominations) | 1 / 1 | 4 failed, 4 passed (47.2 s); observed_expected 4, unexpected 4, flaky 0, skipped 0 | both commands below exit 0: `passed 4, failed 4, flaky 0, skipped 0, did not run 0` |
| 4 | `273-05-two-project-2` | HEAD `fb8989d4e`, no plant, after the cleanup | empty again | 0 / 0 | **8 passed** (52.0 s); observed_expected 8, unexpected 0, flaky 0, skipped 0 | `node tests/scripts/e2e-spec-verdict.mjs tests/e2e-runs/273-05-two-project-2 --passed two-project-isolation.scratch.spec.ts`: `passed 8, failed 0, flaky 0, skipped 0, did not run 0`, exit 0 |

**Revert check.** P5 was reverted (`git apply -R`) as soon as the wrapper exited, and `git diff --quiet -- apps/frontend/src tests/scripts` passed. The same check passed again before run 4.

**Verdict of run 3.** The plan's own command (Task 2's `<action>`) now exits 0 as written:

```
node tests/scripts/e2e-spec-verdict.mjs tests/e2e-runs/273-05-p5-page-project-cache-red-2 --failed-test "a support ticket lands in its own project" --failure-contains "lands in its own project" --failed-test "never cross" --passed-test "both projects are served on their own hosts" --passed-test "the default locale never crosses" --passed-test "the locale subset never crosses" --passed-test "admits each admin to their own projects only"
```

The sharper command for the measured set names every red test and its failure text. It also exits 0:

```
node tests/scripts/e2e-spec-verdict.mjs tests/e2e-runs/273-05-p5-page-project-cache-red-2 --failed-test "a support ticket lands in its own project" --failure-contains "lands in its own project" --failed-test "data and settings never cross" --failure-contains "48 of 48 answers crossed" --failed-test "translation overrides never cross" --failure-contains "4 of 4 answers crossed" --failed-test "the hydrated pages never cross" --failure-contains "APPNAME-A-273 en" --passed-test "both projects are served on their own hosts" --passed-test "the default locale never crosses" --passed-test "the locale subset never crosses" --passed-test "admits each admin to their own projects only"
```

### Run 3, test by test (P5, suite project seeded)

| Test | Outcome | Measured cause |
|---|---|---|
| (0) both served on their own hosts | green | rendered from `event.locals` |
| (1) data and settings | **red**: `48 of 48 answers crossed`, each `no TWOPROJ-<P>-273; no contact-<p>-273` | the page data was the suite project's |
| (2) translation overrides | **red**: `4 of 4 answers crossed`; titles `Election Compass` / `Vaalikone` / `Valkompassen` lack `APPNAME-<P>-273 <locale>` | the suite project's customization was loaded (it has none, so the default app name shows) |
| (3) default locale | green | from `event.locals` |
| (4) locale subset | green | from `event.locals` |
| (5) hydrated pages | **red**: the title of e2e-273-a is `Election Compass – Election Compass`, not `/APPNAME-A-273 en/` | as (2) |
| (6) Admin App admission | **green**, as the plan predicted | Under P5, the central host's login page still reads the suite project's root data. With the project seeded, that data loads and the login form renders. The handle's 404s and landings do not read the root data. Run 2's red on (6) came from the empty suite project, not from admission |
| (7) support tickets | **red at the planned line**: `the ticket filed on e2e-273-a.localhost lands in its own project`, with expected `["8X9WTQX2"]` and received `[]` | Both forms opened and filed. Each filed for `page.data.projectId`, which P5 had fixed to the suite project. psql found both tickets in `…00e2`: `8X9WTQX2` (`TICKET-A-273-58cc03fb`, filed on `e2e-273-a.localhost`) and `BR9XJPP9` (`TICKET-B-273-58cc03fb`, filed on `e2e-273-b.localhost`). Both had `status open` and `notify_state no-recipient`, because the suite project has no opted-in admin, so no notice was mailed. **A4 holds:** the form files for the page data's `projectId` |

**Cleanup, with psql evidence.** A snapshot query was taken three times: before seeding, after the cleanup, and after run 4. It counted:
- `tenant_zone`
- `*.localhost` domains
- `test_project_%` helpers
- projects `…273a01`/`…273b01`
- `e2e-273-%` users and their opt-ins
- `TICKET-_-273-%` tickets anywhere, and tickets in the suite project
- the suite project's elections, constituencies, candidates, organizations, questions and nominations
- the md5 of its `app_settings.settings` and `customization`
- all auth users, all projects, support throttle rows, and `storage.objects`

1. **Tickets.** The service role cannot delete tickets, so the owner deleted them: `delete from public.support_tickets where project_id = '…00e2' and message like 'TICKET-_-273-58cc03fb%'` returned `8X9WTQX2` and `BR9XJPP9` (`DELETE 2`).
2. **Seed.** The `data-teardown-base` body ran (`tore down test-e2e-base-`, with `runTeardownAsserted` passing).
3. **Settings.** The saved `app_settings.settings` was written back (`UPDATE 1`). Its md5 went from `229f31a1…`, the seeded row, back to `8996dea9…`, the row before.
4. **Throttle.** `support-throttle-clear.psql` returned `DELETE 3`.

**After the cleanup the snapshot equals the one taken before seeding, line for line:**
- `tenant_zone` NULL
- 0 `*.localhost` domains
- 0 helpers
- 0 A/B projects
- 0 `e2e-273-%` users and 0 opt-ins
- 0 `TICKET-_-273-%` tickets and 0 tickets in the suite project
- the suite project's elections, constituencies, candidates, organizations, questions and nominations all 0
- settings md5 `8996dea9faec4f3b72b5cd2ca4167aca`, customization `{}`
- 2 auth users and 2 projects, as before
- 0 throttle rows
- `storage.objects` 327: 376 while seeded, so the 49 portraits went with the teardown

After run 4 the snapshot was the same, except for the 6 throttle windows that run 4's own filings opened. These are cleared before the next run, as before.

## Deviations from Plan

**1. [Outcome differs; handed back] P5 does not reach the support path in a scratch run.** Found in Task 2, run 2.
- **What was measured:** see above.
- **What the plan allowed:** the plan's "the outcome differs" clause lets me change the expectation only with the measured reason, and that reason is recorded here. But the must-have "(7) red with `lands in its own project`" cannot be met with P5 as specified while the suite project is empty.
- **Why I stopped there:** writing a different plant, or seeding the suite project for one run, would change the operator's S2 definition of P5 or the run's environment, so I handed it back instead (see Operator items).
- **Commits:** none besides Task 1. No test or product code changed after the green run, so no second green run was needed.
- **Resolution (2026-12-21):** the operator chose (c). The seeded run `273-05-p5-page-project-cache-red-2` turned (7) red at `lands in its own project`. The must-have is met; see § P5 seeded run.

**2. [Minor] P5 is two hunks in one file**, as P4 was (see Task 1).

## Operator items

1. **P5 and the ticket path. Decided 2026-12-21: (c), done.** See § P5 seeded run. The options as handed back:
   - **(a) ★ Carry P5's ticket-path red to Phase 274.** When the spec joins the canonical suite, `data-setup-base` seeds the suite project. P5's cache then serves the suite project's working pages, and (7)'s tickets land there, as the plan foresaw. Under P5 the plan's verdict for that run should also list (6) as red, for the reason measured here. This run is kept as the record that P5 turns the spec red ((1), (2), (5), (6), (7)).
   - **(b)** Accept this run as P5's red, with the verdict changed to the measured one (the second command above, which exits 0). RES-05's "a page project from an unkeyed cache is seen breaking the ticket path" then rests on the code reading of A4 only.
   - **(c)** Seed the suite project (`e2e/base`) for one more P5 run in 273, then tear it down. Under P5 the tickets then land in the suite project and need a psql delete afterwards, because the service role cannot delete tickets.
   - **(d)** A P5 variant whose unkeyed cache is primed by a tenant host, so that B's ticket lands in A. This is the sharpest cross-project leak, but it is a new plant definition (S2).
2. 273-02's CLAUDE.md sentence naming `scratch-two-project-isolation` still stands, unapplied.
3. **For Phase 274:**
   - Integrate `tests/tests/specs/_scratch/two-project-isolation.scratch.spec.ts` into the canonical suite. It is opt-in and needs both host-mode flags.
   - The five plant patches (`plants/P1`–`P5`) can be re-run there.

**Project test-count deltas against the last full run (`270.1-full-4`):**
- No canonical project changed: delta 0.
- The opt-in `scratch-two-project-isolation` now lists 8 tests, up from 7, at its ceiling.

**Projects whose path this plan changed:** `scratch-two-project-isolation` only. Its targeted green runs are `273-05-two-project` and, after the seeded P5 run and its cleanup, `273-05-two-project-2`. No product source was committed.

## Known Stubs

None.

## Threat Flags

None.
- Test (7) files through the public form and RPC.
- It reads the queue with each admin's own session.
- It reads Mailpit only through the reference-filtered fixtures.
- P5 touched `apps/frontend/src` only while its own run was in flight.

## Self-Check: PASSED

- Commit `992b2e5e7` is in `git log`.
- `plants/P5-page-project-cache.patch` exists and passes `git apply --check`.
- The run directories `tests/e2e-runs/273-05-two-project`, `273-05-p5-page-project-cache-red`, `273-05-p5-page-project-cache-red-2` and `273-05-two-project-2` exist.
- `git diff --quiet -- apps/frontend/src tests/scripts` passes.
- The plan's Task 2 verify passes in full, as written. Its `last` helper picks `273-05-two-project-2` and `273-05-p5-page-project-cache-red-2`, both verdicts exit 0, and the tree is clean. The first P5 run, without the seed, failed that verify (its P5 verdict exited 1, see Deviations). It is kept as a record.
