# 246-17 — Bundle re-measure after the separate-modules build

## Method

- Scripts: `P246/scripts/measure.mjs apps/frontend` (as 246-15) and `P246/scripts/voter-grep.mjs apps/frontend <marker>...` (new; the same voter closure and admin-only set as `measure.mjs`, then which files of each contain each marker).
- Two snapshots in the one checkout, differing only in `packages/app-shared/tsup.config.ts` and `packages/app-shared/package.json`:
  - **pre** = both files from `25b4c22a6` (the parent of `feat(246-17)` `06ed76e2d`): single entry `src/index.ts`, no `sideEffects`. `git restore --source=06ed76e2d^ --staged --worktree -- <two files>`, then `yarn build --filter='./packages/*'`, `yarn workspace @openvaa/frontend paraglide:compile`, `yarn workspace @openvaa/frontend build`. `measure.mjs` output stored as `246-17-measure-pre.json`.
  - **post** = both files restored from HEAD (`06ed76e2d`), built the same way. `git status --porcelain` afterwards listed only this plan's two new untracked evidence/script files.
- Builds copied to `/tmp/claude-0/246-17-bundle/{pre,post}/build`.

## Totals

| | Voter JS closure files / raw / gzip | Admin-only JS files / raw / gzip | app.css raw / gzip | Nodes (voter / admin) |
|---|---|---|---|---|
| 246-15 HEAD `cb437dddd` | 86 / 2,137,463 / 631,477 | 51 / 382,509 / 124,609 | 186,172 / 30,492 | 73 (20 / 22) |
| pre (single-file app-shared) | 86 / 2,137,463 / 631,478 | 51 / 382,546 / 124,622 | 186,172 / 30,492 | 73 (20 / 22) |
| post (separate modules) | 89 / 2,132,811 / 630,646 | 51 / 387,563 / 126,390 | 186,172 / 30,492 | 73 (20 / 22) |
| post − pre | +3 / **−4,652** / **−832** | 0 / +5,017 / +1,768 | 0 / 0 | 0 |

All client JS: pre 258 files / 2,746,864 raw; post 261 / 2,747,511 (+647 raw: chunk boundaries and import lines). The voter closure has three more, smaller files because Rolldown now places app-shared modules by the entries that use them instead of one shared chunk; the admin-only set takes the code the voter closure dropped.

## Markers

Marker choice (schema markers read from the pre build's app-shared chunk `DSjeLWV6.js`, where they appear as `candidate_count:F().int().nonnegative(),organization_count:…` and `{category_id:uf,question_ids:L(uf).max(lf)}`):

- `The stored rows repeat an id.` — `orderKeys` only (246-15's marker).
- `candidate_count`, `organization_count` — in `packages/*/src` and `apps/frontend/src` (non-test, excluding generated `supabase-types`) only `questionAdmin.schema.ts` (`QuestionAnswerCountsSchema`) and `supabaseAdminWriter.ts`.
- `question_ids` — only `questionAdmin.schema.ts` (`QuestionReorderPayloadSchema`), `supabaseAdminWriter.ts` and `lib/admin/questions/reorderModel.ts`.
- Not strictly unique to the schema, so two controls show the other sources are admin-only: `admin_question_answer_counts` and `admin_reorder_questions` (RPC names only `supabaseAdminWriter.ts` uses) have 0 voter hits in both snapshots. A voter hit for the schema markers can therefore only come from `questionAdmin.schema.ts`.

| Marker | pre voter | pre admin-only | post voter | post admin-only |
|---|---|---|---|---|
| `The stored rows repeat an id.` | 1 (`chunks/DSjeLWV6.js`) | 0 | **0** | 1 (`chunks/C8zGfIn7.js`) |
| `candidate_count` | 1 (`DSjeLWV6.js`) | 1 | **0** | 1 (`C8zGfIn7.js`) |
| `organization_count` | 1 (`DSjeLWV6.js`) | 1 | **0** | 1 (`C8zGfIn7.js`) |
| `question_ids` | 1 (`DSjeLWV6.js`) | 2 | **0** | 2 (`C8zGfIn7.js`, `nodes/40.RWavbajq.js`) |
| `admin_question_answer_counts` (control) | 0 | 1 | 0 | 1 |
| `admin_reorder_questions` (control) | 0 | 1 | 0 | 1 |

Pre, the `orderKeys` marker had no admin-only hit because its only copy was the shared app-shared chunk the voter root layout loads; post, it lives in the admin-only chunk with the admin writer.

**Verdict:** `orderKeys` is absent from the voter closure (0 voter hits, 1 admin-only hit) and the question admin schemas are absent too (0 voter hits for all three schema markers); the voter closure shrank by 4,652 bytes raw / 832 gzip against the pre-split build (2,137,463 → 2,132,811). No stop condition fired; no operator item.

## Gates

After the build change and the docs (HEAD `06ed76e2d` + this plan's uncommitted docs):

- yarn build exit=0
- yarn lint:check exit=0
- yarn format:check exit=0
- frontend check exit=0 (svelte-check: 4315 files, 0 errors, 0 warnings)
- yarn test:unit exit=0 (27/27 tasks; app-shared 570 incl. the 4 build-probe cases; dev-seed 1361 incl. `tests/turboBuildInputsGate.test.ts` 14/14; frontend 13493 passed / 33 skipped)
- docs build exit=0
- assert:comment-hygiene exit=0
- `npx turbo run build --filter=@openvaa/app-shared` twice, both exit 0; second run:

```
Cached:    4 cached, 4 total
  Time:    68ms >>> FULL TURBO
```
