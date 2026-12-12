---
phase: 203
slug: candidate-mail-in-the-candidates-language-and-brand
status: complete
nyquist_compliant: true
wave_0_complete: true
created: 2026-11-30
---

# Phase 203 — Validation Strategy

> Per-phase validation contract for feedback sampling during execution.

---

## Test Infrastructure

| Property | Value |
|----------|-------|
| **Framework** | pgTAP (`supabase test db`), vitest (frontend; `apps/supabase` function modules; `tests/` unit files), `deno check` of the Edge Functions, Playwright through `tests/scripts/e2e-run.sh` |
| **Config file** | `apps/supabase/supabase/tests/database/*.test.sql`; `apps/frontend/vitest.config.ts`; `apps/supabase` vitest config; `tests/playwright.config.ts` |
| **Quick run command** | `yarn workspace @openvaa/supabase test:unit` (send-email, account-access modules); `cd apps/frontend && npx svelte-kit sync && yarn vitest run src/lib/api/adapters/supabase/dataWriter/supabaseDataWriter.test.ts "src/routes/contestant/(protected)/layout.server.test.ts" src/lib/api/adapters/supabase/getUserRoundTrip.test.ts` |
| **DB run command** | Before every `test:db` and E2E run: compare `supabase_migrations.schema_migrations` with the tree's `migrations/` (wave B worktrees share one stack); when they differ, `flock -o "$HOME/.openvaa-e2e-v2.lock" bash -c 'yarn db:reset && openvaa-stack-up'`; then `yarn workspace @openvaa/supabase test:db` |
| **Shared-stack lock** | Every `tests/scripts/e2e-run.sh`, `yarn db:reset`, `openvaa-stack-up` and red-step revert/run/restore runs as `flock -o "$HOME/.openvaa-e2e-v2.lock" bash -c '...'` with a `trap … EXIT` restore set before the edit; a red revert reverse-applies only this phase's own diff (`git diff <first>^ <last> -- F \| git apply -R`); evidence records the locked command |
| **Full suite command** | `yarn test:unit`; `yarn db:lint:sql`; `yarn assert:migrations-frozen`; `yarn check:schema-equivalence`; `yarn workspace @openvaa/supabase typecheck`; `yarn lint:check` (`TURBO_ENV_MODE=loose`); E2E full run at phase close |
| **Estimated runtime** | quick vitest ~30-60 s; `test:db` ~3-5 min; `--project candidate-mail` E2E ~8-10 min (pulls `data-setup-base`); full E2E ~42 min on this host (`E2E_SLOW_HOST=1`); a `--project perm-closed-project` run ~45 min, made only if plan 04's deferral check lapses |

---

## Sampling Rate

- **After every task commit:** the quick command for the files touched; `test:db` after any SQL edit.
- **After every plan wave:** `yarn test:unit`, `yarn lint:check`, `yarn workspace @openvaa/supabase typecheck`; after wave 1 also `yarn db:lint:sql`.
- **Before `/gsd:verify-work`:** plan 04's one-project runs (red, then green) and the phase-close full run green, judged against the last full run on record at execution time (now `tests/e2e-runs/196-full`, 773/773 at 94df882d2, 760 titles) with the summed deltas (`candidate-mail` +3). Plans 01-03 defer their targeted runs to that full run (explicit decisions in each plan; plan 04's `DEFERRAL CHECK` confirms no outside commit landed in between).
- **Max feedback latency:** ~300 s (pgTAP suite); ~60 s for function-module and frontend unit tasks.

---

## Per-Task Verification Map

