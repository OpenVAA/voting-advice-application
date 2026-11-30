---
phase: 202
slug: finnish-default-locale-from-one-source
status: planned
nyquist_compliant: true
wave_0_complete: false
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
| **Quick run command** | `cd apps/frontend && npx svelte-kit sync && yarn vitest run src/lib/server/i18n src/lib/i18n/tests src/lib/contestant/utils/nameRule.test.ts src/lib/api/dataProvider.test.ts src/lib/api/adapters/supabase/dataProvider/supabaseDataProvider.test.ts src/routes/layout.server.test.ts src/routes/layout.load.test.ts` |
| **DB run command** | `flock -o "$HOME/.openvaa-e2e-v2.lock" bash -c 'openvaa-stack-up && yarn db:reset' && yarn workspace @openvaa/supabase test:db` |
| **Shared-stack lock** | Every wrapper run, `openvaa-stack-up`, `yarn db:reset`, red-step stash/run/restore, Plan 04's overlay window and its `yarn dev` session run inside `flock -o "$HOME/.openvaa-e2e-v2.lock" bash -c '…'`; evidence quotes the command with the prefix |
| **Full suite command** | `yarn test:unit`; `yarn lint:check` (`TURBO_ENV_MODE=loose`); `yarn db:lint:sql`; `yarn assert:migrations-frozen`; `yarn check:schema-equivalence`; full E2E at phase close (Plan 05) |
| **Estimated runtime** | quick vitest ~30-60 s; `test:db` ~3-5 min; one-project wrapper run ~3-6 min; covering `--project perm-closed-project` ~40 min; full E2E ~42 min (`E2E_SLOW_HOST=1`) |

---

## Sampling Rate

- **After every task commit:** the quick vitest command; `test:db` after any SQL edit.
- **After every plan:** `yarn workspace @openvaa/frontend test:unit` (whole suite; hooks and adapters serve every route), `yarn lint:check`, then the plan's targeted wrapper runs (one per project; the wrapper keeps only its last `--project`).
- **Before `/gsd:verify-work`:** Plan 05's full run green against the last full run on record with summed deltas (`voter-locale-prefix` +3).
- **Max feedback latency:** ~60 s for frontend tasks, ~300 s for SQL tasks.

---

## Per-Task Verification Map

