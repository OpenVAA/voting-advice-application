---
phase: 268-per-project-locale-subsets
reviewed: 2026-12-17T08:49:27Z
depth: standard
files_reviewed: 52
files_reviewed_list:
  - apps/supabase/supabase/migrations/00042_per_project_locales.sql
  - apps/supabase/supabase/schema/110-admin-audit-log.sql
  - apps/supabase/supabase/schema/502-email-helpers.sql
  - apps/supabase/supabase/schema/511-access-rpcs.sql
  - apps/supabase/supabase/schema/512-project-settings-rpcs.sql
  - apps/supabase/supabase/functions/_shared/mailTemplates.ts
  - apps/supabase/supabase/functions/account-access/addressConfirmation.ts
  - apps/supabase/supabase/functions/account-access/linkIssue.ts
  - apps/supabase/supabase/functions/contestant-admin/operations.ts
  - packages/core/src/i18n/pickLocalized.ts
  - packages/app-shared/src/data/getLocalized.ts
  - packages/dev-seed/src/templates/e2e/perm/perm-locale-subset.ts
  - packages/dev-seed/src/templates/index.ts
  - apps/frontend/paraglide.options.ts
  - apps/frontend/scripts/i18n/instanceMessages.ts
  - apps/frontend/src/app.html
  - apps/frontend/src/app.d.ts
  - apps/frontend/src/hooks.client.ts
  - apps/frontend/src/hooks.server.ts
  - apps/frontend/src/lib/i18n/init.ts
  - apps/frontend/src/lib/i18n/scope.ts
  - apps/frontend/src/lib/i18n/projectLocales.ts
  - apps/frontend/src/lib/i18n/routing.ts
  - apps/frontend/src/lib/i18n/strategy.ts
  - apps/frontend/src/lib/server/i18n/projectLocales.ts
  - apps/frontend/src/lib/server/i18n/localePrefixRedirect.ts
  - apps/frontend/src/lib/server/i18n/basePrefixRedirect.ts
  - apps/frontend/src/lib/server/i18n/serverStrategy.ts
  - apps/frontend/src/lib/server/i18n/setProjectLocales.ts
  - apps/frontend/src/lib/server/auth/passwordLoginAction.ts
  - apps/frontend/src/lib/server/contestant/identityProviderRegistration.ts
  - apps/frontend/src/lib/routes/buildRoute.ts
  - apps/frontend/src/lib/contexts/i18n/i18nContext.ts
  - apps/frontend/src/lib/contexts/i18n/i18nContext.type.ts
  - apps/frontend/src/lib/dynamic-components/navigation/languages/LanguageSelection.svelte
  - apps/frontend/src/lib/admin/contestants/components/EntityFieldsForm.svelte
  - apps/frontend/src/lib/admin/questions/readinessMessages.ts
  - apps/frontend/src/lib/api/adminWriter.ts
  - apps/frontend/src/lib/api/adapters/supabase/supabaseAdapter.ts
  - apps/frontend/src/lib/api/adapters/supabase/adminWriter/supabaseAdminWriter.ts
  - apps/frontend/src/lib/api/adapters/supabase/dataProvider/supabaseDataProvider.ts
  - apps/frontend/src/lib/api/adapters/supabase/dataWriter/supabaseDataWriter.ts
  - apps/frontend/src/lib/api/adapters/supabase/utils/localizeRow.ts
  - apps/frontend/src/lib/api/adapters/supabase/utils/localizeCustomDataLists.ts
  - apps/frontend/src/lib/api/adapters/supabase/utils/toDataObject.ts
  - apps/frontend/src/routes/+layout.server.ts
  - apps/frontend/src/routes/+layout.ts
  - apps/frontend/src/routes/admin/[[project=uuid]]/(protected)/contestants/[entityType=servedEntityType]/[entityId=uuid]/+page.server.ts
  - apps/frontend/src/routes/admin/[[project=uuid]]/(protected)/questions/[questionId=uuid]/+page.server.ts
  - apps/frontend/src/routes/api/contestant/identity-provider/+server.ts
  - apps/frontend/src/routes/api/oidc/callback/+server.ts
  - tests/global-setup.ts
findings:
  critical: 0
  warning: 5
  info: 5
  total: 10
status: issues_found
---

# Phase 268: Code Review Report

**Reviewed:** 2026-12-17T08:49:27Z
**Depth:** standard
**Files Reviewed:** 52 source files. The phase also touched tests, docs and skills; those were read only where they affect test reliability or document behaviour.
**Status:** issues_found

## Narrative Findings (AI reviewer)

## Summary

Scope: the source files changed by the commits whose subject contains `(268-`, excluding `.planning/`, `packages/supabase-types` and lockfiles. The SUMMARYs of plans 268-01 to 268-13 were used for intent.