| Task ID | Plan | Wave | Requirement | Threat Ref | Secure Behavior | Test Type | Automated Command | File Exists | Status |
|---------|------|------|-------------|------------|-----------------|-----------|-------------------|-------------|--------|
| 203-01-01 | 01 | 1 | FIX-04, I18N-12 | T-203-01..03 | pgTAP file 61 red on today's schema: no stored / empty / malformed locale answers `en` instead of the project default `fi`; names fall back to `en`; the reader and fifth column are absent | pgTAP (red) | `yarn workspace @openvaa/supabase test:db` | ❌ W0 (created by this task) | ✅ green · `evidence/203-01-db.md` |
| 203-01-02 | 01 | 1 | FIX-04, I18N-12 | T-203-01..04 | Locale format check; project-default fallback; fifth column; mail settings reader with key filter, service_role only (separate privilege assertions in 07, not a definer census entry); migration numbered highest-on-branch + 1 + manifest | static | `yarn assert:migrations-frozen` | ✅ | ✅ green · `evidence/203-01-db.md` |
| 203-01-03 | 01 | 1 | FIX-04 | T-203-01 | `pickTemplateLocale` red then green; send-email picks recipient → project default → first | vitest (red → green) | `yarn workspace @openvaa/supabase test:unit` | ✅ | ✅ green · `evidence/203-01-db.md` |
| 203-01-04 | 01 | 1 | FIX-04, I18N-12 | T-203-01..03 | [BLOCKING] local apply; file 61 green; whole pgTAP suite green; types regenerated; lint, schema equivalence, deno typecheck, `lint:check` | pgTAP + lint | `yarn db:lint:sql && yarn workspace @openvaa/supabase test:db && yarn check:schema-equivalence && yarn assert:migrations-frozen && TURBO_ENV_MODE=loose yarn workspace @openvaa/supabase typecheck && TURBO_ENV_MODE=loose yarn lint:check` | ✅ (after 203-01-01) | ✅ green · `evidence/203-01-db.md` |
| 203-02-01 | 02 | 1 | FIX-04 | T-203-05, T-203-06 | Reader reads `preferred_locale`, supported codes only, no `en` default; `updateUserSettings` writes only `user_metadata.preferred_locale`, refuses unsupported codes | vitest (red → green) | `yarn vitest run src/lib/api/adapters/supabase/dataWriter/supabaseDataWriter.test.ts` (in `apps/frontend`) | ✅ | ✅ green · `evidence/203-02-vitest.md` |
| 203-02-02 | 02 | 1 | FIX-04 | T-203-07, T-203-08 | Protected layout writes once when a supported request locale differs from the stored one, before the gates, never fails the page; a compiled-but-unsupported locale writes and logs nothing; round-trip test: 1 `getUser`, 0 `updateUser` on agreement, 1 on difference | vitest (red → green) | `yarn workspace @openvaa/frontend test:unit && TURBO_ENV_MODE=loose yarn lint:check` | ✅ | ✅ green · `evidence/203-02-vitest.md` |
| 203-03-01 | 03 | 2 | I18N-12 | T-203-09..11 | App name in every subject; per-locale sentence overrides as escaped text; bounds and the single-line rule for subject and app name; restated names = catalogue `dynamic.appName`; locale fallback request → project default → `en`; E2E subject constants updated in the same commit | vitest (red → green) + tests unit | `yarn vitest run supabase/functions/account-access/mailTemplates.test.ts` (in `apps/supabase`) `&& yarn test:unit:tests` | ✅ | ✅ green · `evidence/203-03-vitest.md`; `tests/e2e-runs/waveB-final-full` 872/872 |
| 203-03-02 | 03 | 2 | I18N-12 | T-203-12, T-203-13 | Settings read wired into both mail paths; failure renders shipped texts with a fixed log line through `say()` (a throwing logger cannot stop the mail) | vitest + deno | `yarn workspace @openvaa/supabase test:unit && TURBO_ENV_MODE=loose yarn workspace @openvaa/supabase typecheck` | ✅ | ✅ green · `evidence/203-03-vitest.md` |
| 203-03-03 | 03 | 2 | I18N-12 | — | Docs and instance note; lint | lint | `TURBO_ENV_MODE=loose yarn lint:check` | ✅ | ✅ green · `evidence/203-03-vitest.md` |
| 203-04-01 | 04 | 3 | FIX-04, I18N-12 | T-203-15, T-203-17 | Spec and project (in `PERM_CHAIN_ANCHOR`): sign-in stores `sv`, then `fi`; send-email in Inbucket per candidate locale and project default; account-access override in Inbucket, escaped (sv for B, fi for C; per-run address tags); only the spec's override keys restored | E2E spec | `yarn test:unit:tests` (config) | ❌ W0 (created by this task) | ✅ green · `evidence/203-04-e2e.md`; `tests/e2e-runs/waveB-final-full` 872/872 |
| 203-04-02 | 04 | 3 | FIX-04, I18N-12 | T-203-16 | One red run R with this phase's three diffs reverse-applied (trap restore), all three tests red; G green | E2E targeted | `flock -o "$HOME/.openvaa-e2e-v2.lock" tests/scripts/e2e-run.sh --run-dir tests/e2e-runs/203-<name> --no-db-reset --no-watch --project candidate-mail` | ✅ | ✅ green · `evidence/203-04-e2e.md`; `tests/e2e-runs/waveB-final-full` 872/872; red `waveB-203-04-red`, `-red-b`, `-red-c` (one per serial test); green `waveB-203-04-green` 3/3 |
| 203-04-03 | 04 | 3 | FIX-04, I18N-12 | T-203-16 | Deferral check for plans 01-03; phase-close full run green against the last full run on record + summed deltas; todos closed | E2E full | `flock -o "$HOME/.openvaa-e2e-v2.lock" tests/scripts/e2e-run.sh --run-dir tests/e2e-runs/203-full --no-db-reset --no-watch` | ✅ | ✅ green · `evidence/203-04-e2e.md`; `tests/e2e-runs/waveB-final-full` 872/872; deferral lapsed (sibling merges), covering `waveB-201fix-perm-closed-2` green, then the full run; todos closed |

