---
phase: 245-category-and-question-management
plan: 14
subsystem: admin-app / question management entry points, phase close
tags: [admin, navigation, e2e, bundle, full-run]
requires: [245-01, 245-02, 245-03, 245-04, 245-05, 245-06, 245-07, 245-08, 245-09, 245-10, 245-11, 245-12, 245-13]
provides:
  - Questions entry in the Admin menu (AdminNav) and on the Admin front page
  - getAdminContext() in its own module, keeping the admin writer out of the voter bundle
  - Phase 245 full run 245-full: 1088/1088 against Expected 1088
affects: [AdminNav, Admin front page, Banner (shared header), contexts/admin]
tech-stack:
  added: []
  patterns:
    - A context getter lives apart from the context class when a component shared by every app reads it
key-files:
  created:
    - apps/frontend/src/lib/contexts/admin/getAdminContext.ts
    - .planning/workstreams/admin-content/phases/245-category-and-question-management/scripts/measure.mjs
    - .planning/workstreams/admin-content/phases/245-category-and-question-management/evidence/245-14-v220.md
    - .planning/workstreams/admin-content/phases/245-category-and-question-management/evidence/245-14-bundle.md
    - .planning/workstreams/admin-content/phases/245-category-and-question-management/evidence/245-14-expected.json
    - .planning/workstreams/admin-content/phases/245-category-and-question-management/evidence/245-14-full-run.md
  modified:
    - apps/frontend/src/lib/dynamic-components/navigation/admin/AdminNav.svelte
    - apps/frontend/src/routes/admin/(protected)/+page.svelte
    - apps/frontend/src/lib/contexts/admin/adminContext.svelte.ts
    - apps/frontend/src/lib/contexts/admin/index.ts
    - apps/frontend/src/lib/layouts/main/Banner.svelte
    - apps/frontend/src/lib/layouts/main/Banner.svelte.test.ts
    - apps/frontend/src/lib/layouts/main/Layout.svelte.test.ts
    - tests/tests/specs/admin/admin-questions.spec.ts
    - .planning/workstreams/admin-content/phases/245-category-and-question-management/evidence/245-applied-versions.txt
decisions:
  - "UI-SPEC N2: v2.20 (344913812, then d4fe5ccaf) has not changed the Admin front page or AdminNav since the merge base, so the front-page entry is a Button like its siblings, placed after Pending tasks; adminApp.questions.frontPage.description stays unused until a card layout exists"
  - "Q-19: the menu entry is a NavItem with icon list and adminApp.questions.title, directly after Pending tasks"
  - "The voter-bundle growth (T-245-57) was fixed rather than accepted: getAdminContext() moved to contexts/admin/getAdminContext.ts and Banner imports it there, so the root layout no longer pulls in the admin context class and writer"
  - "Expected full-run total 1088 = 1044 + 0 review-session deltas + admin-questions 42 + admin-a11y-scan 2, equal to the plans' projection"
metrics:
  duration: "about 3 h 5 min (13:15Z-16:20Z, including a container restart and a 64-min full run)"
  completed: 2026-12-14
  tasks: 3
  files: 16
---

# Phase 245 Plan 14: Question management entry points and the phase full run Summary

The Admin menu and the Admin front page now link to question management. The menu item and the front-page button are both named by `adminApp.questions.title` and placed after Pending tasks. Two tests proved them red, then green. The bundle check found admin writer code in every voter page through the shared header's `Banner`; the plan's mitigation applied, so that path was closed before the full run. The phase's complete run `245-full` then passed 1088 of 1088 against the expected 1088.

## Tasks and commits

| Task | Commit | What |
|------|--------|------|
| 1 RED | `0ec313176` | `test(245-14): failing questions entry tests`: `menu:` (en and fi) and `home:` in `admin-questions.spec.ts`, header bullets added |
| 1 evidence | `1ad40d838` | `docs(245-14)`: `245-14-v220.md`, `measure.mjs` copied unchanged from 241, the RED applied-versions line |
| 1 GREEN | `b112f359f` | `feat(245-14): questions entry in the Admin menu and front page` (additions only) |
| 2 fix | `168c454a7` | `fix(245-14): keep the admin writer out of the voter bundle` |
| 2 | `425b57d47` | `docs(245-14): full-run expectation`: `245-14-expected.json`, `245-14-full-run.md` (`Expected: 1088`), `245-14-bundle.md`, v2.20 merge notes. Committed and pushed before the full run |
| 2 | `fc16f81ce` | `docs(245-14)`: targeted-run applied-versions evidence |
| 3 | `3bdea3066` | `docs(245-14): phase full run`: verdict, per-project table, number check, MANAGE-01..06 map |

## v2.20 decision (245-14-v220.md)

