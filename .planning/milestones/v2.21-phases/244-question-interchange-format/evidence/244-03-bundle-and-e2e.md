# 244-03 evidence: voter bundle and targeted E2E

## Voter-bundle measurement

Script: 240-AUDIT § Measurement's `measure.mjs`, copied to the scratchpad. A census was appended: it lists the files of the voter JS closure and of all client JS that contain `openvaa-questions` or `cell_not_allowed_for_kind`. Each build ran `yarn build --filter='./packages/*'` (or `--filter=@openvaa/app-shared` after an app-shared-only change) and then `yarn workspace @openvaa/frontend build`, in `/home/user/wt-244`, on 2026-12-13.

| Build | Tree | Voter JS files | Voter JS raw | Voter JS gzip | Voter files with `openvaa-questions` | Voter files with `cell_not_allowed_for_kind` |
|---|---|---|---|---|---|---|
| 240 baseline | `8a68b5fa6` | 86 | 1,916,663 | 584,551 | (not measured) | (not measured) |
| A: before the root exports | `b67ff16d8` with the two new `export *` lines of `packages/app-shared/src/index.ts` removed | 86 | 1,916,867 | 584,278 | 0 | 0 |
| B: root exports as committed in Task 2 | `b67ff16d8` | 86 | 1,920,964 | 585,594 | 1 (`chunks/DxDkVbvb.js`) | 0 |
| C: after the mitigation | `a2f315760` | 86 | 1,916,871 | 584,445 | 0 | 0 |

- **Cost before the mitigation (B against A):** +4,097 raw and +1,316 gzip. The zod schema constructions and the type tuples were retained, because a top-level call is kept as a possible side effect. The table module's column objects and its `flatMap` were retained as well. The CSV reader and the table codes were already shaken out (`not_utf8`: 0 files, `cell_not_allowed_for_kind`: 0 files).
- **Mitigation, commit `a2f315760`:**
  - Every top-level zod construction in `questionInterchange.schema.ts`, the calls in its arguments included, is annotated `/* @__PURE__ */`.
  - The object spreads (`...SharedItemFields`, `...ScopeFields`) are replaced by named optional-field schemas, because the bundler keeps a spread as a possible getter call.
  - In `questionInterchangeTable.ts`, `QUESTION_TABLE_FIXED_COLUMNS` is built by a pure-annotated function, and `LEADING_ITEM_COLUMNS` is pure-annotated.
  - An intermediate attempt annotated only the outer calls and kept the spreads. It measured 1,918,676 / 584,902 with `openvaa-questions` still in a voter chunk, so the spread removal and the inner annotations are both needed.
- **Cost after the mitigation (C against A):** +4 raw and +167 gzip. No file in the voter closure, or in any client JS, contains `openvaa-questions` or `cell_not_allowed_for_kind`. The gzip difference comes from chunk content shifting between builds (the same 86 files, with different hashes), not from format code.
- **Against 240's baseline:** C is +208 raw and -106 gzip. Commits since `8a68b5fa6` (Phases 241, 242 and 243) also moved the closure, so A, built from this tree, is the reference for this plan's own cost.

## Targeted E2E: `voter-journey`

- Run dir: `tests/e2e-runs/244-03-voter-journey`, HEAD `a2f3157600c97908aaabf4e444b4d9a5779a2367`, the plan's last code commit.
- Hold: `flock -o /tmp/claude-0/openvaa-stack.lock bash -c 'cd /home/user/wt-244 && G=… && (edge runtime check) && yarn db:reset && $G 03-e2e-voter-journey with-00029 && tests/scripts/e2e-run.sh --run-dir tests/e2e-runs/244-03-voter-journey --project voter-journey --no-db-reset --no-watch'`, hold exit 0.
- Gate line: `2026-12-13T12:21:08Z a2f315760 03-e2e-voter-journey applied=[00001 … 00029] PASS`. All 29 versions were applied, `00028` among them (committed on HEAD) and `00029` last.
- Wrapper exit 0, no `VOID-host-suspend.txt`, preflight failures 0, restore ok.
- `summary.json` counts: total 5, passed 5, failed 0, flaky 0, skipped 0, didNotRun 0. These include the base setup and teardown.
- `voter-journey` project: 3/3 passed.
- **Delta against the last full run on record** (`/home/user/wt-243/tests/e2e-runs/243-full/summary.json`, `byProject['voter-journey']` total 3, passed 3): **0**.
- **Title pins:** the same three titles as 243-full, each `expected`:
  - `specs/voter/voter-journey.spec.ts > full voter journey end-to-end`
  - `specs/voter/voter-journey.spec.ts > all-min ranks POLAR_MIN above POLAR_MAX; a mid number answer shifts both scores monotonically without flipping the ordering`
  - `specs/voter/voter-journey.spec.ts > re-ranking the ranking question lowers the scores of the candidates who ranked it otherwise, keeps their order, and restoring it restores the scores`