| Task ID | Plan | Wave | Requirement | Threat Ref | Secure Behavior | Test Type | Automated Command | File Exists | Status |
|---------|------|------|-------------|------------|-----------------|-----------|-------------------|-------------|--------|
| 202-01-01 | 01 | 1 | I18N-09 | T-202-01, T-202-02 | file 61 red on today's schema (function absent), every other file green | pgTAP (red) | DB run command | ❌ W0 (created by the task) | ⬜ pending |
| 202-01-02 | 01 | 1 | I18N-09 | T-202-02 | definer function, `search_path = ''`, EXECUTE anon+authenticated, census updated, migration + manifest | static + gate | `yarn assert:migrations-frozen` + greps | ✅ | ⬜ pending |
| 202-01-03 | 01 | 1 | I18N-09 | T-202-01..03 | [BLOCKING] applied; file 61 green (answers per role, follows UPDATE, NULL for missing, closed project); types; lint; equivalence | pgTAP + lint | `yarn db:lint:sql && yarn workspace @openvaa/supabase test:db && yarn check:schema-equivalence` | ✅ | ⬜ pending |
| 202-02-01 | 02 | 1 | I18N-08 | T-202-04, T-202-06 | redirect unit tests red (module absent) incl. `/en//host` and `/en/en/x`; `voter-locale-prefix` test 3 red (no redirect), tests 1-2 green | vitest (red) + E2E (red) | `yarn vitest run src/lib/server/i18n/basePrefixRedirect.test.ts`; locked `e2e-run.sh --project voter-locale-prefix` | ❌ W0 | ⬜ pending |
| 202-02-02 | 02 | 1 | I18N-08 | T-202-04, T-202-06 | 307 for GET/HEAD only, whole-segment match, no protocol-relative target, base from Paraglide | vitest + lint | `yarn workspace @openvaa/frontend test:unit && yarn lint:check` | ✅ | ⬜ pending |
| 202-02-03 | 02 | 1 | I18N-08 | — | settled-address assertions unprefixed; targeted runs (`voter-locale-prefix` 3/3, changed projects, covering `perm-closed-project`) green, non-void | E2E targeted | locked `e2e-run.sh --run-dir tests/e2e-runs/202-02-<p> --no-db-reset --no-watch --project <p>` | ✅ | ⬜ pending |
| 202-03-01 | 03 | 2 | I18N-09 | T-202-07, T-202-09, T-202-10 | memo tests, criterion 3 follow test (real i18n, adapter config, writer, name rule) and changed expectations red | vitest (red) | quick run command | ❌ W0 | ⬜ pending |
| 202-03-02 | 03 | 2 | I18N-09 | T-202-07..10 | column → `getDefaultLocale()` → `translateObject`, `resolveAdapterConfig`, `requiredNameLocale`; no `'en'` default left; root loads carry the value; build/column error log | vitest + lint | `yarn workspace @openvaa/frontend test:unit && yarn lint:check` | ✅ | ⬜ pending |
| 202-03-03 | 03 | 2 | I18N-09 | — | docs; covering targeted run green with the RPC migration applied; 0 build/column errors in the log | E2E targeted | locked `e2e-run.sh --run-dir tests/e2e-runs/202-03-covering --no-db-reset --no-watch --project perm-closed-project` | ✅ | ⬜ pending |
| 202-04-01 | 04 | 3 | I18N-08 | T-202-11 | `voter-locale-prefix` 3/3 against an `fi` overlay build (`baseLocale` fi observed); overlay removed, tree clean | E2E (configuration run) | one locked shell: overlay → app-shared build → `e2e-run.sh --project voter-locale-prefix` → restore | ✅ | ⬜ pending |
| 202-04-02 | 04 | 3 | I18N-08, I18N-09 | T-202-12 | live stack: URLs on the fi build; column en → fi → sv drives the served `defaultLocale`; guard logs only on disagreement; column restored | manual-scripted (curl + psql, recorded) | one locked shell (see plan) | ✅ | ⬜ pending |
| 202-05-01 | 05 | 4 | I18N-08, I18N-09 | T-202-13 | full run green vs baseline + deltas; migrations checked; log scan 0; unit, lint, pgTAP green | E2E full | locked `e2e-run.sh --run-dir tests/e2e-runs/202-full --no-db-reset --no-watch` | ✅ | ⬜ pending |
| 202-05-02 | 05 | 4 | — | — | todos closed | file check | `test -f .planning/todos/completed/…` | ✅ | ⬜ pending |

*Status: ⬜ pending · ✅ green · ❌ red · ⚠️ flaky*

---

## Wave 0 Requirements

- [ ] (202-01-01) `apps/supabase/supabase/tests/database/61-project-default-locale.test.sql`, red on today's schema.
- [ ] (202-02-01) `apps/frontend/src/lib/server/i18n/basePrefixRedirect.test.ts`, red (module absent).
- [ ] (202-02-01) `tests/tests/specs/voter/voter-locale-prefix.spec.ts` and its project, test 3 red on today's tree.
- [ ] (202-03-01) `projectDefaultLocale.test.ts`, `projectDefaultLocale.follow.test.ts`, `lib/i18n/tests/defaultLocale.test.ts`, and the changed expectations, red.

---

## Manual-Only Verifications

| Behavior | Requirement | Why Manual | Test Instructions |
|----------|-------------|------------|-------------------|
| The production project's `default_locale` equals the instance's default (`fi` for Nuorten vaalikone 2027) | I18N-09 | hosted database; the downstream overlay lives in `deploy-nuortenvaalikone` | At the staging/production sitting (Phases 207/210): `SELECT default_locale FROM public.projects WHERE id = '<PUBLIC_PROJECT_ID>'` answers `fi`, and the server log holds no `projects.default_locale` error after boot; set `BOOTSTRAP_DEFAULT_LOCALE=fi` for a fresh bootstrap |
| Plan 04's live column walk | I18N-09 | needs a running dev server and a 60 s wait per step, which no E2E test may impose on the shared project | Scripted in Plan 04 Task 2; its evidence is the record |

---

## Validation Sign-Off

- [x] All tasks have `<automated>` verify or Wave 0 dependencies
- [x] Sampling continuity: no 3 consecutive tasks without automated verify
- [x] Wave 0 covers all MISSING references
- [x] No watch-mode flags
- [x] Feedback latency < 300s
- [x] `nyquist_compliant: true` set in frontmatter

**Approval:** pending