`origin/feat/voter-production-readiness` = `344913812` at Task 1 (later `d4fe5ccaf`; the diff between the two over every relevant path is empty). Since the merge base `990f5f4ee`, v2.20 changed only `Header.svelte` and `Layout.svelte` (an `actions` snippet and `header.background`). It did not change the front page or AdminNav. The two-dot diff's AdminNav and front-page hunks are this branch's review-session changes seen in reverse. So: a **Button** in HEAD's column, and no conflict from this plan's two lines. Merge notes are recorded for `Banner.svelte`: take v2.20's version. Also for v2.20's `AdminTopBarActions.svelte`: change its `getAdminContext` import to `#lib/contexts/admin/getAdminContext.ts`, because it is exported from the same barrel as `VoterTopBarActions`. Otherwise the leak returns.

## E2E runs

| Run | HEAD | Result | Per-project count (`byProject`) | Delta in this plan |
|-----|------|--------|---------------------------------|--------------------|
| `245-14-red-admin-questions` | `b95ba11b4` + uncommitted RED spec | wrapper 1 (expected red) | admin-questions 42: 40 passed, **2 failed** (`menu:`, `home:`; locators found 0), 0 did not run | — |
| `245-14-admin-questions` | `168c454a7` | green, pins OK | admin-questions 42/42 (expected 42) | **+2** |
| `245-14-admin-contestants` | `168c454a7` | green, pins OK | admin-contestants 47/47 (expected 47) | 0 |
| `245-14-admin-access` | `168c454a7` | green, pins OK (run total 931 with its dependency chain, all passed) | admin-access 17/17 (expected 17) | 0 |
| `245-14-admin-a11y-scan` | `168c454a7` | **incomplete: the container restarted mid-run.** Kept, not evidence | — | — |
| `245-14-admin-a11y-scan-r2` | `425b57d47` (same code) | green, pins OK | admin-a11y-scan 16/16 (expected 16) | 0 (the +2 is 245-07's) |
| `245-14-admin-nomination-review` | `425b57d47` | green, pins OK | admin-nomination-review 47/47 (expected 47) | 0 |
| `245-14-admin-account-flows` | `425b57d47` | green, pins OK | admin-account-flows 25/25 (expected 25) | 0 |
| **`245-full`** | `fc16f81ce` | **wrapper 0, not void, restore ok, 64.2 min** | **total 1088, passed 1088**, failed 0, flaky 0, skipped 0, did not run 0; all 140 projects at their expected counts | — |

Every hold recorded applied versions `00001`…`00036` with `verdict=OK`.

**Full run vs expected:** 1088 = `Expected: 1088` = restack-full 1044 + review-session deltas 0 + admin-questions 42 (245-07 +4, 08 +9, 09 +11, 11 +7, 13 +9, 14 +2) + admin-a11y-scan 2 (245-07). This matches the plans' projected 1088 exactly; 245-10 and 245-12 added no tests, as planned, so there is no difference to explain. `project-pins.mjs` over all 140 projects against `restack-full` exited 0. ADDED: 44 titles, exactly this phase's (26 `admin-questions` tests, 16 `admin-questions` themed scans, 2 `admin-a11y-scan` `admin-questions-list` scans). REMOVED: none.

## Gates (exits)

| Gate | Exit |
|------|------|
| `yarn typecheck:tests` (before RED) | 0 |
| `yarn workspace @openvaa/frontend check` (GREEN; again after the fix) | 0 / 0 (0 errors, 0 warnings) |
| Frontend unit suite (GREEN; again after the fix) | 0 / 0 (482 files, 12,936 passed, 33 skipped) |
| `yarn lint:check` (at `b112f359f`) | 0 |
| `yarn lint:check` (after the fix) | 1 at first (`simple-import-sort/exports` in `contexts/admin/index.ts`), autofixed before the commit, then **0** |
| `yarn format:check` (at `b112f359f`; again after the fix) | 0 / 0 |
| `yarn test:unit` (whole repository, at `b112f359f`) | 0 |
| `yarn build` | 0 |
| `yarn workspace @openvaa/frontend build` (HEAD, FIX) | 0 / 0 |

## Bundle (245-14-bundle.md)

Measured with 241's `measure.mjs` on snapshots: A (phase start `c7aafea38`), B (A plus the phase's messages), HEAD (`b112f359f`) and FIX (`168c454a7`). This isolates the phase from the 242–244 changes since 241's record (voter closure 1,919,245 raw at `db3edc892`).

| | Voter JS raw / gzip | Admin-only JS raw / gzip |
|---|---|---|
| A | 1,950,922 / 586,494 | 244,599 / 83,561 |
| B | 2,052,988 / 610,832 | 244,599 / 83,601 |
| HEAD | 2,060,944 / 612,720 | 307,236 / 103,230 |
| **FIX** | **2,039,590 / 606,329** | 329,322 / 109,926 |

