---
phase: 203
slug: candidate-mail-in-the-candidates-language-and-brand
status: draft
nyquist_compliant: true
wave_0_complete: false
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
| **DB run command** | `flock -o "$HOME/.openvaa-e2e-v2.lock" bash -c 'openvaa-stack-up && yarn db:reset'` (only when the database is not at the tree's migrations), then `yarn workspace @openvaa/supabase test:db` |
| **Shared-stack lock** | Every `tests/scripts/e2e-run.sh`, `yarn db:reset`, `openvaa-stack-up` and red-step revert/run/restore runs as `flock -o "$HOME/.openvaa-e2e-v2.lock" bash -c '...'` with the restore inside; evidence records the locked command |
| **Full suite command** | `yarn test:unit`; `yarn db:lint:sql`; `yarn assert:migrations-frozen`; `yarn check:schema-equivalence`; `yarn workspace @openvaa/supabase typecheck`; `yarn lint:check` (`TURBO_ENV_MODE=loose`); E2E full run at phase close |
| **Estimated runtime** | quick vitest ~30-60 s; `test:db` ~3-5 min; one-project E2E ~3-6 min; covering `--project perm-closed-project` and full E2E ~42 min each on this host (`E2E_SLOW_HOST=1`) |

---

## Sampling Rate

- **After every task commit:** the quick command for the files touched; `test:db` after any SQL edit.
- **After every plan wave:** `yarn test:unit`, `yarn lint:check`, `yarn workspace @openvaa/supabase typecheck`; after wave 1 also `yarn db:lint:sql`.
- **Before `/gsd:verify-work`:** plan 04's covering run and the phase-close full run green, judged against the last full run on record at execution time with the summed deltas (`candidate-mail` +3).
- **Max feedback latency:** ~300 s (pgTAP suite); ~60 s for function-module and frontend unit tasks.

---

## Per-Task Verification Map

| Task ID | Plan | Wave | Requirement | Threat Ref | Secure Behavior | Test Type | Automated Command | File Exists | Status |
|---------|------|------|-------------|------------|-----------------|-----------|-------------------|-------------|--------|
| 203-01-01 | 01 | 1 | FIX-04, I18N-12 | T-203-01..03 | pgTAP file 61 red on today's schema: no stored / empty / malformed locale answers `en` instead of the project default `fi`; names fall back to `en`; the reader and fifth column are absent | pgTAP (red) | `yarn workspace @openvaa/supabase test:db` | ❌ W0 (created by this task) | ⬜ pending |
| 203-01-02 | 01 | 1 | FIX-04, I18N-12 | T-203-01..04 | Locale format check; project-default fallback; fifth column; mail settings reader with key filter, service_role only; `pickTemplateLocale` red then green; migration + manifest | static + vitest | `yarn assert:migrations-frozen && yarn workspace @openvaa/supabase test:unit` | ✅ | ⬜ pending |
| 203-01-03 | 01 | 1 | FIX-04, I18N-12 | T-203-01..03 | [BLOCKING] local apply; file 61 green; whole pgTAP suite green; types regenerated; lint, schema equivalence, deno typecheck | pgTAP + lint | `yarn db:lint:sql && yarn workspace @openvaa/supabase test:db && yarn check:schema-equivalence && yarn assert:migrations-frozen && yarn workspace @openvaa/supabase typecheck` | ✅ (after 203-01-01) | ⬜ pending |
| 203-02-01 | 02 | 1 | FIX-04 | T-203-05, T-203-06 | Reader reads `preferred_locale`, supported codes only, no `en` default; `updateUserSettings` writes only `user_metadata.preferred_locale`, refuses unsupported codes | vitest (red → green) | `yarn vitest run src/lib/api/adapters/supabase/dataWriter/supabaseDataWriter.test.ts` (in `apps/frontend`) | ✅ | ⬜ pending |
| 203-02-02 | 02 | 1 | FIX-04 | T-203-07, T-203-08 | Protected layout writes once when locales differ, before the gates, never fails the page; round-trip test: 1 `getUser`, 0 `updateUser` on agreement, 1 on difference | vitest (red → green) | `yarn workspace @openvaa/frontend test:unit && yarn lint:check` | ✅ | ⬜ pending |
| 203-03-01 | 03 | 2 | I18N-12 | T-203-09..11 | App name in every subject; per-locale sentence overrides as escaped text; bounds; restated names = catalogue `dynamic.appName`; locale fallback request → project default → `en` | vitest (red → green) | `yarn vitest run supabase/functions/account-access/mailTemplates.test.ts` (in `apps/supabase`) | ✅ | ⬜ pending |
| 203-03-02 | 03 | 2 | I18N-12 | T-203-12, T-203-13 | Settings read wired into both mail paths; failure renders shipped texts with a fixed log line; E2E subject constants updated | vitest + deno + tests unit | `yarn workspace @openvaa/supabase test:unit && yarn workspace @openvaa/supabase typecheck && yarn test:unit:tests` | ✅ | ⬜ pending |
| 203-04-01 | 04 | 3 | FIX-04, I18N-12 | T-203-15, T-203-17 | Spec and project: sign-in stores `sv`, then `fi`; send-email in Inbucket per candidate locale and project default; account-access override in Inbucket, escaped; singleton restored | E2E spec | `yarn test:unit:tests` (config) | ❌ W0 (created by this task) | ⬜ pending |
| 203-04-02 | 04 | 3 | FIX-04, I18N-12 | T-203-16 | R1-R3 red with each fix reverted, G green; covering `--project perm-closed-project` green with deltas | E2E targeted | `flock -o "$HOME/.openvaa-e2e-v2.lock" tests/scripts/e2e-run.sh --run-dir tests/e2e-runs/203-<name> --no-db-reset --no-watch --project <p>` | ✅ | ⬜ pending |
| 203-04-03 | 04 | 3 | FIX-04, I18N-12 | T-203-16 | Phase-close full run green against the last full run on record + summed deltas; todos closed | E2E full | `flock -o "$HOME/.openvaa-e2e-v2.lock" tests/scripts/e2e-run.sh --run-dir tests/e2e-runs/203-full --no-db-reset --no-watch` | ✅ | ⬜ pending |

*Status: ⬜ pending · ✅ green · ❌ red · ⚠️ flaky*

---

## Wave 0 Requirements

- [ ] (203-01-01) `apps/supabase/supabase/tests/database/61-candidate-mail-locale.test.sql`, red on today's schema.
- [ ] (203-01-02, 203-02-01, 203-02-02, 203-03-01, 203-03-02) the new unit cases, each seen red before its code change (recorded in the plan's evidence file).
- [ ] (203-04-01) `tests/tests/specs/contestant/candidate-mail.spec.ts` and project `candidate-mail`, red with each fix reverted (203-04-02).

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

**Approval:** pending
