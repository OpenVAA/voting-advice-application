---
phase: 203-candidate-mail-in-the-candidates-language-and-brand
verified: 2026-12-02T12:05:00Z
status: passed
score: 3/3 must-haves verified
overrides_applied: 0
human_verification:
  - test: "On the merged wave B tree (HEAD bc2bc3db3 or later), under the E2E lock, reset the local database and run `yarn workspace @openvaa/supabase test:db`, `yarn db:lint:sql` and `yarn check:schema-equivalence`"
    expected: "Applied migrations = tree (00001..00010); `63-candidate-mail-locale.test.sql` 30/30 ok, `07-rpc-security` 47/47, `21-entity-organization` 23/23, whole suite `Result: PASS`; lint exit 0; schema-equivalence EQUAL"
    why_human: "The database legs of this phase were run only on the phase branch (migration then numbered 00008, before 201's 00008 and 202's 00009 existed). Every phase-close record states `test:db` and `db:lint:sql` were not re-made on the merged tree, and this verification was instructed not to touch the database. Behaviour on the merged schema is covered by the green E2E run, but the pgTAP contract (privileges, malformed-locale fallback, override filtering) has not been executed against the merged migration chain."
---

# Phase 203: Candidate Mail in the Candidate's Language and the Instance's Brand — Verification Report

**Phase Goal:** Mail a candidate receives is in the language they use and carries the instance's own name and wording.
**Verified:** 2026-12-02T12:05:00Z (worktree `/home/user/vaa-wt/merge`, branch `gsd/v2.18-wave-b-merge`, HEAD `bc2bc3db3`)
**Status:** passed
**Re-verification:** No — initial verification

## Goal Achievement

### Observable Truths

| # | Truth (ROADMAP SC) | Status | Evidence |
|---|---|---|---|
| 1 | A candidate's preferred locale is stored with their account when they choose or use a language, and both readers (`getBasicUserData` and `resolve_email_variables`) read the same key (FIX-04) | VERIFIED | Writer: `supabaseDataWriter.ts:290-296` `_updateUserSettings` → `auth.updateUser({ data: { preferred_locale } })`, supported codes only. Caller: `contestant/(protected)/+layout.server.ts:77-82` stores `getLocale()` when supported and different from `user.settings.language`, before the gates, awaited, failure logged. Reader 1: `supabaseDataWriter.ts:417` `user.user_metadata?.[PREFERRED_LOCALE_KEY]` (const `'preferred_locale'`, line 109). Reader 2: migration `00010` / `schema/502-email-helpers.sql` reads `au.raw_user_meta_data->>'preferred_locale'`. E2E `candidate-mail` test 1 (sign in under `/sv/` stores `sv`, same-language reload writes nothing (`updated_at` unchanged), `/fi/` stores `fi`) green in `waveB-final-full`; red with plan 02's layout diff reverted (`waveB-203-04-red`: expected `"sv"`, received `undefined`). |
| 2 | A mail sent to a candidate by the Admin App or `send-email` is in that candidate's stored locale, and in the project's default locale when none is stored, shown in Inbucket for an fi and an sv candidate (FIX-04) | VERIFIED | `resolve_email_variables` (00010) answers a well-formed stored locale else `projects.default_locale`, and returns `default_locale` as a fifth column; names localised with the project default as fallback. `send-email/index.ts:161-165` → `pickTemplateLocale` (`templateVars.ts:75-86`): recipient → project default → first template. The Admin App sends through the same function (`supabaseAdminWriter.ts:132` `functions.invoke('send-email')`). E2E test 2: four candidates stored `fi`, `sv`, `da` (no template), none; mail catcher shows fi, sv, project default, project default; green in `waveB-final-full`, red with `send-email/index.ts` reverted (`waveB-203-04-red-b`: expected `<tag> en`, received `<tag> fi`). |
| 3 | An account-access mail (sign-in link, recovery link) carries the project's app name and its translation overrides, shown for a project with overrides set (I18N-12) | VERIFIED | `account_access_mail_settings(uuid)` (00010, service_role only) returns `defaultLocale` + only `dynamic.appName` / `accountAccess.%` string overrides. `account-access/index.ts:303,417` read it on both mail paths; `linkIssue.ts:158-162`, `addressConfirmation.ts:116` resolve locale request → project default → `en` and fall back to shipped texts on a failed read. `mailTemplates.ts`: every subject `{appName}: …` in all 7 locales × 3 mails, `parseMailSettings` with bounds and single-line rule, per-exact-locale overrides, html-escaped. E2E test 3: sv recovery mail subject `<tag> Valkompass: <tag> återställ <b>x</b>`, override intro present as text and escaped in html; fi mail keeps `Vaalikone: Salasanan palautus`. Green in `waveB-final-full`, red with plan 03's account-access diffs reverted (`waveB-203-04-red-c`). Sign-in link subjects (`Election Compass: Sign-in link`, `Vaalikone: Kirjautumislinkki`) are exercised by every project reading `SIGN_IN_LINK_EMAIL_SUBJECT*`, all green in the full run. |

**Score:** 3/3 truths verified

### Required Artifacts

