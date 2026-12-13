---
phase: 203-candidate-mail-in-the-candidates-language-and-brand
plan: 03
subsystem: edge-functions (account-access), E2E constants, docs
tags: [i18n, branding, mail, edge-functions]
requires: [203-01]
provides:
  - "account-access subjects '{appName}: <subject>' with DEFAULT_APP_NAMES held to dynamic.appName"
  - "accountAccess.<signIn|recovery|addressConfirmation>.<subject|intro|linkLabel|once|ignore> overrides, exact-locale, escaped in html"
  - "mail locale: request -> project default -> en; settings read failure renders shipped texts"
affects: [203-04]
key-files:
  modified:
    - apps/supabase/supabase/functions/account-access/mailTemplates.ts
    - apps/supabase/supabase/functions/account-access/mailTemplates.test.ts
    - apps/supabase/supabase/functions/account-access/linkIssue.ts
    - apps/supabase/supabase/functions/account-access/linkIssue.test.ts
    - apps/supabase/supabase/functions/account-access/addressConfirmation.ts
    - apps/supabase/supabase/functions/account-access/addressConfirmation.test.ts
    - apps/supabase/supabase/functions/account-access/index.ts
    - tests/tests/utils/invitationConstants.ts
    - tests/tests/fixtures/shared/identityProviderFlow.fixture.ts
    - apps/docs/src/routes/(content)/developers-guide/backend/email/+page.md
    - apps/docs/src/routes/(content)/developers-guide/backend/edge-functions/+page.md
    - instance/README.md
decisions:
  - "LINK_MARKER and SignInMailTemplate removed (nothing else imported them); records are MailSentences"
  - "Every sentence (not only overrides) is HTML-escaped in the html part, so apostrophes render as &#39;"
  - "Settings read sits after the sign-up check (link issue) / after the caller checks (address confirmation) and before the confirm-page URL and the slot"
metrics:
  completed: 2026-12-01
  tasks: 3
---

# Phase 203 Plan 03: Branded account-access mails Summary

The three account-access mails now carry the project's app name in every subject (`Election Compass: Sign-in link`, `Vaalikone: Kirjautumislinkki`, …), take a project's `dynamic.appName` and `accountAccess.*` translation overrides per exact locale as escaped text with bounds and a single-line rule for subject and app name, and fall back from the request locale to the project's default locale before `en`. Both mail paths read the settings through `account_access_mail_settings` (from 203-01); a failed read renders the shipped texts and logs one fixed line through `say()`.

**Last code commit:** `921a5c810` (docs commit `ae7db9e03` after it touches no code).

## Commits

| Task | Commit | Subject |
| ---- | ------ | ------- |
| 1 | `b5e3d48fa` | feat(203-03): account-access mails carry the app name and a project's overrides, with the E2E subjects |
| 2 | `921a5c810` | feat(203-03): both account-access mail paths read the project's mail settings and fall back to its default locale |
| 3 | `ae7db9e03` | docs(203-03): describe the branded account-access mails and how a deployment renames them |

## Verification (evidence in `evidence/203-03-vitest.md`)

- `mailTemplates.test.ts` red (125 of 254) then green (254); account-access suite red (53 of 850) then green (850).
- `apps/supabase` unit tests 1353/1353; deno typecheck exit 0; `yarn test:unit:tests` 495/495; `TURBO_ENV_MODE=loose yarn lint:check` exit 0.

## Deviations from Plan

1. **[Rule 3] `linkIssue.test.ts` / `addressConfirmation.test.ts` subject comparisons changed in Task 1's commit**, not Task 2's: they compared to `*_MAIL_TEMPLATES.<l>.subject`, which now holds `{appName}: …`, so they read the rendered subject instead; otherwise Task 1's commit would have left them red.
2. **Order assertions** in both files gained the `mailSettings` step (41 cases) and two address-confirmation cases read the slot call at index 2 instead of 1. No assertion was weakened.
3. **Extra cases**: the app name escaped in html; an empty sentence ignored; values of exactly 200/100 characters kept; a non-locale fallback (`__proto__`, `toString`, numbers) never resolves.
4. **Address confirmation reads the settings before taking its slot** (the locale, which the settings now decide, was already resolved there before the slot).

## Deferred E2E

No run here (plan's own deferral; wave rules). For the orchestrator:
- The changed subjects reach every project that reads `SIGN_IN_LINK_EMAIL_SUBJECT`, `SIGN_IN_LINK_EMAIL_SUBJECT_FI`, `RECOVERY_LINK_EMAIL_SUBJECT` or `ADDRESS_CONFIRMATION_EMAIL_SUBJECT` (invitation, registration, recovery, contestant-journey, identity-provider, bank-auth, perm-localisation-positive): `--project perm-closed-project` or the full run. The served `account-access` bundle must be the new one (the wrapper's edge runtime serves the tree).
- Plan 04's `candidate-mail` test 3 is this plan's browser proof; its red half needs this plan's diffs of `account-access/{mailTemplates,linkIssue,addressConfirmation,index}.ts` (`b5e3d48fa`^..`921a5c810`) reverse-applied.
Expected test-count delta from this plan alone: 0.

## Operator note

The Nuorten vaalikone instance must put its name into its imported `app_settings.customization.translationOverrides['dynamic.appName']` for the mails to carry it; `instance/messages` does not reach an Edge Function.

## Known Stubs

None.

## Threat Flags

None beyond T-203-09..14 (all mitigated as planned).

## Self-Check: PASSED

Commits `b5e3d48fa`, `921a5c810`, `ae7db9e03` on the branch; evidence present.
