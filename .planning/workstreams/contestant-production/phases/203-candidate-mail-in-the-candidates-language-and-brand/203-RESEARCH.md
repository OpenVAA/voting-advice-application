# Phase 203: Candidate Mail in the Candidate's Language and the Instance's Brand - Research

**Researched:** 2026-11-30 (tree `94df882d2`, `feat/v2.18-contestant-production` with Phases 197-200, 189.1.2 key reads and the instance overlay merged)
**Domain:** Supabase auth user metadata, SQL email helpers, the `send-email` and `account-access` Edge Functions, the Contestant App's protected server load
**Confidence:** HIGH on the current code (read line by line); MEDIUM on two runtime assumptions listed under § Assumptions

## Summary

FIX-04 has two readers and no writer. `SupabaseDataWriter._getBasicUserData` (`apps/frontend/src/lib/api/adapters/supabase/dataWriter/supabaseDataWriter.ts` l.392-393) reads `user.user_metadata.language` and defaults to `'en'`; `public.resolve_email_variables` (`apps/supabase/supabase/schema/502-email-helpers.sql` l.56-62) reads `raw_user_meta_data->>'preferred_locale'` and defaults to `'en'`. Nothing writes either key: `updateUserSettings` is a commented-out TODO in `apps/frontend/src/lib/api/base/dataWriter.type.ts` l.236-242 and `BasicUserData.settings.language` has no consumer anywhere in `apps/frontend/src`. `send-email` (`functions/send-email/index.ts` l.155-163) picks the recipient's template by `preferred_locale` and falls back to the FIRST key of the caller's `templates` object, not to the project's default locale. The Admin App's only mail path is `SupabaseAdminWriter.sendEmail` (`lib/api/adapters/supabase/adminWriter/supabaseAdminWriter.ts` l.121), which invokes `send-email`; there is no Admin UI that sends mail, and no E2E test reaches `send-email` today.

I18N-12: the `account-access` mails (`functions/account-access/mailTemplates.ts`) are fixed sentences in seven locales, built by `template(subject, intro, linkLabel, once, ignore)`, with a TODO at l.58 asking for `appName` and `translationOverrides`. The locale comes from the request (the frontend always sends it: `supabaseDataWriter.ts` l.315-337) and falls back to the constant `DEFAULT_MAIL_LOCALE = 'en'`. The project's app name is the translation key `dynamic.appName` (`apps/frontend/messages/<locale>/dynamic.json`, e.g. en "Election Compass", fi "Vaalikone", sv "Valkompassen"), which a publisher overrides through `app_settings.customization.translationOverrides` (a `Record<key, LocalizedString>`, `packages/app-shared/src/data/schemas/storedCustomization.schema.ts`). The instance overlay (`instance/messages/<locale>.json`) is laid over the catalogues at frontend build time only; an Edge Function is its own deployment unit and cannot read it. The database is the only customisation source both the frontend and an Edge Function can read.

**Primary recommendation:** one appended migration (numbered highest on the branch + 1 at execution; `00010` after the wave-order renumbering at merge) that (a) makes `resolve_email_variables` fall back to `projects.default_locale` instead of `'en'`, accept only a well-formed stored locale, and return the project's default locale as a fifth column, and (b) adds a service-role-only reader `public.account_access_mail_settings(p_project_id)` returning the project's default locale and only the mail-relevant translation overrides. A Contestant App writer stores `preferred_locale` from the protected layout's server load whenever the request's locale differs from the stored one. `send-email` falls back to the project default before the first template. `account-access` resolves the mail locale as request locale, then project default, then `en`, puts the app name in every subject, and lets `accountAccess.*` overrides replace its sentences, all inserted as text.

## Phase Requirements

| ID | Description | Research support |
|----|-------------|------------------|
| FIX-04 | A candidate's preferred locale is stored with their account, and mail sent to them by the Admin App or `send-email` uses that locale | § Writer; § resolve_email_variables; § send-email template choice |
| I18N-12 | Account-access mails carry the project's app name and translation overrides | § account-access brand; § mail settings reader |

## Current Code (verified)