**Areas that held up under adversarial reading:**

- **`set_project_locales`.** It is `SECURITY DEFINER` with `search_path = ''`. It checks authority (`user_can(project, …, 'project.edit_project_settings')`, 42501) before existence (P0002 after the UPDATE), so a non-holder cannot probe whether a project id exists. EXECUTE is revoked from PUBLIC, anon and service_role. The default-in-list invariant is enforced by `projects_locales_check` (`private.project_locales_valid`), which also covers a direct UPDATE of `default_locale` through the column grant. The audit trigger now fires on `locales` and `default_locale`.
- **The locale-prefix 307 handler (`localePrefixRedirectTarget`).** It is not an open redirect. It builds a path-only `Location` from `url.pathname` plus `url.search`, and `stripPrefix` collapses any leading run of slashes. So `/fi//evil.com`, `//fi//evil.com` and `/fi/\evil.com` (normalised by the URL parser to `//`) all land on `/evil.com`, a same-origin path. It redirects only GET and HEAD. When SvelteKit receives a 3xx returned from `handle` on a `__data.json` request, it converts it to a data redirect (`respond.js`), so client navigations are fine too. The CloudFront default behaviour uses CachingDisabled, so the 307 is not cached at the edge.
- **Locale fallback.** `effectiveProjectLocales` always yields a non-empty list with the default inside it. The browser's routing seed (`readHtmlLocaleRouting`) refuses a default that is not in the list. Mail locale resolution (`resolveMailLocale`, `resolve_email_variables`) is consistent between SQL and TS.
- **Context Destructuring Rule.** The `locales` member of the i18n context is a plain array fixed at init, so destructuring it in `EntityFieldsForm` complies with the rule. Its staleness is noted as IN-04.
- **Comment hygiene.** No historical narrative and no planning references beyond the bare `see phase N` form were found in added comments.

**Defects found:**

- `pickLocalized`'s new `locales` filter uses an exact match and silently disables the soft-match tier (WR-01).
- A case-insensitive Paraglide `reroute` sits beside the case-sensitive project routing. This produces duplicate addresses and broken language-switch links (WR-02).
- The post-login redirect lost its defence-in-depth, and the security comment in `loginRedirectTarget.ts` is now false (WR-03).
- SQL mail variables still surface text stored in hidden locales (WR-04).
- The global-setup restore does not beat the locale memo on a reused dev server (WR-05).

## Warnings

### WR-01: The `locales` filter in `pickLocalized` uses an exact match, which disables the soft-match tier and blanks region-keyed values

**File:** `packages/core/src/i18n/pickLocalized.ts:34`
**Issue:** Keys are now filtered with `locales.includes(key)` *before* the tiers run, so `matchLocale` (tier 2) only ever sees keys that are exact members of the offered list. The documented purpose of tier 2 is that "`fi` finds `fi-FI` and `es-CO` finds `es`". With the filter active, a key that differs from an offered code only by region is dropped in every tier. Every voter-facing read now passes `locales` through `getLocalized`, `localizeRow`, `toDataObject`, `translateObject` and `localizeCustomDataLists`.
**Failure scenario:**
- A deployment whose pool is `['es-CO', 'en']` stores data keyed `es` (or a pool `['fi', …]` with data keyed `fi-FI`, as imported data commonly is). Before this phase the voter saw the Spanish text through the soft match.
- Now `pickLocalized({ es: 'Hola', en: '' }, { locale: 'es-CO', defaultLocale: 'es-CO', locales: ['es-CO', 'en'] })` returns `undefined`.
- Question texts, entity names and choice labels then render empty. The behaviour flips the moment the adapter gets a non-absent `locales`, which is now always the case.
**Fix:** Filter by locale family (the same matching `matchLocale` uses) rather than by exact membership. For example, keep a key when `matchLocale(key, [...locales]) !== undefined`:
```ts
const offered = locales ? [...locales] : undefined;
const keys = Object.keys(record).filter(
  (key) => hasValue(record[key]) && (!offered || matchLocale(key, offered) !== undefined)
);
```
Then add a unit test pinning `{ 'fi-FI': 'x' }` with `locales: ['fi']`.

### WR-02: Locale-prefix detection is case-sensitive but Paraglide's `reroute` is not, so `/SV/…` bypasses the 307 and the language switcher builds broken links

**File:** `apps/frontend/src/lib/i18n/routing.ts:24-27` (`localePrefixOf`), interacting with `apps/frontend/src/hooks.ts` (`deLocalizeUrl`, which uses the case-insensitive `toLocale`)
**Issue:** The two layers disagree about what counts as a locale prefix:
- `localePrefixOf` recognises a prefix only when it exactly matches a compiled code.
- The `reroute` hook strips the first segment whenever `toLocale(segment)` matches case-insensitively.

