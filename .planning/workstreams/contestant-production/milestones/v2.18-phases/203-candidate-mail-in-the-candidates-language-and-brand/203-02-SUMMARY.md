---
phase: 203-candidate-mail-in-the-candidates-language-and-brand
plan: 02
subsystem: frontend (data writer, Contestant App protected load)
tags: [i18n, auth, contestant-app]
requires: []
provides:
  - "DataWriter.updateUserSettings({ settings: { language } }) -> auth.updateUser({ data: { preferred_locale } }), supported locales only"
  - "getBasicUserData reads user_metadata.preferred_locale (supported codes only, else undefined)"
  - "Protected Contestant layout stores a changed, supported request locale before the gates"
affects: [203-04, 201, 202, 205]
key-files:
  modified:
    - apps/frontend/src/lib/api/base/dataWriter.type.ts
    - apps/frontend/src/lib/api/base/universalDataWriter.ts
    - apps/frontend/src/lib/api/adapters/supabase/dataWriter/supabaseDataWriter.ts
    - apps/frontend/src/lib/api/adapters/supabase/dataWriter/supabaseDataWriter.test.ts
    - apps/frontend/src/routes/contestant/(protected)/+layout.server.ts
    - apps/frontend/src/routes/contestant/(protected)/layout.server.test.ts
    - apps/frontend/src/routes/contestant/(protected)/layout.tracking.test.ts
    - apps/frontend/src/lib/api/adapters/supabase/getUserRoundTrip.test.ts
decisions:
  - "Supported-locale check reads staticSettings.supportedLocales directly in both the writer and the layout (no duplicated list)"
  - "The write is awaited and its failure only logged with a fixed message and { err }"
metrics:
  completed: 2026-12-01
  tasks: 2
---

# Phase 203 Plan 02: Candidate preferred-locale writer Summary

A candidate's language now has a writer: every protected Contestant App load whose request locale is supported and differs from the stored one stores it as `user_metadata.preferred_locale` (the key `resolve_email_variables` reads) once, before the gates, through `DataWriter.updateUserSettings`; `getBasicUserData` reads that key and answers only a supported code.

**Last code commit:** `78b52c7a6`.

## Commits

| Task | Commit | Subject |
| ---- | ------ | ------- |
| 1 | `5469301e6` | feat(203-02): store a candidate's preferred locale and read it under the mail reader's key |
| 2 | `78b52c7a6` | feat(203-02): the protected Contestant layout stores a changed, supported request locale before the gates |

(Each commit holds its red-first test cases with the code; the red runs are recorded in `evidence/203-02-vitest.md`.)

## Verification

- Writer cases red (10) then green (313/313); layout and round-trip cases red (5) then green.
- Whole frontend unit suite: 351 files passed, 9829 tests passed (33 skipped), exit 0.
- `TURBO_ENV_MODE=loose yarn lint:check` exit 0 (incl. frontend svelte-check, 0 errors); `yarn format:check` clean for touched files.

## Deviations from Plan

1. **[Rule 3 - Blocking] `layout.tracking.test.ts` changed.** The plan expected it green unchanged, but its fake writer has no `updateUserSettings` and its fake user stored no language, so the new step threw there. Its fake user now stores `settings: { language: 'en' }` (the request's own locale; no write). No tracking assertion changed. Commit `78b52c7a6`.
2. **Test (g) mocks `getLocale`** through `vi.mock('$lib/paraglide/runtime', …)` over the repo's runtime test double (the double has no `overwriteGetLocale`).
3. **Extra writer case:** `updateUserSettings` with no language refuses as well.

## Deferred E2E

Per the plan's own deferral and the wave rules: no run here. The orchestrator's wave runs should cover:
- `--project perm-closed-project` (the load behind every protected Contestant project) or the full run that contains it;
- plan 04's `candidate-mail` test 1 (`stores the language a candidate uses`) is this plan's browser proof; its red half needs this plan's `+layout.server.ts` diff (`78b52c7a6` only) reverse-applied.
Expected test-count delta from this plan alone: 0.

## Known Stubs

None.

## Threat Flags

None beyond T-203-05..08 (mitigated: supported codes only, own-session `user_metadata` only, write only on difference, fixed log message).

## Self-Check: PASSED

Commits `5469301e6`, `78b52c7a6` on the branch; evidence file present.