### Readers of the preferred locale
- `supabaseDataWriter.ts` l.392-393: `const language = (user.user_metadata?.language as string) ?? 'en';` returned as `settings: { language }` (l.440). `user` is the verified user of `getUser()` (from `locals.safeGetSession` on the server, Phase 198), so its `user_metadata` is the auth server's current row, not the token's copy.
- `supabaseDataWriter.test.ts` l.820, 915-920, 1383, 1688, 3592 pin `user_metadata: { language: ... }` and "defaults language to en when not in user_metadata".
- `502-email-helpers.sql` l.56-62: `COALESCE(au.raw_user_meta_data->>'preferred_locale', 'en')`; `u_locale` also feeds `public.get_localized(con.name, u_locale)` etc. without the project default (l.124-126, 152), so a name missing in the user's locale falls back to `'en'` (the third argument's default in `010-utility-functions.sql` l.30).
- `packages/supabase-types/src/database.ts` l.1336 types the four return columns; `database.overrides.ts` l.12 and `RPC-NULLABILITY.md` § 1 record "4 columns, 0 overridden".
- pgTAP: `07-rpc-security.test.sql` § 7 (service_role only), `21-entity-organization.test.sql` TEST C (calls with four arguments, reads `variables`).

### send-email
- l.155-163: `const defaultLocale = availableLocales[0]; const locale = availableLocales.includes(recipient.preferred_locale) ? recipient.preferred_locale : defaultLocale;`
- `templateVars.ts` holds the pure helpers (vitest-importable); `flowConformance.test.ts` asserts properties of `index.ts` source text, so a moved line may need its assertion updated, never weakened.
- `PUBLIC_PROJECT_ID` binds the RPC to the deployment's project (l.122-127).

### account-access
- `mailTemplates.ts`: `SIGN_IN_MAIL_LOCALES` (7), `DEFAULT_MAIL_LOCALE = 'en'`, `LINK_MARKER`, `template()` freezes `{ subject, text, html }` built from five sentences, three template records, `resolveMailLocale(input)`, three `render*Mail(locale, link)`, private `render()` that wraps html in `<div lang>` and escapes the link.
- Locale use: `linkIssue.ts` l.156-184 (`resolveMailLocale(request.locale)` → `confirmPageUrl({ siteUrl, locale })` → render); `addressConfirmation.ts` l.109-151 (same). Both take an injected deps object (`LinkIssueDeps`, `AddressConfirmationDeps`) wired in `index.ts` l.~270-470 with a service-role `createAdminClient()` (`secretKey()` from `_shared/apiKeys.ts`, Phase 189.1.2).
- `mailTemplates.test.ts` reads `apps/frontend/messages/` directories and `staticSettings.supportedLocales` and the catalogue label `common.account.forgotPassword`, so restated texts are held to their sources; the same technique holds restated app names to `dynamic.appName`.
- Log discipline (`linkIssue.ts` l.68, `addressConfirmation.ts` l.74): a log line never receives an address, token, link, locale or request.

### E2E pins on the mail subjects
- `tests/tests/utils/invitationConstants.ts` l.12-18: `SIGN_IN_LINK_EMAIL_SUBJECT`, `SIGN_IN_LINK_EMAIL_SUBJECT_FI`, `RECOVERY_LINK_EMAIL_SUBJECT` (deliberate literals).
- `tests/tests/fixtures/shared/identityProviderFlow.fixture.ts` l.98: `ADDRESS_CONFIRMATION_EMAIL_SUBJECT`.
- Users: `invitationFlow.fixture.ts`, `identityProviderFlow.fixture.ts`, `contestant-journey.spec.ts`, `invitation-contract.spec.ts`, `perm-localisation-positive.spec.ts` (FI subject). A subject change must update these in the same commit, or every registration/recovery project goes red.

### Writer site
- `routes/contestant/(protected)/+layout.server.ts`: `const lang = getLocale();` then stage 3 reads `user` via `dataWriter.getBasicUserData()`; a writer over `locals` exists in the load (`createDataWriter({ fetch, locals })`). The load reruns only when entity params change or on a full page load; the language selector (`LanguageSelection.svelte`) navigates with `data-sveltekit-reload`, so a language change always reruns it. Every sign-in path (password, mailed link, bank ID) lands on this load before any gate.
- `getUserRoundTrip.test.ts` (Phase 198, PERF-03) drives this load over a fake client with `user_metadata: {}` and counts `getUser`; its fake `auth` has no `updateUser`.
- `layout.server.test.ts` mocks `$lib/api/dataWriter`; a new writer method needs a mock there.