So for `/SV/results` (or `/FI/…`):
- `localePrefixRedirectTarget` sees no prefix and does not redirect, even when `sv` is not offered.
- `reroute` routes the request to `/results`.
- `localeOfPath` answers the project default.

The page is served at a second, unprefixed-equivalent address. `localizeHref` then fails to strip the unrecognised prefix, so every language-switch href on that page is wrong.
**Failure scenario:**
1. A shared link or a user types `https://host/SV/results` for a project offering `fi, en`.
2. The server answers 200 in Finnish instead of 307 to `/results`.
3. The language switcher renders `href="/en/SV/results"`. That path reroutes to `/SV/results`, which matches no route, so it is a 404.
4. A `/FI/results` link in a project whose default is `en` and that offers `fi` similarly renders English under a URL that looks Finnish.
**Fix:** Make `localePrefixOf` case-insensitive and canonicalise it, mirroring Paraglide (`toLocale`), so redirect, routing and href building agree with `reroute`:
```ts
import { toLocale } from '#lib/paraglide/runtime.js';
export function localePrefixOf(pathname: string): string | undefined {
  return toLocale(pathname.replace(/^\/+/, '').split('/')[0]);
}
```
`stripPrefix` slices by length, so it keeps working. Optionally, also 307 a non-canonical-case prefix to its canonical form.

### WR-03: The post-login redirect lost its defence-in-depth, and the security rationale in `loginRedirectTarget.ts` is now false

**File:** `apps/frontend/src/lib/server/auth/passwordLoginAction.ts:69`; stale documentation at `apps/frontend/src/lib/routes/loginRedirectTarget.ts:9,27`
**Issue:** The target changed from `/${locale}/${redirectTo}` to `localizeHref(`/${redirectTo}`, …)`:
- **The old form:** the leading `/<locale>/` made a `//host` result impossible, whatever the validator admitted.
- **The new form:** a `redirectTo` that begins with `/` produces `//host…`. `localizeHref` treats an href starting with `//` as non-path and non-scheme, and returns it **unchanged** (`routing.ts:107`).
- **The only remaining guard is `RELATIVE_APP_PATH`.** The header of `loginRedirectTarget.ts` still asserts that "the interpolation `/${locale}/${redirectTo}` … keeps the result same-origin". The regex doc still says "the caller supplies `/{locale}/`".

A future relaxation of the regex, made on the strength of those comments, becomes an open redirect on both login actions.
**Failure scenario:** `RELATIVE_APP_PATH` is loosened to admit a leading slash, or a second caller passes an unvalidated value. Posting `redirectTo=/evil.example/x` then makes the action answer `303 Location: //evil.example/x`, which sends a just-authenticated user off-origin.
**Fix:**
- Re-establish containment at the sink. Refuse anything `localizeHref` would not treat as a path, for example:
```ts
const target = localizeHref(`/${redirectTo}`, { locale: locals.currentLocale });
if (!target.startsWith('/') || target.startsWith('//')) return redirect(303, buildRoute({ route: home, locale: locals.currentLocale }));
return redirect(303, target);
```
  Better still, make `localizeHref` collapse a leading `//` in path mode, as `stripPrefix` already does.
- Rewrite the `loginRedirectTarget.ts` header and the `RELATIVE_APP_PATH` doc to describe the new composition.

### WR-04: Mail variables still show text stored in a hidden locale

**File:** `apps/supabase/supabase/migrations/00042_per_project_locales.sql` (`resolve_email_variables`, the `get_localized` calls for constituency, election and organization names); `apps/supabase/supabase/schema/502-email-helpers.sql`
**Issue:** The phase's contract (plan 268-08) is that a translation stored in a locale the project does not offer is never shown. The frontend now enforces it in every tier. `resolve_email_variables` narrows only the *recipient's locale* to the subset. It still resolves names with `public.get_localized`, whose tier 3 returns "the first available key", which can be a hidden locale.
**Failure scenario:**
1. A project offers `fi, en` (default `fi`), and an organization's name is stored only as `{"sv": "Partiet"}`, for example after `sv` was removed.
2. The voter and contestant apps show no name.
3. The `send-email` mail to that organization's candidate interpolates `organization.name = 'Partiet'` into a Finnish mail.
**Fix:** Pass the subset into the SQL resolution. Either add a subset-aware variant, or filter the JSONB to `v_locales` before calling `get_localized`:
```sql
public.get_localized(
  CASE WHEN v_locales IS NULL THEN parent_org.name
       ELSE (SELECT jsonb_object_agg(k, v) FROM jsonb_each(parent_org.name) e(k, v) WHERE k = ANY (v_locales)) END,
  u_locale, v_default_locale)
```
Then pin it in pgTAP 95.

