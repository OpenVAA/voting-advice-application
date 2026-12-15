# Phase 254: Milestone Code Debt - Research

**Researched:** 2026-12-14, at `01b252c07` (code tree equal to `253-final`'s head `bf51269ff`)
**Confidence:** HIGH for the measured facts below; MEDIUM for the two diagnoses that plans 01 and 02 must still run.

## Branch overlap (D-14)

Measured with `git diff --name-only origin/akita-ship-wip...origin/<branch>`. None of the three branches contains `cf200e601` yet; v2.20 and v2.21 restack later.

| File this phase touches | v2.20 `feat/voter-production-readiness` (`3359c2c4b`) | v2.21 `feat/admin-content-editing` (`fc16f81ce`) | multi-tenant `feat/multi-tenant-foundations` (`41c647488`) |
|---|---|---|---|
| `apps/supabase/scripts/lint-schema.mjs` | | changed (hunk at line 46, the allow-lists) | changed (same hunk) |
| `.github/workflows/main.yaml` | changed | | changed |
| `apps/frontend/package.json`, `yarn.lock` | changed | | |
| `OpinionQuestionInput.svelte`, `Video.svelte` | changed | | |
| `contestant/tasks/taskState.ts` (+ test), profile `+page.svelte`, question `+page.svelte` | changed | | |
| `dev-seed/src/templates/default.ts`, `_helpers/buildMinimal.ts`, `e2e/base.ts` (111 lines), `e2e/perm/perm-question-video.ts` | changed | | |
| `tests/playwright.config.ts` | changed | changed | changed |
| `tests/tests/specs/voter/voter-journey.spec.ts`, its fixture | changed | | |
| `hooks.server.ts`, `lib/supabase/server.ts`, `links.ts`, `i18n/overrides.ts`, `closedReason.ts`, `supabaseDataWriter.ts`, `contestantReachUrl.ts`, `selectionOrder.test.ts`, `ConstituenciesGenerator.ts`, `ctx.ts`, `emitters/answers.ts`, `.lintstagedrc.json`, `apps/frontend/turbo.json`, `vite.config.ts` | | | |

Migrations on the branches: v2.20 00026-00027, v2.21 00033-00036, multi-tenant 00027-00032. This phase plans none.

## Item findings

### 1. 253 review IN-01..IN-04
`253-REVIEW.md` gives file, line and fix for each: `closedReason.ts:10-24` (unused `ClosedReasonKey`, `ClosedReasonEntityType` restating `ServedEntityType` from `@openvaa/app-shared`), `supabaseDataWriter.ts:576-585` (`first_name`/`last_name`/`sort_order` renamed by hand; `COLUMN_MAP` is exported by `@openvaa/supabase-types` and used by `utils/mapRow.ts`), `tests/tests/utils/contestantReachUrl.ts:8-10` (unanchored; `/api/contestant/...` matches), `selectionOrder.test.ts:524-554` (no both-filters case with a non-empty result).

### 2. lint-schema `DATABASE_URL`
`apps/supabase/scripts/lint-schema.mjs:28`: `process.env.DATABASE_URL || 'postgresql://postgres:postgres@127.0.0.1:54322/postgres'`. `lint:schema` runs through `scripts/stack-slot.sh exec`, which exports `DATABASE_URL` only when the checkout has a slot (`scripts/lib/stack-slot.sh` `stack_slot_env`). Without a slot (CI, the shared stack) it is unset and the default applies. The script runs at import, so a testable seam is a small module (`apps/supabase/scripts/lib/databaseUrl.mjs`); `apps/supabase/vitest.config.ts` includes `scripts/**/*.test.ts`.

### 3a. data/matching `examples/` and `tools/` typecheck
Measured with a throwaway config extending each `tsconfig.test.json` (removed afterwards): data with `examples/**/*` and `tools/**/*` exits 0; matching with `examples/**/*` fails with two errors, both in `packages/matching/examples/example.ts`:
- `(30,9) TS2353: 'matchableQuestions' does not exist in type 'MatchableQuestionGroup & { label: string; }'`
- `(70,38) TS2339: Property 'entity' does not exist on type 'Match<Candidate, ...>'`
Matching has no `tools/`. The example is CLAUDE.md's named debugging entry point (`tsx examples/example.ts`), so it is fixed, not excluded.

### 3b. CI "Print the edge runtime's log"
`.github/workflows/main.yaml:623-625` runs `docker logs --timestamps supabase_edge_runtime_openvaa-local` on failure. By then the wrapper has stopped `supabase functions serve` and restored the stack, so the container is fresh. The run's functions log is `tests/e2e-runs/ci/idp-functions.log` (`tests/scripts/e2e-run.sh:1037`), which the job uploads. `infra/scripts/main-e2e-workflow.test.ts` (`edge-log-on-failure`, `LOG_STEP` at line 26, checks at 68-72, a case at 110) pins the step as it is.

### 4. Turbo paraglide cache entry — cause found
The bad entry still exists: `.turbo/cache/cbbcb3c4e2002df1` (meta: sha `e74373e81`, duration 10.7 s; every other frontend build entry took 12.7-26 s). Its manifest holds 10 Paraglide files where a sound entry holds 1211-1216; its `messages/_index.js` is 95 bytes, `/* eslint-disable */` plus the `LocalizedString` typedef and no message, and its `messages.js` re-exports that empty index. All files are stamped 2026-12-12T10:04:11Z.

`apps/frontend/project.inlang/settings.json` loads its two plugins from jsDelivr (`modules: ["https://cdn.jsdelivr.net/npm/@inlang/plugin-message-format@4/...", ".../plugin-m-function-matcher@2/..."]`). The module cache `project.inlang/cache/` is ignored by git (the project's own `.gitignore`: everything except `settings.json`). The project's generated `.gitignore`, `.lix`, `.meta.json` and `README.md` are stamped 2026-12-12 10:04, the same minute as the bad entry; `cache/` was created on 2026-12-13. Reading: in a fresh checkout the first compile fetched the plugins from the CDN, the fetch failed (this host reaches the internet through a proxy), the inlang SDK loaded the project without its message-format plugin, Paraglide compiled zero messages without failing, `vite build` succeeded (a missing `m.*` export is not a build error), and Turbo cached the result under a key that does not cover the CDN or `project.inlang/cache/`. The same key then replayed the empty catalogue until `--force`.

Plan 05 must confirm this by reproduction (compile into a scratch outdir with the CDN unreachable and no module cache, compare with the cached 95-byte file) before fixing. A failed task is never cached, so failing the compile on an empty catalogue closes the poisoning. CI's `paraglide:compile` step (`main.yaml:491`) and every fresh checkout fetch the same CDN.

Paraglide's output depends on the writer: the dev server writes locale modules (today's `src/lib/paraglide/messages/_index.js` is 1.7 MB and the directory holds 6 entries), a build writes message modules (1211+ files, `_index.js` about 71 KB). A guard must not count files; it should check the compiled message count or the project's load errors.

### 5. dev-seed dates (D-01)
28 sites now (the todo counted 22): `grep -rn "election_date: '2026-06-15'" packages/dev-seed/src` — `default.ts` 1, `_helpers/buildMinimal.ts` 1, `e2e/base.ts` 2, and 14 perm templates (perm-2e-asymmetric 2, perm-2e-shared 2, perm-analytics-tracking 1, perm-candidate-editing 1, perm-contestant-nominations 3, perm-disable-election-1co 2, perm-disable-election-2co 2, perm-disjoint-1co 2, perm-interactive-info 1, perm-not-located-2e2cg 2, perm-org-matching 1, perm-organization-editing 1, perm-question-video 1, perm-startfromcg 2, perm-unnominated-entities 1). No template sets `refDate`. `SEED_REF_DATE = '2027-01-01T00:00:00.000Z'` (`ctx.ts:26`), exported from `src/index.ts:77`.

No pin anywhere outside the templates: `git grep -n 2026-06-15 -- ':!.planning'` has only the template literals, and `tests/` has no `election_date`/`electionDate`. The date renders only on the voter info page (`routes/(voters)/info/+page.svelte:48`, `dynamic.info.dateInfo`). The visual baselines (`tests/tests/specs/visual/__screenshots__/`) are voter results and contestant preview, desktop and mobile; `visual-regression` is opt-in (`PLAYWRIGHT_VISUAL`, CI job `e2e-visual`), so plan 06 checks whether either screen renders an election date before claiming the baselines are unaffected.

Date-of-birth wrinkle: `emitters/answers.ts:80` draws every `date` answer with `faker.date.recent({ refDate })`, so a generated date of birth lands days before 2027-01-01. The only `date` question is `e2e/base`'s `[qu-info-date]`, pre-answered `'1980-06-15'` (`base.ts:250`), so no built-in template emits a generated date answer today.

### 6. `con_` namespace
`default.ts:75-79` writes `con_01`..`con_05`; `ConstituenciesGenerator.ts:49` emits `${externalIdPrefix}con_${String(i).padStart(2, '0')}` from `i = 0`. Outside `default.ts` the ids appear only in comments (`defaults/alliances-override.ts:85`, `defaults/nominations-override.ts:12,132,168`); `nominations-override.ts` reads constituencies "in ref order", so the order of the five rows must stay. `default.ts:21` already states the convention (semantic for hand-authored, zero-padded for generated).

### 7. `e2e/base` literal prefix
`base.ts:363` `externalIdPrefix: ''`, and 613 literals of the form `'test-e2e-base-…'` in the file (row ids, refs and answer-map keys). The perm templates' discipline (for example `perm-2e-shared.ts:7,27`): `externalIdPrefix: P`, row `external_id`s bare, refs written with the prefix. Every generator prepends the prefix to a fixed row's `external_id` (`ConstituenciesGenerator.ts:41`). With `P = 'test-e2e-base-'` and the row ids stripped of it, the ids written to the database are unchanged; only the rows' own `external_id` fields change, never a ref object's (`parent`, `election`, …) or an answer-map key. The equivalence must be proven on the emitted rows, not assumed. v2.20 changes 111 lines of `base.ts`, so the conversion is done by a recorded codemod that the v2.20 restack can rerun on its version.

### 8. getLinkText — dependency choice (D-07)
`apps/frontend/src/lib/utils/links.ts` `getLinkText` splits the host and takes the second-to-last label. Used by `components/infoAnswer/InfoAnswer.svelte` (+ its test).
- `tldts` 7.4.15 is already in `yarn.lock` (through `tough-cookie`), released 2026-09-23, and its lock key is `"tldts@npm:^7.0.5"`. Declaring that same descriptor (`^7.0.5`) in the frontend merges into the existing key and resolves to 7.4.15 with no new download; a new descriptor such as `^7.4.15` would be resolved against the registry, where the age gate admits a 7.6.x, adding a second resolution and failing `yarn dedupe --check`. Latest is 7.6.8 (2026-12-12, 2 days old: refused by the gate). ESM, maintained, typed, `getDomainWithoutSuffix(url)` returns exactly the label `getLinkText` wants. Unpacked 3.2 MB (data for every runtime); the bundled cost is what plan 08 measures.
- `psl` 1.15.0 (2024-12, no release since), depends on `punycode`, CommonJS with the whole list inline.
- Neither converts punycode to Unicode, and neither does the browser's WHATWG `URL` (it keeps the host in punycode); `node:url`'s `domainToUnicode` is not in the browser bundle. `punycode` 2.3.1 is already in `yarn.lock` and ships no types, so a local declaration is needed. In SSR, a bare `import 'punycode'` resolves to Node's deprecated built-in; import the userland module by its file path (`punycode/punycode.js`) and check the build warns of nothing.
Choice: `tldts` + `punycode` (both locked). Plan 08 records the client bundle delta of the chunk holding `links.ts`.

### 9. ICU `TYPE`
`apps/frontend/src/lib/i18n/overrides.ts:9,11` `ARGUMENT_TYPES = new Set([1..6])`, `REQUIRED_TYPES = new Set([2,3,4,6])`. `@formatjs/icu-messageformat-parser` 3.5.23 is in `yarn.lock` (through `intl-messageformat` ^12.2.1), released 2026-11-08 or earlier (3.5.23 is current; modified 2026-11-08), age gate met.

### 10. `no-useless-assignment` disables (D-08)
Four disables: `MultiConstituencySelector.svelte:51`, `OpinionQuestionInput.svelte:64`, `Video.svelte:138`, `EntityList.svelte:45`. `apps/frontend/package.json:43` asks `svelte-eslint-parser ^1.6.0`; `yarn.lock` resolves `^1.6.0, ^1.7.0` to 1.8.1 (`eslint-plugin-svelte` 3.23.0 asks `^1.7.0`). Release dates: 1.10.1 2026-11-03, 1.11.0 2026-11-22, 1.12.0 2026-11-23, 1.13.0 2026-11-28; all older than 7 days on 2026-12-14. Peer: `svelte ^3.37.0 || ^4.0.0 || ^5.0.0`.

### 11. Prospective task state
`taskStateOf({…})` is called in the profile page (`:270-291`, `prospectiveTarget`) and the question page (`:182-191`, used at `:255`, `:338`, `:471`), and once in the context (`contestantContext.svelte.ts:304`). `TaskStateInput` at `taskState.ts:67`. v2.20 changes all three page/task files.

### 12. WR-02
`hooks.server.ts:85-101` `supabaseHandle` creates the client, attaches `safeGetSession`, and resolves without awaiting the session. `lib/supabase/server.ts:39-47` swallows a write-after-response and warns once. `hooks.server.test.ts` covers `handleError` only. E2E: `cold-entry-dataroot.spec.ts:203` "a data request carrying an expired session leaves the server answering" pins survival, not the refresh. `config.toml`: `enable_refresh_token_rotation = true`, `refresh_token_reuse_interval = 10`. Awaiting `supabase.auth.getSession()` reads the cookie (no network) and refreshes only an expired session; `safeGetSession` verifies with the auth server and must not be what the handle awaits.

### 13. Pre-commit ESLint
`.husky/pre-commit` builds app-shared, then `yarn lint-staged`. `.lintstagedrc.json`: `*.{html,js,jsx,cjs,mjs,svelte,ts,tsx,cts,mts,xml,yaml,yml}` → `prettier --write`, `eslint --fix` (root process, ESLint 10 file-relative config lookup). The repo-wide lint: `turbo run lint` (each workspace's `lint`, from its directory) + `eslint tests` (`package.json:66`). ESLint configs: root `eslint.config.mjs`, `apps/frontend/eslint.config.mjs`, `apps/docs/eslint.config.js`, `packages/shared-config/eslint.config.mjs`. Phase 251's re-measure: the `apps/docs` abort is gone; `.planning/**/*.mjs` (1033 errors), `.claude/**/*.mjs` (71) and `scripts/` (295) are red under a root `eslint`, while no workspace lint covers `.planning` or `.claude`.

### 14. Full-run slowdown
`e2e-timing.mjs` was run during research on `252-final-2` (reference `251-final`) and `253-final` (reference `252-final-2`); both `timing.json` files were rewritten (the run directories are ignored by git).
- `253-final`: Playwright 3621.8 s (60.4 min), wrapper 3660 s, utilisation 0.65, busy 7047 s; `252-final-2`: 2940.2 s (49.0 min), utilisation 0.63. Same workers (3), same `vite_debug`, `restore=on`, 13 containers.
- Median duration ratio 253-final / 252-final-2 by run phase: 1.25 (0-150 s), 1.24 (150-300 s), 1.22 (300 s+). The tool's reading: a stretch across every phase points at the host.
- Per project, busy time grew 1.11-1.39x for every project with more than 30 s (admin-access 1.39, contestant-journey 1.38, contestant-identity-provider 1.38, … perm-organization-editing 1.11); total 5200 → 6609 s.
- Host samples (`host-state.log`, means): psi_cpu_some 44.4 → 48.7, load1 8.51 → 9.21, chrome-headless 166.6 → 168.9 %, the Playwright main thread about 80 % in both. `ps` and `runc` appear among the busiest only in the 253 runs (1-3 %).
- Code: `bf51269ff` (253-final) vs `6b3445e76` (252-final-2): 142 files; no migration; `config.toml` changed (stack-slot ports); `e2e-run.sh` (stack slots), `playwright.config.ts` (+25), `yarn.lock` (+402, mostly the `@guidepup` VoiceOver packages). STATE.md: the slowdown "predates the merge and followed the container restart" (the container restarted during phase 252).
Not settled: whether the host is still slow today. Plan 01 settles it with a controlled A/B.

### 15. voter-journey category-intro red
The todo was re-diagnosed on 2026-10-11 (`.planning/debug/voter-journey-category-intro.md`): a host idle sleep closed the Vite socket, the dev client reloaded the page and the category selection reset; load did not do it. The wrapper now holds a sleep assertion where `caffeinate` exists (macOS). This host is Linux with no `caffeinate`; `env-posture.txt` reads `sleep_assertion=none`. Left open by the todo: a closed lid's void marker, the dev client's reload, the selection across a reload (product), and which end closes the socket. Phase 250 found it not a cold-server effect.

### 16-18. Records
- D1/D2 are rows of `250-MEASUREMENT.md:141-142`; no pending todo carries them, and `250 deferred-items.md` lists only the pgTAP and Turbo items.
- `requirements-completed` is absent in every 250, 251 and 253 SUMMARY; the PLANs' `requirements:` give the candidates and the audit's table confirms each SC satisfied.
- `250-VERIFICATION.md`: frontmatter `status: passed`, `score: 5/6`, still a `gaps:` list with the closed `status: failed` gap; body `**Status:** gaps_found` at line 25.
- `gh api "repos/OpenVAA/voting-advice-application/actions/runs?branch=feat/test-speed-and-debt"`: `total_count` 0 on 2026-12-14.

## Package Legitimacy Audit

All four are already resolved in `yarn.lock`; none is a new download. Metadata read from the npm registry on 2026-12-14.

| Package | Version used | Released | In yarn.lock through | Verdict |
|---|---|---|---|---|
| `tldts` | ^7.0.5 (the lock's key) → 7.4.15 | 2026-09-23 | `tough-cookie` | [VERIFIED: npm registry; long-standing public-suffix parser, locked] |
| `punycode` | ^2.3.1 → 2.3.1 | 2023 | `uri-js` and others | [VERIFIED: npm registry; locked] |
| `@formatjs/icu-messageformat-parser` | 3.5.23 (exact, the lock's key) → 3.5.23 | ≤ 2026-11-08 | `intl-messageformat` | [VERIFIED: npm registry; locked] |
| `svelte-eslint-parser` | ≥1.10.1 (newest the age gate admits) | 1.10.1 2026-11-03 … 1.13.0 2026-11-28 | `eslint-plugin-svelte` (1.8.1 today) | [VERIFIED: npm registry; upgrade of a locked package] |

No [ASSUMED], [SUS] or [SLOP] package, so no legitimacy checkpoint is required. `yarn dedupe --check` must stay clean after each change.

## Validation Architecture

| Item | Automated proof |
|---|---|
| lint-schema | `yarn workspace @openvaa/supabase test:unit -- databaseUrl` |
| examples/tools | `yarn workspace @openvaa/data typecheck`, `yarn workspace @openvaa/matching typecheck` |
| CI log step | `yarn test:unit:infra` (main-e2e-workflow.test.ts), `yarn lint:workflows` |
| IN-01..04 | frontend unit (`closedReason`, `supabaseDataWriter`, `selectionOrder`), `yarn test:unit:tests` (contestantReachUrl) |
| Paraglide guard | frontend unit test of the guard; reproduction recorded |
| dev-seed | `yarn workspace @openvaa/dev-seed test:unit` (dates, DOB, namespace, determinism, base equivalence) |
| getLinkText, ICU | frontend unit (`links`, `overrides`), `yarn dedupe --check` |
| disables | `TURBO_FORCE=true yarn lint:check` |
| task state | frontend unit (taskState, the two pages' component tests, context) |
| WR-02 | frontend unit (`hooks.server.test.ts`), E2E `cold-entry-dataroot` red first |
| pre-commit | `scripts` vitest for the staged-file runner |
| full phase | one full E2E run judged against `253-final` |