*Status: ⬜ pending · ✅ green · ❌ red · ⚠️ flaky*

---

## Wave 0 Requirements

- [x] (203-01-01) `apps/supabase/supabase/tests/database/61-candidate-mail-locale.test.sql` (renamed `63-` at merge, wave order), red on today's schema.
- [x] (203-01-03, 203-02-01, 203-02-02, 203-03-01, 203-03-02) the new unit cases, each seen red before its code change (recorded in the plan's evidence file).
- [x] (203-04-01) `tests/tests/specs/contestant/candidate-mail.spec.ts` and project `candidate-mail`, red with this phase's fixes reverse-applied (203-04-02).

---

## Manual-Only Verifications

| Behavior | Requirement | Why Manual | Test Instructions |
|----------|-------------|------------|-------------------|
| The new default subjects read naturally in fi and sv | I18N-12 | Native-speaker review is Phase 206 (I18N-10) | Add the seven-locale subjects of `account-access/mailTemplates.ts` to Phase 206's string export |
| The instance's mails carry "its" name | I18N-12 | Needs the downstream instance's imported customisation | The operator sets `translationOverrides['dynamic.appName']` in the Nuorten vaalikone `app_settings` import (outside this repository) and checks one mail on staging in Phase 207 or the Phase 210 rehearsal |
| The migration applies on hosted Supabase | FIX-04, I18N-12 | `supabase db push` is not part of the local suite | On the first deploy carrying `*_candidate_mail_locale_and_brand.sql`, confirm the push succeeds (it touches only `public` functions) |

---

## Validation Sign-Off

- [x] All tasks have `<automated>` verify or Wave 0 dependencies
- [x] Sampling continuity: no 3 consecutive tasks without automated verify
- [x] Wave 0 covers all MISSING references
- [x] No watch-mode flags
- [x] Feedback latency < 300s
- [x] `nyquist_compliant: true` set in frontmatter

**Approval:** approved 2026-12-02

**Sign-off (2026-12-02):** every row green with its evidence, on the merged wave B tree's full run `tests/e2e-runs/waveB-final-full` 872/872 (exit 0, 0 failed, 0 did not run, no void marker), reconciled against `tests/e2e-runs/196-full` (773) with the summed wave B deltas (see the phase-close evidence file).
