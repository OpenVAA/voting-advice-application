---
phase: 202
slug: finnish-default-locale-from-one-source
status: complete
nyquist_compliant: true
wave_0_complete: true
created: 2026-11-30
---

# Phase 202 — Validation Strategy

> Per-phase validation contract for feedback sampling during execution.

---

## Test Infrastructure

| Property | Value |
|----------|-------|
| **Framework** | pgTAP (`supabase test db`), vitest (frontend), Playwright via `tests/scripts/e2e-run.sh` |
| **Config file** | `apps/supabase/supabase/tests/database/*.test.sql`; `apps/frontend/vitest.config.ts`; `tests/playwright.config.ts` |
| **Quick run command** | `cd apps/frontend && npx svelte-kit sync && yarn vitest run src/lib/server/i18n src/lib/i18n/tests src/lib/contestant/utils/nameRule.test.ts src/lib/api/dataProvider.test.ts src/lib/api/adapters/supabase src/routes/layout.server.test.ts src/routes/layout.load.test.ts` |
| **DB run command** | shared database rule (applied migrations = the tree's; else `flock -o "$HOME/.openvaa-e2e-v2.lock" bash -c 'yarn db:reset && openvaa-stack-up'`), then `yarn workspace @openvaa/supabase test:db` |
| **Shared-stack lock** | Every wrapper run, `openvaa-stack-up`, `yarn db:reset`, red-step stash/run/restore, Plan 05's overlay window and its `yarn dev` session run inside `flock -o "$HOME/.openvaa-e2e-v2.lock" bash -c '…'`; evidence quotes the command with the prefix |
| **Full suite command** | `yarn test:unit`; `yarn lint:check` (`TURBO_ENV_MODE=loose`); `yarn db:lint:sql`; `yarn assert:migrations-frozen`; `yarn check:schema-equivalence`; full E2E at phase close (Plan 06) |
| **Estimated runtime** | quick vitest ~30-60 s; `test:db` ~3-5 min; base-leaf wrapper run (`voter-locale-prefix`, `contestant-entry-scan`, `contestant-a11y-scan`) ~10 min; a perm-chain project (`voter-prefs-tracking`) or covering `--project perm-closed-project` run ~45 min; full E2E ~45 min (`E2E_SLOW_HOST=1`) |
| **Shared database rule** | before every `test:db`, pgTAP and E2E run the applied migrations (`supabase_migrations.schema_migrations`) must equal the tree's; else locked `yarn db:reset && openvaa-stack-up` |
| **Baseline** | the last full run on record at execution time; at planning `tests/e2e-runs/196-full`, 773/773 at 94df882d2 (760 titles) |

---

## Sampling Rate

- **After every task commit:** the quick vitest command; `test:db` after any SQL edit.
- **After every plan:** `yarn workspace @openvaa/frontend test:unit` (whole suite; hooks and adapters serve every route), `yarn lint:check`, then the plan's covering wrapper run (Plan 03's is Plan 04's, D-202-14).
- **Before `/gsd:verify-work`:** Plan 06's full run green against the last full run on record with summed deltas (`voter-locale-prefix` +3).
- **Max feedback latency:** ~60 s for frontend tasks, ~300 s for SQL tasks.

---

## Per-Task Verification Map

| Task ID | Plan | Wave | Requirement | Threat Ref | Secure Behavior | Test Type | Automated Command | File Exists | Status |
|---------|------|------|-------------|------------|-----------------|-----------|-------------------|-------------|--------|
| 202-01-01 | 01 | 1 | I18N-09 | T-202-01, T-202-02 | file NN red on today's schema (function absent; privilege checks guarded with `to_regprocedure`), every other file green | pgTAP (red) | DB run command | ❌ W0 (created by the task) | ✅ green · `evidence/202-01-db.md` |
| 202-01-02 | 01 | 1 | I18N-09 | T-202-02 | definer function, `search_path = ''`, EXECUTE anon+authenticated, census updated, migration (highest + 1) + manifest | static + gate | `yarn assert:migrations-frozen` + greps | ✅ | ✅ green · `evidence/202-01-db.md` |
| 202-01-03 | 01 | 1 | I18N-09 | T-202-01..03 | [BLOCKING] applied; file NN green (answers per role, follows UPDATE, NULL for missing, closed project); types; lint; equivalence | pgTAP + lint | `yarn db:lint:sql && yarn workspace @openvaa/supabase test:db && yarn check:schema-equivalence` | ✅ | ✅ green · `evidence/202-01-db.md` |
| 202-02-01 | 02 | 1 | I18N-08 | T-202-04, T-202-06 | redirect unit tests red (module absent); red A `voter-prefs-tracking` (privacy round trip only); reds B/C/D: `voter-locale-prefix` test 3, the two entry-scan entries | vitest (red) + E2E (red) | `yarn vitest run src/lib/server/i18n/basePrefixRedirect.test.ts`; locked `e2e-run.sh --project <p>` ×4 | ❌ W0 | ✅ green · `evidence/202-02-unit.md`, `evidence/202-02-e2e.md`; `tests/e2e-runs/waveB-final-full` 872/872; reds B-D shown (`waveB-202-02-red-b/-c/-d`); red A (`voter-prefs-tracking`) not made, perm chain (§ 5) |
| 202-02-02 | 02 | 1 | I18N-08 | T-202-04, T-202-06 | 307 for GET/HEAD only, whole-segment match, no protocol-relative target, base from Paraglide | vitest + lint | `yarn workspace @openvaa/frontend test:unit && yarn lint:check` | ✅ | ✅ green · `evidence/202-02-unit.md`, `evidence/202-02-e2e.md` |
| 202-02-03 | 02 | 1 | I18N-08 | — | `voter-locale-prefix` in `PERM_CHAIN_ANCHOR`; covering `perm-closed-project` run green, non-void | E2E targeted | locked `e2e-run.sh --run-dir tests/e2e-runs/202-02-covering --no-db-reset --no-watch --project perm-closed-project` | ✅ | ✅ green · `evidence/202-02-unit.md`, `evidence/202-02-e2e.md`; `tests/e2e-runs/waveB-final-full` 872/872 |
| 202-03-01 | 03 | 2 | I18N-09 | T-202-07 | getter/setter, provider method and changed expectations red | vitest (red) | quick run command | ❌ W0 | ✅ green · `evidence/202-03-unit.md` |
| 202-03-02 | 03 | 2 | I18N-09 | T-202-07 | `getDefaultLocale()` read by `translateObject`, `resolveAdapterConfig`, `requiredNameLocale`; no `'en'` default left; `SupabaseDataProvider.getProjectDefaultLocale`; shared provider interface untouched | vitest + lint | `yarn workspace @openvaa/frontend test:unit && yarn lint:check` | ✅ | ✅ green · `evidence/202-03-unit.md` |
| 202-04-01 | 04 | 3 | I18N-09 | T-202-07, T-202-09, T-202-10 | memo tests (re-apply on hit, NULL warn not cached), criterion 3 follow test incl. stale SSR write, root-load expectations red | vitest (red) | quick run command | ❌ W0 | ✅ green · `evidence/202-04-unit.md`, `evidence/202-04-e2e.md` |
| 202-04-02 | 04 | 3 | I18N-09 | T-202-07..10 | column → memo → `setDefaultLocale` on server; browser-only apply in `+layout.ts`; build/column error log | vitest + lint | `yarn workspace @openvaa/frontend test:unit && yarn lint:check` | ✅ | ✅ green · `evidence/202-04-unit.md`, `evidence/202-04-e2e.md` |
| 202-04-03 | 04 | 3 | I18N-09 | — | docs; covering run (also Plan 03's) green with the RPC migration applied; 0 `but this build's base locale is` lines | E2E targeted | locked `e2e-run.sh --run-dir tests/e2e-runs/202-04-covering --no-db-reset --no-watch --project perm-closed-project` | ✅ | ✅ green · `evidence/202-04-unit.md`, `evidence/202-04-e2e.md`; `tests/e2e-runs/waveB-final-full` 872/872 |
| 202-05-01 | 05 | 4 | I18N-08 | T-202-11 | `voter-locale-prefix` 3/3 against an `fi` overlay build (`baseLocale` fi captured); overlay removed, Paraglide recompiled to `en`, tree clean | E2E (configuration run) | one locked shell: trap → overlay → app-shared build → `e2e-run.sh --project voter-locale-prefix` → restore | ✅ | ✅ green · `evidence/202-05-finnish-build.md`; `tests/e2e-runs/waveB-final-full` 872/872; `tests/e2e-runs/waveB-202-05-fi` 3/3, baseLocale fi captured, tree restored to en |
| 202-05-02 | 05 | 4 | I18N-08, I18N-09 | T-202-12 | live stack: URLs on the fi build; column en → fi → sv drives the served `defaultLocale` and an election name's fallback; guard logs only on disagreement; column and rows restored | manual-scripted (curl + psql, recorded) | one locked shell (see plan) | ✅ | ➡️ carried to Phase 206/207: the served `yarn dev` walk was not made; the RPC half (`evidence/202-05-column-walk.md`), the follow unit test and the fi-overlay disagreement line are green |
| 202-06-01 | 06 | 5 | I18N-08, I18N-09 | T-202-13 | full run green vs baseline + deltas; migrations equal the tree's; disagreement-phrase scan 0; unit, lint, pgTAP green | E2E full | locked `e2e-run.sh --run-dir tests/e2e-runs/202-full --no-db-reset --no-watch` | ✅ | ✅ green · `evidence/202-06-full-run.md`; `tests/e2e-runs/waveB-final-full` 872/872; disagreement-phrase scan 0; frontend unit green; pgTAP/lint on the phase branch |
| 202-06-02 | 06 | 5 | — | — | todos closed; STATE hand-off to 207/210; downstream todo filed | file check | `test -f .planning/todos/completed/…` + greps | ✅ | ✅ green · `evidence/202-06-full-run.md` |

*Status: ⬜ pending · ✅ green · ❌ red · ⚠️ flaky*

---

## Wave 0 Requirements

- [x] (202-01-01) `apps/supabase/supabase/tests/database/NN-project-default-locale.test.sql` (NN = highest + 1; 62 after the wave-B merge), red on today's schema.
- [x] (202-02-01) `apps/frontend/src/lib/server/i18n/basePrefixRedirect.test.ts`, red (module absent).
- [x] (202-02-01) `tests/tests/specs/voter/voter-locale-prefix.spec.ts` and its project, test 3 red on today's tree; the rewritten `voter-prefs-tracking` and entry-scan assertions red on today's tree.
- [x] (202-03-01) `lib/i18n/tests/defaultLocale.test.ts` and the changed expectations, red.
- [x] (202-04-01) `projectDefaultLocale.test.ts`, `projectDefaultLocale.follow.test.ts`, and the root-load expectations, red.

---

## Manual-Only Verifications

| Behavior | Requirement | Why Manual | Test Instructions |
|----------|-------------|------------|-------------------|
| The production project's `default_locale` equals the instance's default (`fi` for Nuorten vaalikone 2027) | I18N-09 | hosted database; the downstream overlay lives in `deploy-nuortenvaalikone` | At the staging/production sitting (Phases 207/210): `SELECT default_locale FROM public.projects WHERE id = '<PUBLIC_PROJECT_ID>'` answers `fi`, and the server log holds no line with `but this build's base locale is` after boot; set `BOOTSTRAP_DEFAULT_LOCALE=fi` for a fresh bootstrap (carried to 207/210 in STATE.md by Plan 06) |
| Plan 05's live column walk | I18N-09 | needs a running dev server and a 60 s wait per step, which no E2E test may impose on the shared project | Scripted in Plan 05 Task 2; not made in wave B (no served walk on the merged tree): carried to Phase 206/207 (ROADMAP § Phase 207, "Carried from Phase 202") |

---

## Validation Sign-Off

- [x] All tasks have `<automated>` verify or Wave 0 dependencies
- [x] Sampling continuity: no 3 consecutive tasks without automated verify
- [x] Wave 0 covers all MISSING references
- [x] No watch-mode flags
- [x] Feedback latency < 300s
- [x] `nyquist_compliant: true` set in frontmatter

**Approval:** approved 2026-12-02

**Sign-off (2026-12-02):** every row but 202-05-02 green with its evidence, on the merged wave B tree's full run `tests/e2e-runs/waveB-final-full` 872/872 (exit 0, 0 failed, 0 did not run, no void marker), reconciled against `tests/e2e-runs/196-full` (773) with the summed wave B deltas (see the phase-close evidence file). One row is carried, not green: 202-05-02 (➡️ carried to Phase 206/207: the served `yarn dev` walk was not made; the RPC half (`evidence/202-05-column-walk.md`), the follow unit test and the fi-overlay disagreement line are green).