### Test infrastructure for mail
- `tests/tests/fixtures/shared/emailBucket.fixture.ts` (Mailpit REST, `expectEmail`, `getEmail`, `listSubjects`), `tests/tests/utils/accountAccessClient.ts`, `supabaseAdminClient.ts`, `authApi.ts`.
- `e2e-run.sh` l.40-41, 866: the Edge file's `PUBLIC_PROJECT_ID` is the suite's project, "the one `send-email` reads", so `send-email` is reachable in a run. The suite project's `default_locale` is `'en'` (`packages/dev-seed/src/supabaseAdminClient.ts` l.713); `supportedLocales` are en (default), fi, sv.
- `app_settings` is a per-project singleton that perm-chain projects replace; a base-phase leaf may only touch keys it owns and must restore them.

## Architecture

### Writer (FIX-04)
`DataWriter.updateUserSettings({ settings: { language } })` → `UniversalDataWriter.updateUserSettings` → `SupabaseDataWriter._updateUserSettings`, which validates `language` against `staticSettings.supportedLocales` codes and calls `this.supabase.auth.updateUser({ data: { preferred_locale: language } })`. `_getBasicUserData` reads `user_metadata.preferred_locale`, answers it only when it is a supported code, and `undefined` otherwise (no `'en'` default: the fallback to the project default belongs to the mail readers). The protected layout calls the writer after the password-fact check (so gated users are covered too) when `user.settings.language !== lang`, awaits it (cookies cannot be set after the response starts), and logs and ignores a failure. `updateUser` is a `PUT /auth/v1/user`, not a `getUser`, so PERF-03's count stays one.

### resolve_email_variables (FIX-04)
Read `projects.default_locale` once before the loop; per user `u_locale := CASE WHEN stored ~ '^[a-z]{2,3}(-[A-Z]{2})?$' THEN stored ELSE v_default_locale END`; pass `v_default_locale` as the third argument of every `get_localized`; return `default_locale` as a fifth column. A return-type change needs `DROP FUNCTION` + `CREATE FUNCTION` + the REVOKE/GRANT again (CREATE OR REPLACE cannot change `RETURNS TABLE`).

### send-email template choice (FIX-04)
Pure `pickTemplateLocale({ preferred, projectDefault, available })`: preferred if available, else project default if available, else the first available. `index.ts` uses it with `recipient.preferred_locale` and `recipient.default_locale`.

### Mail settings reader (I18N-12)
`public.account_access_mail_settings(p_project_id uuid) RETURNS jsonb`, `LANGUAGE sql STABLE SET search_path = ''`, service_role only. Answers `NULL` for an unknown project, else `{"defaultLocale": <projects.default_locale>, "overrides": {<key>: {<locale>: <text>}}}` with only the keys `dynamic.appName` and `accountAccess.*`, only object values, only string members. Filtering in SQL keeps the function from pulling the whole customisation into an anonymous request's background work.

