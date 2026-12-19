# 246-15 — Bundle measurement

## Method

- Script: `P246/scripts/measure.mjs apps/frontend` (copied by 246-01 from 245), after a production build.
- As in `245-14-bundle.md`, the phase is isolated by snapshots that share everything outside the phase's paths. Paths swapped: `apps/frontend/src packages/app-shared/src packages/data/src packages/supabase-types/src apps/frontend/messages apps/frontend/project.inlang/settings.json`.
  - **A** = the phase's start, `8d9600367` (`docs(state): begin phase 246 execution`; parent of the first 246 commit `5b4e8487c`): `git restore --source=8d9600367 --staged --worktree -- <paths>`, then `yarn build --filter='./packages/*'`, `yarn workspace @openvaa/frontend paraglide:compile`, `yarn workspace @openvaa/frontend build`.
  - **B** = A's sources with the phase's messages (`apps/frontend/messages`, `project.inlang/settings.json`, `src/lib/types/generated/translationKey.ts` restored from HEAD), built the same way.
  - **HEAD** = `cb437dddd` (code as of `b797fdad7`), everything restored from HEAD, built the same way. `git status --porcelain` afterwards listed only `246-applied-versions.txt` (this plan's gate line).
- Builds copied to `/tmp/claude-0/246-bundle/{A,B,HEAD}/build`; driver `/tmp/claude-0/s/532302628273/scratchpad/bundle.sh`.

## Totals

| | Voter JS closure files / raw / gzip | Admin-only JS files / raw / gzip | app.css raw / gzip | Nodes (voter / admin) |
|---|---|---|---|---|
| 245 FIX `168c454a7` (245-14 record) | 86 / 2,039,590 / 606,329 | 49 / 329,322 / 109,926 | 186,126 / 30,485 | 71 (20 / 20) |
| A (phase start) | 86 / 2,039,128 / 606,113 | 49 / 329,322 / 109,909 | 186,126 / 30,485 | 71 (20 / 20) |
| B (A + phase messages) | 86 / 2,134,953 / 630,623 | 49 / 329,322 / 109,953 | 186,126 / 30,485 | 71 (20 / 20) |
| HEAD `cb437dddd` | 86 / 2,137,463 / 631,477 | 51 / 382,509 / 124,609 | 186,172 / 30,492 | 73 (20 / 22) |

`bitsUiFiles` 0 everywhere. A equals the 245 record within 462 bytes (unrelated changes between 245-14 and the phase start).

## Reading

1. **B − A = +95,825 raw / +24,510 gzip: the message catalogue.** `t()` imports the whole compiled Paraglide catalogue, so the 126 `adminApp.questions.editor.*` keys in 7 locales reach the voter closure by design, as 241 and 245 recorded for theirs.
2. **HEAD − B = +2,510 raw / +854 gzip, file count equal.** Matched file by file (sizes of the 86 closure files):
   - `@openvaa/data` chunk `DE8o5gz8.js` → `CuUV5wBf.js` (**−16**): 246-02's category-first ordering. The one change the plan allows.
   - `entry/app.*.js` (**+570**): SvelteKit's client route manifest, which lists every route; the two new admin pages (`questions/new`, `questions/[questionId=uuid]`) add entries. Inherent to any new route (as 245 recorded).
   - route-gate chunk `DVfrWBCn.js` → `BLIqUc1B.js` (**+50**) and `nodes/7` renumbered (**+5**): the gate table's entries for the two new `ROUTE` constants. Inherent to new routes.
   - `DMs7dDuO.js` → `B8gqInum.js` (**+29**): renamed-hash import lines.
   - **shared chunk `BPyIffe_.js` → `DSjeLWV6.js` (+1,870): admin code. Diagnosed below.**
3. **The shared chunk.** It holds the `@openvaa/app-shared` module. Its growth is
   - **~1,550 bytes: the whole `orderKeys` utility** (`keyBetween`, `evenKeys`, `diffToMoves` and helpers; `RangeError("The stored rows repeat an id.")` is in it). No voter node imports `orderKeys`; there is no import edge to cut. The mechanism: `@openvaa/app-shared` ships as a single ESM file (`tsup` entry `src/index.ts` → `dist/index.js`), so Rollup sees it as one module and places it in one chunk; tree-shaking is global, so every statement any entry uses — here `supabaseAdminWriter.ts`'s `keyBetween`/`diffToMoves`, admin-only — is emitted into that chunk, which the voter's root layout loads. The writer itself is not in the voter closure (`admin_reorder_questions`, `JobPollingService`, `admin_question_answer_counts` match 0 voter files at HEAD; `semanticDiff` and `invalid_number` match 0).
   - ~135 bytes: the `custom_data`/`allow_open`/`required` extension of the question admin schema (`questionAdmin.schema.ts`), the same mechanism.
   - ~100 bytes: `ROUTE.AdminAppQuestion` and `ROUTE.AdminAppQuestionNew`, inherent to the new routes.
   - The rest: renamed minifier identifiers.
   - 245-14 recorded the same mechanism for its question admin schemas (+1,403, accepted there); its one fix was an import edge (`Banner.svelte` → admin context).
4. **Admin-only set: +2 files, +53,187 raw / +14,656 gzip** (B → HEAD): the two editor route nodes and their chunks (form, choices, translations, preview, semantic diff, leave guard).

## Verdict

**Voter growth beyond 246-02: found, not fixed — operator decision returned as a checkpoint.** Apart from the catalogue (by design), the route manifest and route constants (inherent to new routes) and 246-02's −16 bytes, the voter closure carries ~1.7 KB raw (`orderKeys` ~1,550, the schema extension ~135) of admin-only code through `@openvaa/app-shared`'s single-file build. There is no import edge to cut: removing it means either moving `orderKeys` out of `@openvaa/app-shared` into an admin-only frontend module, which reverses the operator's D-06 placement ruling, or changing `@openvaa/app-shared`'s build to emit separate modules, which changes the package shape for every consumer. Both are the operator's call; the plan's full run waits for it, since a code fix would invalidate a run made before it.