B − A (+102,066) is the message catalogue, which reaches voters by design. HEAD − B (+7,956) was admin code: `Banner.svelte` imported `getAdminContext` from the module that defines the context class, which imports `prepareAdminWriter` and so `SupabaseAdminWriter`. The phase's writer methods and their zod schemas rode on that pre-existing edge. After the fix, the voter closure is 13,398 bytes **below** B and holds neither the admin context nor the writer.

## Number check

No other ref carries `00035`/`00036`, a pgTAP `83-` file, or `OV013`. `feat/voter-production-readiness` `d4fe5ccaf` stops at `00027`; `akita-ship-wip` `cf200e601` stops at `00032` (details in `245-14-full-run.md`).

## Deviations from Plan

### Auto-fixed issues

**1. [Rule 2 - Threat mitigation T-245-57] Admin writer in the voter bundle**
- **Found during:** Task 2 (bundle measurement)
- **Issue:** Voter closure HEAD − B = +7,956 raw. The shared header `Banner.svelte` (root layout, node 0) imported `#lib/contexts/admin/index.ts`. That import reaches `adminContext.svelte.ts` → `prepareAdminWriter` → `SupabaseAdminWriter`, so every voter page loaded the admin writer, including this phase's question methods. The edge predates the phase.
- **Fix:** New `contexts/admin/getAdminContext.ts` holds the context key and `getAdminContext()`. `adminContext.svelte.ts` imports the key for `initAdminContext()`, and the barrel re-exports both. `Banner.svelte` imports the getter module directly, and the admin-context mocks in `Banner.svelte.test.ts` and `Layout.svelte.test.ts` follow it. The behaviour is the same.
- **Files:** the four source files and two tests above. **Commit:** `168c454a7`.
- **Guard note:** the plan's staged-path guard pattern `layouts/main/(Header|Layout)\.svelte` matched `Layout.svelte.test.ts` (a one-line mock path). `Header.svelte` and `Layout.svelte` themselves are untouched. Without the change, that test fails 8 tests because it renders the header in the admin app type.

**2. [Rule 3 - Blocking] Stale Docker firewall rules after a container restart**
- **Found during:** Task 2, after the session's container restarted mid-run (`245-14-admin-a11y-scan` left incomplete).
- **Issue:** `openvaa-stack-up` hung: Supabase Storage could not reach Postgres (`timeout expired`). The raw-table `PREROUTING` held two DROP rules for `172.18.0.10` (storage) and `172.18.0.9` (PostgREST) bound to `br-54127b94b545`, a bridge that no longer existed.
- **Fix:** Removed those two host iptables rules (`iptables -t raw -D …`). Storage connected, stack-up completed, and a later audit found no raw rule on a missing bridge. Host environment only; nothing in the repository changed.
- The incomplete run was kept and redone as `245-14-admin-a11y-scan-r2`.

**3. [Minor] Test-title quoting**
- The `menu:` title contains an apostrophe (`admin's locale`), so it is written `test("menu: …")`. The plan's literal check `grep -c "test('menu: \|test('home: "` counts 1. With either quote, the count is 2.

**4. [Plan path] Checkout**
- The plan's commands name `/home/user/voting-advice-application`. As instructed by the orchestrator, all work ran in `/home/user/wt-245` (branch `wt/245`), pushed to `feat/admin-content-editing`.

## Known Stubs

None. `adminApp.questions.frontPage.description` exists in the catalogue and is unused by design (UI-SPEC N2), until a card layout exists.

## Threat Flags

None. The new links grant nothing (T-245-56); `admin-access` was green.

## Operator items

- **v2.20 merge:** take v2.20's `Banner.svelte`. Change `AdminTopBarActions.svelte`'s import to `#lib/contexts/admin/getAdminContext.ts`, keep `getAdminContext.ts`, then rerun `measure.mjs` (`245-14-v220.md`).
- The front-page "Jobs Monitoring" literal is still unlocalized, as the plan specified.
- The stale-iptables failure mode after a container restart may recur. If `openvaa-stack-up` hangs on Storage, look for raw `PREROUTING` DROP rules on a missing `br-*`.

## Self-Check: PASSED

- Files: `getAdminContext.ts`, `measure.mjs`, `245-14-v220.md`, `245-14-bundle.md`, `245-14-expected.json`, `245-14-full-run.md` present.
- Commits `0ec313176`, `1ad40d838`, `b112f359f`, `168c454a7`, `425b57d47`, `fc16f81ce`, `3bdea3066` are present on `origin/feat/admin-content-editing`.