### account-access brand (I18N-12)
`mailTemplates.ts` keeps each locale's five sentences as data (subject, intro, linkLabel, once, ignore) and assembles text and html at render time, so the text/html single-source property holds and the link never comes from a sentence. Each default subject becomes `{appName}: <short subject>` (a colon form, so no locale has to inflect a name). `parseMailSettings(raw)` validates the reader's answer (strings only; length caps; subject single-line); `resolveMailLocale(input, fallback)` resolves request → project default → `en`; `render*Mail(locale, link, settings)` takes the override of each sentence in the exact locale only (never another locale's text), replaces `{appName}` with the override of `dynamic.appName` in that locale or the restated catalogue name, and HTML-escapes every sentence in the html part. A failed or malformed settings read renders the shipped texts and logs a fixed line; it never stops a mail.

## Open Questions (RESOLVED)

1. **Which metadata key?** `preferred_locale`: the SQL reader and `send-email`'s field already use it; only the frontend reader changes. The unwritten `language` key is not migrated (nothing ever wrote it).
2. **Where is the locale written?** Server side, in the protected Contestant layout load, through a new `updateUserSettings` writer method. Not in `hooks.server.ts` (Phases 202 and 204 edit it) and not client side (an `onAuthStateChange` round on the client would follow a browser `updateUser`). Not on the Admin App: FIX-04 names candidates.
3. **GoTrue API or SQL write of `auth.users`?** The GoTrue API (`updateUser({ data })`), the supported path for a user's own metadata. A SECURITY DEFINER `UPDATE auth.users` was rejected: whether hosted Supabase keeps DML on `auth.users` open to the project owner is not verifiable locally (Phase 198 met a hosted refusal on the auth schema already).
4. **Validate the stored value where?** In the writer (supported codes only) and in each reader: the frontend reader answers only supported codes; SQL accepts only `^[a-z]{2,3}(-[A-Z]{2})?$` (a user can write any `user_metadata` through the auth API, so the reader cannot trust the writer); `send-email` uses a locale only when the caller sent a template for it.
5. **Where does `send-email` get the project default?** A fifth column of `resolve_email_variables` (one round trip, pgTAP-testable), not a second read.
6. **Account-access locale: stored preference?** No. The request names the locale of the page the reader is on, which is the language they are using now; the fallback is the project default, then `en`. Reading a stored preference for an anonymous link request would make the mail's language depend on an account lookup the function otherwise keeps out of its timing.
7. **Which name is the brand?** `dynamic.appName`, the VAA's name the frontend shows in page titles, overridable per project. Not `dynamic.contestantAppName.*` (three variants chosen by served entity types; the mails also serve the Admin App).
8. **Can the instance overlay brand the mails?** No: `instance/messages` exists only in the frontend build. A deployment that renames its app sets `translationOverrides['dynamic.appName']`, which already wins over `instance/messages` in the frontend (instance README precedence table), and the README and the email docs page say so. **Operator-visible**: the Nuorten vaalikone instance must put its name into its imported `app_settings.customization.translationOverrides` for the mails to carry it.
9. **Which keys can override mail text?** `accountAccess.<mail>.<part>` with `<mail>` in `signIn`, `recovery`, `addressConfirmation` and `<part>` in `subject`, `intro`, `linkLabel`, `once`, `ignore` (15 keys), each a LocalizedString. They are not added to the frontend catalogues (the frontend never renders them; the function's restated texts are the defaults, held to seven locales by `mailTemplates.test.ts`).
10. **Migration number.** Highest on the branch + 1 at execution time (`00008` on a tree ending at `00007`), because `assert:migrations-frozen` refuses a version gap; renumbered at merge in wave order 201, 202, 203 (this one becomes `00010`), with the manifest sha recomputed. The pgTAP file `61-` becomes `63-` at merge. (Wave rule; supersedes the earlier reservation.)

## Pitfalls

1. **Changing `RETURNS TABLE` with CREATE OR REPLACE** fails (`cannot change return type`). Drop and recreate, then re-apply REVOKE/GRANT; the types regenerate.
2. **Mail subjects are pinned by E2E constants.** Change `invitationConstants.ts` and `identityProviderFlow.fixture.ts` in the same commit as the templates.
3. **The PERF-03 count test's fake client** has no `updateUser`; with `user_metadata: {}` and request locale `en` the new write would run and throw inside the load. Give its user `preferred_locale: 'en'`, add `updateUser` to the fake and assert it is not called; add a case where the locales differ that asserts one `updateUser` and still one `getUser`.
4. **Cookies after the response.** The server `updateUser` rewrites the session cookie through `setAll`; it must be awaited inside the load.
5. **Override text in HTML.** Overrides come from a project editor's row; every sentence and the app name are escaped in the html part, and the link marker is never searched for inside a sentence.
6. **Override in the wrong locale.** A sentence override present only in `fi` must not be used for an `sv` mail; take the exact locale or the shipped sentence.
7. **`app_settings` is a shared singleton.** An E2E test that writes `translationOverrides` must read-modify-write only its own keys, restore them in `afterAll`, and assert the restore; `dynamic.appName` in the test is used only after a grep shows no other spec reads the app name text in that locale.
8. **Red-first for a fix that is a fallback.** On the suite (default `en`, templates including `en`) a recipient with NO stored locale gets `en` before and after the fix. The E2E discriminator is a recipient whose stored locale is valid but has no template (`da`) with the templates ordered `fi` first: old code picks `fi`, the fix picks the project default `en`. The no-stored-locale fallback to a non-`en` project default is proven in pgTAP (`UPDATE projects SET default_locale = 'fi'` inside the rolled-back test).
9. **Fresh worktree vitest** needs `npx svelte-kit sync` in `apps/frontend` first; `yarn lint:check` with `TURBO_ENV_MODE=loose` (STATE, Phase 198).

## Assumptions

| ID | Assumption | Check |
|----|------------|-------|
| A1 | Server-side `supabase.auth.updateUser({ data })` on the SSR client succeeds inside a `+layout.server.ts` load and its cookie rewrite reaches the response | Plan 02 unit test with a fake client; plan 04's E2E reads the stored value back through the admin API after a real sign-in |
| A2 | `getUser()` returns the auth server's current `user_metadata` (not the token's), so the next load sees the stored value and does not write again | Plan 04 E2E: a second protected load in the same locale makes no write (asserted through `updated_at` unchanged on the user, or the dev-server log) |
| A3 | `service_role` holds SELECT on `public.app_settings` and `public.projects` | Plan 01 pgTAP calls the reader as `service_role` |
| A4 | The local edge runtime the wrapper starts serves `send-email` and `account-access` with the suite's `PUBLIC_PROJECT_ID` | `e2e-run.sh` l.40, 866 say so; plan 04's first run confirms |

## Sibling phases (wave B) and shared files

| File / area | 203 does | Sibling | Handling |
|-------------|----------|---------|----------|
| `supabaseDataWriter.ts`, `dataWriter.type.ts`, `universalDataWriter.ts` | `_getBasicUserData` locale lines; new `updateUserSettings` | 201 (nomination writes, `nominationsEditable`), 202 (adapters' default locale), 205 (autosave) | Edits confined to the user-data region and one new method; merge by hand, re-run the writer's unit tests after merge |
| `routes/contestant/(protected)/+layout.server.ts` (+ `layout.server.test.ts`) | one write step after stage 3 | 201 (task state), 202 (default locale / routes) | One inserted block; merge by hand |
| `supabase-types/src/database.ts` | regenerated (fifth column, new function) | 201 (00008), 202 (00009) | Regenerate with `yarn db:types` after merge, never hand-merge |
| `migrations/`, `migrations.manifest.json` | highest + 1 on the branch (`00010` after merge) | 201, 202 likewise | Renumber at merge in wave order 201, 202, 203; recompute the sha |
| `.claude/skills/database/*` counts | +1 function, +1 pgTAP file | 201, 202 | Recompute counts with the skill's commands after merge |
| `projects.default_locale` | read only (SQL) | 202 makes it the one source of the default | No conflict; 202 may change its default or constraints, which 203's readers follow |
| `lib/i18n`, `hooks.server.ts`, translations | not touched (no catalogue strings added) | 202, 204 | None |
| `tests/playwright.config.ts` | one new project | 201, 205 may add projects | Append-only; merge both |
| `account-access` | mail texts, locale fallback, settings read | 198 (done, edits neither) | None |
| Confirm page URL `/<locale>/auth/confirm` | unchanged; fallback locale becomes the project default | 202 (fi default unprefixed, `/fi/…` redirects) | **Interaction to watch**: on a fi-default instance a mail without a request locale now links `/fi/auth/confirm?token_hash=…`; 202 must keep that working (redirect keeping the query and admitted by the auth service), or a follow-up builds the unprefixed URL for the default locale |

## Validation Architecture

| Property | Value |
|----------|-------|
| Frameworks | pgTAP (`yarn workspace @openvaa/supabase test:db`), vitest (frontend and `apps/supabase` function modules), `deno check` (`yarn workspace @openvaa/supabase typecheck`), Playwright through `tests/scripts/e2e-run.sh` |
| Quick commands | `yarn workspace @openvaa/supabase test:unit`; `yarn workspace @openvaa/frontend vitest run <files>` |
| Red-first units | pgTAP file `61-candidate-mail-locale.test.sql` red on today's schema; `templateVars.test.ts` pick cases; writer and layout cases; `mailTemplates.test.ts` brand cases; `linkIssue`/`addressConfirmation` fallback cases |
| E2E | New API+browser spec `candidate-mail.spec.ts` (project `candidate-mail`), red in one run with this phase's diffs reverse-applied (trap restore), then green; phase-close full run, which also stands for plans 01-03's deferred targeted runs |

## Sources
All primary, read in this tree: the files named above with their line numbers; `.planning/todos/pending/2026-11-28-persist-contestant-preferred-locale.md`; `.planning/todos/pending/2026-11-28-account-access-mails-use-project-customisation.md`; `instance/README.md`; `apps/frontend/messages/README.md`; `apps/docs/src/routes/(content)/developers-guide/backend/email/+page.md` l.28-49; workstream STATE.md decisions (lock form, tree-state rule, deltas).
