---
phase: 268-per-project-locale-subsets
plan: 09
subsystem: supabase-edge-functions, mail
tags: [i18n, multi-tenant, mail, edge-functions, locale-subset]
requires: [268-02 (`account_access_mail_settings` answers `locales`, the project's stored subset or a JSON null)]
provides:
  - "`MailSettings.locales: ReadonlyArray<MailLocale> | null` (null = the project offers every locale); `EMPTY_MAIL_SETTINGS.locales = null`"
  - "`parseMailSettings` reads `locales`: the list's mail locales, in order, once each; null for null, absent, a non-list or a list that keeps none"
  - "`resolveMailLocale(input, settings?: Pick<MailSettings, 'defaultLocale' | 'locales'>)`: the input only when it is a mail locale the project offers, else the project's default when it is a mail locale, else `DEFAULT_MAIL_LOCALE`"
  - "the five call sites (sign-in/recovery link issue, address confirmation, address-change notice, administrators' link mail, request-outcome notice) pass the settings"
affects: [268-12 (docs), 268-13 (full run), Phase 270 (meets this plan in `parseMailSettings`)]
tech-stack:
  added: []
  patterns: [one per-project settings read carries the subset; resolution falls back to the project default]
key-files:
  created: []
  modified:
    - apps/supabase/supabase/functions/_shared/mailTemplates.ts
    - apps/supabase/supabase/functions/_shared/mailTemplates.test.ts
    - apps/supabase/supabase/functions/_shared/mailSettings.test.ts
    - apps/supabase/supabase/functions/account-access/linkIssue.ts
    - apps/supabase/supabase/functions/account-access/linkIssue.test.ts
    - apps/supabase/supabase/functions/account-access/addressConfirmation.ts
    - apps/supabase/supabase/functions/account-access/addressConfirmation.test.ts
    - apps/supabase/supabase/functions/contestant-admin/operations.ts
    - apps/supabase/supabase/functions/contestant-admin/operations.test.ts
decisions:
  - "The five one-line call-site changes (`settings.defaultLocale` → `settings`) went into Task 1's commit rather than Task 2's. The new signature does not accept a string, so Task 1's own verify (Deno check) cannot pass without them, and the old call shape would have silently lost the project-default fallback between the two commits. Task 2's commit holds the site tests. Pending operator review (reversible; commit layout only)."
metrics:
  duration: ~1 h 05 min (of which ~46 min E2E)
  completed: 2026-12-17
---

# Phase 268 Plan 09: Account mails are sent in a locale the project offers Summary

The Edge Functions now choose a mail's locale inside the project's subset. They read the subset from the per-project settings read they already make (`account_access_mail_settings`, which plan 268-02 extended with `locales`). If a request names a locale the project does not offer, or a recipient's stored preferred locale is outside the subset, the mail goes out in the project's default. The confirm page for sign-in, recovery and address confirmation uses the same resolved locale. A project that stores no subset (`locales` null) gets exactly the same locale choice as before. `send-email` and `signInLink.ts` are unchanged, as the plan specifies.

## Operator round and standing decisions

- Every item is at ★. P2 ★: this plan ran exactly the seven named projects, one at a time.
- Standing decision (Kalle): compiled locales outside the pool redirect to the default, and E2E tests use only offered locales. The suite's project stores no subset, so every mail keeps its locale and every project's expected delta is 0.
- Phase 270 note (Informational): this plan adds only the `locales` member to `MailSettings`/`parseMailSettings`. `senderName`/`adminContact` are left for 270. The SQL answer already carries them, and they are still not parsed.

## Tasks

| Task | Name | Commit | Files |
| ---- | ---- | ------ | ----- |
| 1 | `MailSettings.locales`, its parse and the subset-aware `resolveMailLocale` `[db]` | `ed12494d1` | `mailTemplates.ts` and its test, `mailSettings.test.ts`, plus the five one-line site changes in `linkIssue.ts`, `addressConfirmation.ts`, `operations.ts` (see Deviations) |
| 2 | The five call sites: subset tests per site `[db]` | `6888256d9` | `linkIssue.test.ts`, `addressConfirmation.test.ts`, `operations.test.ts` |

## Red first

- **Task 1:** I wrote the tests against the unchanged module, and 27 cases failed across `_shared`. Every new `parseMailSettings` `locales` case failed, including the `EMPTY_MAIL_SETTINGS.locales` null case and the two whole-object pins that gained `locales: null`. Every new subset case of `resolveMailLocale` failed. The rewritten "project default" cases failed because they now pass `{ defaultLocale, locales }` instead of a bare string. The `fetchMailSettings` case for carrying `locales` also failed. One new case, "a requested locale inside the subset is itself", passed on both sides by design. With the module change in place: 18 files, 830/830.
- **Task 2:** I added the site tests with the new module in place and the sites still passing `settings.defaultLocale`, and 11 cases failed. All seven new subset cases failed:
  - linkIssue: sign-in and recovery.
  - addressConfirmation: one case.
  - operations: address-change notice, link mail, request-outcome notice.
  
  The four existing project-default cases also failed, because a bare string is no longer read as settings. After the sites changed: `@openvaa/supabase` 43 files, 1828/1828.

## Behaviour cases (all green)

- `parseMailSettings(...).locales`: `['fi','en']` gives `['fi','en']`; `null`, absent, `'fi'` and `['xx']` give null; `['fi','xx','fi']` gives `['fi']`. `EMPTY_MAIL_SETTINGS.locales` is null.
- `resolveMailLocale`: `('sv', {fi, [fi,en]})` → `fi`; `('en', same)` → `en`; `('sv', {fi, null})` → `sv`; `('xx', {fi, null})` → `fi`; `('sv', {xx, [fi]})` → `en` (shipped default); `('sv')` → `sv`; `('constructor', …)` never resolves as itself, with or without a subset. The closed-set cases (upper case, region, whitespace, prototype keys, non-strings) are kept for both forms.
- linkIssue: sign-in and recovery requested in `sv` under `{fi, [fi,en]}` render the `fi` subject, and the redirect check and the link both name `/fi/auth/confirm`. With `locales: null`, `sv` and `/sv/auth/confirm` are kept.
- addressConfirmation: the same pair (`fi` with `/fi/auth/confirm`; `sv` with `/sv/auth/confirm`).
- operations: the address-change notice (stored `sv`), the administrators' recovery link to an account whose stored locale is `sv` (mail, subject and the redirect check's confirm URL) and the request-outcome notice (`preferred_locale: 'sv'`) each go out in `fi` under `[fi,en]` and in `sv` with no subset.

## Acceptance greps

- `grep -c "fallback?: unknown" _shared/mailTemplates.ts` → `0`.
- `grep -c "resolveMailLocale(.*settings.defaultLocale)"` → 0 in each of the three files.
- `grep -c "resolveMailLocale(.*, settings)"` → linkIssue 1, addressConfirmation 1, operations 3, total 5.
- The three renderer-internal `resolveMailLocale(locale)` calls are unchanged.

## Checks

All at `6888256d9`, each exit 0:
- `yarn workspace @openvaa/supabase test:unit`: 43 files, 1828 tests.
- `yarn workspace @openvaa/supabase typecheck` (Deno check, `DENO_CERT` set).
- `yarn test:unit` with `DENO_CERT=/root/.ccr/ca-bundle.crt`: 27/27 tasks.
- `yarn build`: 14/14 tasks.
- `yarn lint:check`, including the frontend and docs svelte-check, both 0 errors: warnings only, the same pre-existing ones as at 268-08 (dev-seed 15, frontend 1).
- `yarn format:check`.
- The frontend translation-review scripts import `mailTemplates.ts` but neither build `MailSettings` nor call `resolveMailLocale`, so they are unaffected.

## E2E

Before the runs, no `e2e-run.sh` or Playwright process was running, Supabase was up, and the `.env` `PUBLIC_SUPABASE_PUBLISHABLE_KEY`/`SUPABASE_SECRET_KEY` equalled `supabase status -o env`. Every run was at `6888256d9` (the run dir's `head`), made one at a time, and each restored the shared stack (`restore: ok`). I compared per-project counts with `restack/E2E-EXPECTED.json`, and each project's test titles, as multisets, with the last whole-suite run `268-08-perm-closed-project`.

| Run dir | exit / wrapper-exit | void | expected / unexpected / skipped / flaky | leaf count | delta | titles = 268-08 |
| --- | --- | --- | --- | --- | --- | --- |
| `tests/e2e-runs/268-09-candidate-mail` | 0 / 0 | no | 5 / 0 / 0 / 0 | `candidate-mail` 3 | 0 | yes |
| `tests/e2e-runs/268-09-invitation-contract` | 0 / 0 | no | 18 / 0 / 0 / 0 | `invitation-contract` 16 | 0 | yes |
| `tests/e2e-runs/268-09-contestant-password-recovery` | 0 / 0 | no | 8 / 0 / 0 / 0 | `contestant-password-recovery` 6 | 0 | yes |
| `tests/e2e-runs/268-09-perm-localisation-positive` | 0 / 0 | no | 522 / 0 / 0 / 0 | `perm-localisation-positive` 2 (66 projects incl. dependencies) | 0 for every project | yes |
| `tests/e2e-runs/268-09-admin-nomination-review` | 0 / 0 | no | 49 / 0 / 0 / 0 | `admin-nomination-review` 47 | 0 | yes |
| `tests/e2e-runs/268-09-admin-contestants` | 0 / 0 | no | 49 / 0 / 0 / 0 | `admin-contestants` 47 | 0 | yes |
| `tests/e2e-runs/268-09-contestant-journey` | 0 / 0 | no | 7 / 0 / 0 / 0 | `contestant-journey` 3 | 0 | yes |

There is no title pin change and no test-count delta. The last whole-suite run is still `268-08-perm-closed-project`.

## Deviations from Plan

1. **[Rule 3] The five one-line call-site changes are in Task 1's commit.** The new second parameter is `Pick<MailSettings, 'defaultLocale' | 'locales'>`. With the sites still passing `settings.defaultLocale` (a `string | null`), Task 1's required Deno check fails with five TS2345 errors. At runtime the old call would also have lost the project-default fallback. So the sites changed with the module, and Task 2's commit holds the tests the plan names for it. Task 2's red was still seen, with the sites temporarily on the old call (see Red first). The commit layout is pending operator review.
2. **Existing `resolveMailLocale` cases rewritten to the new signature.** `resolveMailLocale(x, 'fi')`/`(x, 'sv')` became `resolveMailLocale(x, { defaultLocale: …, locales: null })`, with an added `locales: ['sv','fi']` assertion. The "fallback outside the set" table now passes the value as `defaultLocale`. Two whole-object pins in `parseMailSettings`, "drops unknown keys…" and "round-trips a well-formed answer", gained `locales: null`.

No auth gates. No package installed.

## Known Stubs

None.

## Threat Flags

None beyond the plan's threat model.
- T-268-30: `resolveMailLocale` returns only `MAIL_LOCALES` members, and the prototype-name cases are pinned with and without a subset.
- T-268-31: the `settings.locales` check falls back to the project default, with unit cases at each of the five sites.
- T-268-32: the settings are still read per `request.projectId` by the existing readers, which are unchanged.

## Pending for the operator

- The commit layout from Deviation 1, which is reversible.

## Self-Check: PASSED

- FOUND: commits `ed12494d1`, `6888256d9` on `origin/feat/multi-tenant-foundations`
- FOUND: the seven `tests/e2e-runs/268-09-*` run dirs, each exit 0 / wrapper-exit 0, no VOID marker, results.json 0 unexpected / 0 skipped / 0 flaky
- `git status` clean after the runs