### WR-05: The global-setup locale restore does not reach a reused dev server's memo, so a run after a crashed locale-subset run can start in Finnish

**File:** `tests/global-setup.ts:93-94`; memo in `apps/frontend/src/lib/server/i18n/projectLocales.ts:79-86`
**Issue:** The comment says the restore means "a run that crashed inside the locale-subset spec cannot leave the next run in another language". That holds only when the dev server is fresh, as with `e2e-run.sh`. With the documented `yarn test:e2e` path against a server the user started, the server's memo still holds `{ default: 'fi', locales: ['fi', 'en'] }`:
- For up to `maxAgeMs` (10 s) it is served as is.
- After that, one more request is served stale, because refresh is stale-while-revalidate.

Global setup writes the row and specs start immediately, so the first specs render Finnish.
**Failure scenario:**
1. `perm-locale-subset` crashes, or is interrupted, after setting `fi`.
2. The developer reruns `yarn test:e2e` against the same `yarn dev`.
3. The first voter specs assert English strings and fail within the first 10 s, which reads as a flaky red.
**Fix:** In global setup, after `setProjectLocales(null, 'en')`, poll a fresh load of `/` until `<html data-default-locale="en">`, which is the same wait the spec itself uses. Alternatively, give the dev server an E2E-only endpoint or header that calls `projectLocales.forget(projectId)`.

## Info

### IN-01: Comments claim Paraglide's first `getLocale()` caches its answer

**File:** `apps/frontend/src/hooks.client.ts:28`, `apps/frontend/src/lib/i18n/strategy.ts:6`
**Issue:** The compiled runtime re-resolves the strategies on every `getLocale()` call (`runtime.js` `getLocale`). Only the first call's `setLocale(resolved, { reload: false })` side effect is one-shot. The real reason the seed must precede the first call is that side effect, plus rendering before the root load runs.
**Fix:** Reword both comments to the actual mechanism.

### IN-02: `project_locale_settings` answers any project id to `anon`

**File:** `apps/supabase/supabase/migrations/00042_per_project_locales.sql` (`project_locale_settings`, GRANT to anon)
**Issue:** It is `SECURITY DEFINER` and returns the locale columns, and their existence (NULL versus object), for any project, including unpublished or closed ones. This matches the existing `project_default_locale`, and the values are public on every page of an open project. It is still a small existence oracle for a known UUID.
**Fix:** Accept and document, or answer NULL for projects not open for voters when the caller holds no grant.

### IN-03: `set_project_locales` stores codes outside the deployment pool when called directly

**File:** `apps/supabase/supabase/migrations/00042_per_project_locales.sql` (`set_project_locales`)
**Issue:** The pool check lives only in `SupabaseAdminWriter.isValidLocaleSubset`. A project admin calling the RPC through PostgREST can store `['xx']` with default `xx`. The frontend then treats the list as emptied, offers the whole pool and logs `log.error` once per value; mail falls back to every locale. The result is benign but noisy, and phase 269 is referenced for a fix.
**Fix:** Track it under phase 269 as already noted, or keep a deployment-level pool in the database that the writer checks.

### IN-04: The i18n context's `locales` is frozen at root-layout init

**File:** `apps/frontend/src/lib/contexts/i18n/i18nContext.ts:19`
**Issue:** `[...getProjectLocales()]` is captured once per tab. A client-side navigation that changes the named project in the Admin App re-runs `+layout.ts`, which calls `setProjectLocales`, but the context keeps the old list. The language switcher and the `EntityFieldsForm` hidden inputs then use the previous project's locales until a document reload. No UI link currently crosses projects client-side, so this is latent.
**Fix:** Expose `locales` as a getter that reads `getProjectLocales()`, and list it with the reactive accessors, or force `data-sveltekit-reload` on any cross-project link.

### IN-05: The adapter's `locales` and its `defaultLocale` can come from different sources

**File:** `apps/frontend/src/lib/api/adapters/supabase/supabaseAdapter.ts:70-71`
**Issue:** `#defaultLocale` honours `config.defaultLocale`, but `#locales` always reads the current i18n scope. A caller that passes an explicit `defaultLocale` for a project other than the request's gets a default that may sit outside its `locales`. Tiers 3 and 4 of `pickLocalized` then never pick the default.
**Fix:** Accept `locales` in `SupabaseAdapterConfig` alongside `defaultLocale`, or drop the `defaultLocale` override.

---

_Reviewed: 2026-12-17T08:49:27Z_
_Reviewer: Claude (gsd-code-reviewer)_
_Depth: standard_