| Artifact | Expected | Status | Details |
|---|---|---|---|
| `apps/supabase/supabase/migrations/00010_candidate_mail_locale_and_brand.sql` | resolve_email_variables fallback + 5th column; settings reader | VERIFIED | Manifest sha `40ff1213…` matches file; `yarn assert:migrations-frozen` passes (10 migrations). Function bodies byte-equal to `schema/502-email-helpers.sql`. No overlap with 201's `00008` or 202's `00009` (different functions). |
| `apps/supabase/supabase/tests/database/63-candidate-mail-locale.test.sql` | pgTAP proof | EXISTS, NOT RE-RUN on merged tree | `plan (30)`; `07-rpc-security` merged to `plan (47)` (202 kept 44, 203 added 3), `21-entity-organization` 5 columns. See human item. |
| `apps/supabase/supabase/functions/send-email/{index,templateVars}.ts` | locale pick | VERIFIED | Wired, unit tests green. |
| `apps/supabase/supabase/functions/account-access/{mailTemplates,linkIssue,addressConfirmation,index}.ts` | branded mails | VERIFIED | Wired through `deps.mailSettings`. |
| `apps/frontend/src/lib/api/adapters/supabase/dataWriter/supabaseDataWriter.ts`, `base/{dataWriter.type,universalDataWriter}.ts` | writer + reader | VERIFIED | |
| `apps/frontend/src/routes/contestant/(protected)/+layout.server.ts` | store on use | VERIFIED | |
| `tests/tests/specs/contestant/candidate-mail.spec.ts` + `playwright.config.ts` project `candidate-mail` | E2E proof | VERIFIED | 3 tests, in `PERM_CHAIN_ANCHOR`. |

### Key Link Verification

| From | To | Via | Status |
|---|---|---|---|
| protected layout load | `updateUserSettings` | `dataWriter.updateUserSettings({ settings: { language: lang } })` | WIRED |
| `updateUserSettings` | `resolve_email_variables` | `user_metadata.preferred_locale` key (same literal both sides) | WIRED |
| `resolve_email_variables` | `send-email` | `preferred_locale`, `default_locale` → `pickTemplateLocale` | WIRED |
| Admin App | `send-email` | `supabaseAdminWriter.sendEmail` → `functions.invoke('send-email')` | WIRED |
| `account-access` | `account_access_mail_settings` | `admin.rpc(...)` → `parseMailSettings` → `render*Mail` | WIRED |

### Data-Flow Trace (Level 4)

| Artifact | Data | Source | Real data | Status |
|---|---|---|---|---|
| send-email rendered mail | template locale | `auth.users.raw_user_meta_data`, `projects.default_locale` | Yes (E2E reads real mails from the catcher) | FLOWING |
| account-access mail | app name / overrides | `app_settings.customization.translationOverrides` | Yes (E2E writes real override keys) | FLOWING |

### Behavioral Spot-Checks

| Behavior | Command | Result | Status |
|---|---|---|---|
| send-email + account-access unit suites | `npx vitest run supabase/functions/send-email/templateVars.test.ts supabase/functions/account-access` (apps/supabase) | 9 files, 872 tests passed | PASS |
| writer / layout / round-trip unit suites | `npx vitest run` on the 4 files of plan 02 (apps/frontend) | 4 files, 383 tests passed | PASS |
| migration freeze | `yarn assert:migrations-frozen` | manifest matches | PASS |
| E2E full run (merged tree) | `tests/e2e-runs/waveB-final-full/results.json` (read, not re-run) | 872 expected, 0 unexpected, 0 skipped, exit 0, no VOID marker, head `f76480489` (later commits touch only `.planning`) | PASS |
| E2E red-first | `waveB-203-04-red`, `-red-b`, `-red-c` results.json | each fails on its discriminating assertion; green `waveB-203-04-green` 3/3 | PASS |

### Probe Execution

Not applicable (no probe declared by the phase).

### Requirements Coverage

| Requirement | Source Plan | Status | Evidence |
|---|---|---|---|
| FIX-04 | 203-01, 203-02, 203-04 | SATISFIED | Truths 1-2 |
| I18N-12 | 203-01, 203-03, 203-04 | SATISFIED | Truth 3 |

No orphaned requirements.

### Anti-Patterns Found

| File | Line | Pattern | Severity | Impact |
|---|---|---|---|---|
| `account-access/index.ts` | 218 | `TODO` | Info | Pre-existing (blame `66a93520c`), not this phase |
| `dataWriter.type.ts` | 680, 690 | `TODO` | Info | Pre-existing |

No debt marker added by this phase; comment-hygiene scan of the added lines in all phase code commits found no planning references or history narrative.

### Human Verification Required

### 1. Database legs on the merged tree

**Test:** Under the E2E lock, `yarn db:reset`, then `yarn workspace @openvaa/supabase test:db`, `yarn db:lint:sql`, `yarn check:schema-equivalence`.
**Expected:** Applied = tree (00001..00010); file 63 30/30, whole suite PASS; lint exit 0; schema-equivalence EQUAL.
**Why human:** Only run on the phase branch (as `00008`); every wave B close record says these were not re-made on the merged tree, and this verification was barred from touching the database.

### Gaps Summary

No gaps. All three success criteria are implemented, wired and shown in the mail catcher by the `candidate-mail` E2E project (red first, green in the 872/872 full run). The remaining item is a confirmation that the pgTAP contract, plpgsql lint and schema equivalence hold on the renumbered, merged migration chain. Operator note, outside this phase: the Nuorten vaalikone instance must set `translationOverrides['dynamic.appName']` in its imported settings for its mails to carry its name.

---

_Verified: 2026-12-02T12:05:00Z_
_Verifier: Claude (gsd-verifier)_


## Resolution of the human item (orchestrator, 2026-12-02)

Run on the merged wave B tree under the E2E lock, after a reset to the tree's migrations (00001..00010 applied):
`yarn workspace @openvaa/supabase test:db` — Files=69, Tests=3119, Result: PASS (file 63 included);
`yarn db:lint:sql` — exit 0; `yarn check:schema-equivalence` — EQUAL (schema files vs migrations, 44 s).
The item is discharged and the status set to passed.
