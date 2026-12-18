# 245-14 — Bundle measurement (T-245-57)

## Method

- Script: `P245/scripts/measure.mjs`, copied unchanged from `P241/scripts/measure.mjs` (`cmp` equal). Run as `node $P245/scripts/measure.mjs apps/frontend` after `yarn workspace @openvaa/frontend build`.
- The latest earlier record, `241-09-bundle.md`, measured at `db3edc892` (HEAD voter closure 1,919,245 raw / 584,749 gzip, 21 voter nodes). Phases 242-244 and the review session changed non-admin code since then (this tree has 20 voter nodes), so a difference from that number is not this phase's. As in 241, the phase is isolated by snapshots that share everything outside the phase's paths:
  - **A** = the phase's start, `c7aafea38` (execution-start HEAD in `245-baseline.md`; every commit after it on this branch is a 245 commit): `git restore --source=c7aafea38 --staged --worktree -- apps/frontend/src packages/app-shared/src packages/supabase-types/src apps/frontend/messages apps/frontend/project.inlang/settings.json`, then `yarn build --filter='./packages/*'`, `paraglide:compile`, frontend build.
  - **B** = A's sources with the phase's messages (`apps/frontend/messages`, `project.inlang/settings.json`, `translationKey.ts` restored from HEAD), built the same way.
  - **HEAD** = `b112f359f` (the entries' commit), everything restored from HEAD, built the same way. `git status --porcelain` afterwards listed only this plan's two uncommitted evidence files.
  - **FIX** = `168c454a7` (after the fix below), built and measured the same way. (The build ran one `eslint --fix` before the commit, which reordered two `export` lines in `contexts/admin/index.ts`; the bundle is unaffected by export order.)
- Builds copied to `/tmp/claude-0/245-bundle/{A,B,HEAD,FIX}/build`; driver script `/tmp/claude-0/s/532302628273/scratchpad/bundle.sh`.

## Totals (`largest` lists dropped)

| | Voter JS closure files / raw / gzip | Admin-only JS files / raw / gzip | app.css raw / gzip | Nodes (voter / admin) |
|---|---|---|---|---|
| A (phase start) | 86 / 1,950,922 / 586,494 | 42 / 244,599 / 83,561 | 185,331 / 30,380 | 68 (20 / 17) |
| B (A + phase messages) | 86 / 2,052,988 / 610,832 | 42 / 244,599 / 83,601 | 185,331 / 30,380 | 68 (20 / 17) |
| HEAD `b112f359f` | 86 / 2,060,944 / 612,720 | 48 / 307,236 / 103,230 | 186,126 / 30,485 | 71 (20 / 20) |
| **FIX `168c454a7`** | **86 / 2,039,590 / 606,329** | 49 / 329,322 / 109,926 | 186,126 / 30,485 | 71 (20 / 20) |

`bitsUiFiles` 0 everywhere.

## Reading

1. **B − A = +102,066 raw / +24,338 gzip: the message catalogue.** `t()` imports the whole compiled Paraglide catalogue, so the phase's `adminApp.questions` messages (7 locales) reach the voter closure by design, as 241 recorded for its own messages.
2. **HEAD − B = +7,956 raw / +1,888 gzip, file count equal: growth from admin code. Diagnosed.**
   - `chunks/qfuAH3PA.js` 16,199 → `chunks/_7yW-iRT.js` 21,526 (**+5,327**): the admin context module with the admin writer (`JobPollingService`, `AdminContextProvider`, `SupabaseAdminWriter`; at HEAD also `admin_reorder_questions`, `admin_question_answer_counts` and the phase's other question methods). It is in the root layout's (node 0) static imports.
   - The shared chunk `Bnrp1VQb.js` → `BPyIffe_.js` (**+1,403**): the zod array/object parsing that the writer's new question schemas (`@openvaa/app-shared` `questionAdmin.schema.ts`) use, and the four new `ROUTE` constants.
   - `entry/app.*.js` (**+963**): SvelteKit's client route manifest, which lists every route; the three new admin pages add their entries. Inherent to any new route.
   - The rest (+263) is renamed-hash import lines in other chunks.
   - **The edge:** `lib/layouts/main/Banner.svelte`, the shared header present on every page, imported `getAdminContext` from `#lib/contexts/admin/index.ts`, whose `adminContext.svelte.ts` defines the context class and imports `prepareAdminWriter` → `#lib/api/adminWriter.ts` → `SupabaseAdminWriter`. The edge predates the phase (A already has the writer chunk in the voter closure, 16,199 bytes); the phase's writer methods rode on it.
3. **The fix (`168c454a7`):** the context key and `getAdminContext()` moved to `contexts/admin/getAdminContext.ts`, which imports only `defineContext` and a type; `adminContext.svelte.ts` imports the key for `initAdminContext()`; the barrel re-exports both as before; `Banner.svelte` imports the getter module directly (its two unit tests' mocks follow it). No behaviour change: the same context key, the same guards.
4. **FIX − B = −13,398 raw / −4,503 gzip**, FIX − A = +88,668 raw / +19,835 gzip (the catalogue only). The voter closure no longer holds the admin context or the writer at all: none of node 0's static imports contains `admin_reorder_questions`, `AdminContextProvider` or `JobPollingService`; the one file that matches `admin_jobs` is the `@openvaa/app-shared` table-name map (`adminJobs: 'admin_jobs'`), present at A. The admin-only set grew by the one chunk that now carries the context and writer (48 → 49 files).

## Verdict

The voter chunk set does not grow from this phase's code: at FIX the voter closure is 13,398 bytes smaller than the phase-start sources with the phase's messages (B), and its growth over A is the message catalogue alone. The pre-existing writer leak through `Banner` is closed. v2.20 (`344913812`) replaces Banner's per-app context reads with an `actions` snippet each app's layout supplies; when it merges, take v2.20's `Banner.svelte` and drop the `getAdminContext` import there, and keep the `getAdminContext.ts` module (the barrel's export of it is unchanged).
