# Phase 202: Finnish Default Locale from One Source - Research

> **Plan numbering after the plan check (2026-11-30).** The research below names five plans. After revision there are six: the old 03 is split into **03** (the `$lib/i18n` getter/setter, adapters, name rule, `SupabaseDataProvider.getProjectDefaultLocale`) and **04** (the server memo and handle, root loads, follow test, docs, covering run); the old 04 (Finnish proof) is now **05** and the old 05 (phase close) is now **06**. The migration takes the highest number on the branch + 1 at execution (renumbered in wave order at merge) and the pgTAP file the highest prefix + 1 (62 after merge); "00009" and "61-" below are the planning-time values. The provider method lives on `SupabaseDataProvider` only, not the shared `DataProvider` interface.

**Researched:** 2026-11-30 (tree `94df882d2`, `feat/v2.18-contestant-production`, which carries the instance overlay and `1e14eefd8` "let the instance overlay choose the base locale")
**Domain:** Paraglide 2 URL routing (SvelteKit 2), runtime locale defaults in the frontend and its Supabase adapters, one new anon-callable SQL function
**Confidence:** HIGH for the Paraglide behaviour (read in the installed runtime, `@inlang/paraglide-js` 2.25.4) and for the inventory of defaults (read and grepped); MEDIUM for the server memo's cost and freshness trade-off (designed here, not measured)
**Method note:** planning ran while an E2E run held the shared stack; no build, typecheck, vitest, database or dev-server command was run. Every claim below is from reading code; the plans make each behaviour claim a red-first test.

## Summary

The phase has two halves, and the merged tree already holds most of the first.

**I18N-08 (URLs).** Since `1e14eefd8`, `paraglide.options.ts` hands `defaultLocaleOf(staticSettings.supportedLocales)` to `instanceMessagesProject`, which writes `.instance/project.inlang` with that locale as Paraglide's `baseLocale` whenever it is not `en`. Paraglide's default URL pattern serves the base locale without a prefix and every other compiled locale under `/<locale>/`, so an instance overlay (`instance/staticSettings.json`) that marks `fi` `isDefault` already gets Finnish at `/`, `/sv/…` and `/en/…`. Two things are missing: (1) **`/fi/…` does not land on the unprefixed URL**. In the installed runtime, `extractLocaleFromUrl` returns `fi` for `/fi/x`, `localizeUrl(…, { locale: 'fi' })` returns the URL unchanged when the current locale equals the target, so `shouldRedirect` answers no and `paraglideMiddleware` serves Finnish at `/fi/x` with no redirect. The same is true upstream today for `/en/x`. (2) **Nothing proves the Finnish case in a browser.** `instanceMessages.test.ts` proves the generated settings file, not what a server serves, and `instance/README.md` states that the upstream E2E suite assumes `en` at `/`.

**I18N-09 (one source).** "The default locale" has four sources today and nothing connects them:

| Source | Where | Readers |
|---|---|---|
| Paraglide `baseLocale` (compile time) | `project.inlang/settings.json` (`en`), or the overlay's default via `1e14eefd8` | the `url` strategy: which locale `/` serves |
| The i18n default | `defaultLocale`, a module `let` in `apps/frontend/src/lib/i18n/init.ts`, from `staticSettings.supportedLocales` (`isDefault`, else the first) | `translateObject`'s fallback; the name rule through `requiredNameLocale()` (`lib/contestant/utils/nameRule.ts`) |
| The adapters' fallback | `#defaultLocale = 'en'` in `supabaseAdapterMixin` (`supabaseAdapter.ts` l.69), replaced only when the config carries `defaultLocale`, which **no production caller passes** (the only `defaultLocale:` outside tests is `identity-provider/+server.ts` reading `writer.defaultLocale` back); plus `= 'en'` parameter defaults in `toDataObject` and `localizeRow` | every `getLocalized`/`toDataObject` call of the provider and the writers; `hasDefaultLocaleName(own.name, this.defaultLocale)` in the writer; the identity-provider endpoint's name check |
| `projects.default_locale` | `100-tenancy.sql` l.22, `text NOT NULL DEFAULT 'en'` | `get_localized` in SQL, used by the mail helpers alone; nothing under `apps/frontend/src` |

The maintainer's ruling of 2026-11-28 (todo `2026-10-09-175-three-unconnected-default-locales.md`) names the column the project's default locale, loaded per project, with the static-settings default "a fallback only where no project is loaded, or goes".

**The constraint that shapes the design:** Paraglide's `baseLocale` is compiled into the runtime's URL table. It cannot follow a database column at request time without replacing Paraglide's `url` strategy, `localizeHref`, `deLocalizeUrl` and the middleware's redirect logic (todo option B), which the roadmap does not ask for and which would fight Paraglide's own redirect decisions. Criterion 3 lists exactly three followers, "the i18n default, the adapters' fallback and the name rule", and not the URL base. So:

- **Runtime:** `projects.default_locale` becomes the one source of the i18n default, the adapters' fallback and the name rule. The frontend reads it through a new SECURITY DEFINER RPC (anon cannot read `public.projects`), holds it in a server memo, publishes it to the browser through the root server load, and every reader asks `$lib/i18n` for it.
- **Build time:** the URL base stays the overlay's default (`1e14eefd8`), because it must be known when the messages compile. It is checked against the column at run time: a disagreement is logged as an error naming both values and the remedy. The static `isDefault` keeps two roles only: the build's base locale, and the fallback before the column is known or when it holds a locale the deployment does not offer.

**Primary recommendation:** five plans. 01 the RPC (migration 00009) with red-first pgTAP. 02 the base-locale prefix redirect with a base-agnostic E2E project that is red first on today's tree. 03 the runtime default from the column, with a follow test that is red first. 04 the Finnish proof (the same E2E project against an `fi` overlay build, plus a recorded walk that changes the column on a live stack). 05 the phase-close full run.

## Architectural Responsibility Map

| Capability | Primary tier | Secondary tier | Rationale |
|---|---|---|---|
| Which locale `/` serves | Build (Paraglide compile via `paraglide.options.ts`) | — | compiled URL table; already from the overlay (`1e14eefd8`) |
| `/<base>/…` → `/…` | Frontend server (`hooks.server.ts` handle) | — | must run before `paraglideMiddleware`, which would serve it |
| Reading the project's default | Database (new `public.project_default_locale(uuid)`, SECURITY DEFINER) | Frontend server memo | anon has no SELECT on `public.projects` (RLS, no anon policy; 302-rls.sql l.70-80) |
| Holding the runtime default | `$lib/i18n` (`getDefaultLocale` / `setDefaultLocale`) | root `+layout.server.ts` → root `+layout.ts` (browser) | one getter every reader calls; one setter on each side |
| Adapters' fallback | `resolveAdapterConfig` (`$lib/api/dataProvider.ts`) | mixin | the single place every arm passes through |
| Name rule | `requiredNameLocale()` (`nameRule.ts`) | — | already the single seam (the todo says so) |
| Build/column agreement | Frontend server memo (log) | docs, bootstrap variable | can only be compared at run time |

## Project Constraints (from CLAUDE.md)

- E2E hard rule: a failing or did-not-run test blocks; no flaky exemption; each new test red first then green; targeted per-project runs inside the phase; one full run at the phase end judged against the last full run with summed deltas; void runs (exit 8) are re-made, not diagnosed.
- E2E preflight: the served app must be this checkout and on the suite's project; only the wrapper prepares the identity-provider environment.
- Workstream conventions (STATE.md): the E2E lock `flock -o "$HOME/.openvaa-e2e-v2.lock" bash -c '…'` around every wrapper run, `openvaa-stack-up`, `yarn db:reset` and red-step stash/run/restore; the tree-state rule; deltas include siblings' deltas already in HEAD; anchored planning-id diff grep. The closing run of a phase that adds a migration resets the database or checks `supabase_migrations.schema_migrations` first (198 lesson).
- A fresh worktree needs `npx svelte-kit sync` in `apps/frontend` before vitest; `yarn lint:check` with `TURBO_ENV_MODE=loose` (198 note). A plan that changes shared code runs the whole frontend unit suite (200 lesson).
- Schema change = schema file + appended migration + manifest line + `yarn db:types` + `yarn db:lint:sql` + pgTAP (`apps/supabase/README.md`); `yarn assert:migrations-frozen`, `yarn check:schema-equivalence`.
- Comment hygiene (no history, no planning references beyond `see phase N`, nothing addressed to the reviewer); TSDoc on exported symbols; Svelte 5 context destructuring rule; localization (no user-facing string is added by this phase); WCAG (no surface changes).

## Phase Requirements

| ID | Description | Research support |
|---|---|---|
| I18N-08 | A Finnish-default instance serves Finnish at unprefixed URLs and Swedish and English under their prefixes | URL table from the overlay already compiles (`1e14eefd8`); missing: `/<base>/…` redirect (§ Redirect) and a browser proof for both an `en` and an `fi` build (§ Proof strategy) |
| I18N-09 | The project's default locale has one source, `projects.default_locale`, read by every place that needs a default | § Runtime default: RPC → server memo → `$lib/i18n` → adapters, name rule; build/column check |

## Standard Stack

Nothing new is installed.

| Library | Version (installed) | Use here |
|---|---|---|
| `@inlang/paraglide-js` | 2.25.4 (`package.json` `^2.15.0`) | `baseLocale`, `paraglideMiddleware`, default URL pattern |
| `@sveltejs/kit` | as installed | `Handle`, `sequence`, `redirect`, `$app/paths` `base` |
| Supabase JS / PostgREST | as installed | `supabase.rpc('project_default_locale', …)` |
| pgTAP via `supabase test db` | as installed | the RPC's tests |
| vitest, Playwright | as installed | unit/integration and E2E |

## Package Legitimacy Audit

No package is added. Not applicable.

## Architecture Patterns

### Runtime default: the data flow

```
public.projects.default_locale
  └─ public.project_default_locale(p_project_id uuid) → text | NULL     (SECURITY DEFINER, STABLE, search_path '', EXECUTE anon+authenticated)
       └─ SupabaseDataProvider._getProjectDefaultLocale()                (DataProvider.getProjectDefaultLocale; anon client)
            └─ $lib/server/i18n/projectDefaultLocale.ts                  (process memo: first request awaits ≤ 2 s; refresh in background
                 │                                                         after 60 s; a failed or unusable answer keeps the last good value)
                 ├─ setDefaultLocale(code) in $lib/i18n  (server module) ── getDefaultLocale() ← translateObject, requiredNameLocale(),
                 │                                                           resolveAdapterConfig (defaultLocale ?? getDefaultLocale())
                 ├─ compares with Paraglide baseLocale → log.error once per disagreeing pair
                 └─ event.locals.defaultLocale (hooks handle) → root +layout.server.ts returns { defaultLocale }
                                                                  └─ root +layout.ts: setDefaultLocale(data.defaultLocale) (browser module)
```

Why a memo and not a per-request read: every request would otherwise add one PostgREST round trip before rendering, the cost Phase 198 removed elsewhere and Phase 207 measures. The column is written at bootstrap (`infra/scripts/bootstrap.sql`, `BOOTSTRAP_DEFAULT_LOCALE`) and rarely after, so a 60 s stale-while-revalidate window is the trade (discretionary choice D-202-03 in the plans). The memo uses the anon client because it is process-wide and must not depend on one user's session; the RPC answers anon.

Why module state is safe on the server: a deployment serves exactly one project (`PUBLIC_PROJECT_ID`, no fallback), so every request of a process shares the same default; the setter is called with the same value from the hooks handle and from the universal root load on the SSR pass. The same pattern already exists for translation overrides (`$lib/i18n/overrides.ts`, `setOverrides` from the root load).

Why a getter and not the live `let` binding: `export { defaultLocale }` of a reassigned `let` is a live ESM binding, but readers that copy it (`const d = defaultLocale` in a component) freeze it; a function makes every read current and makes the change visible in review. Importers today: `nameRule.ts`, `nameRule.test.ts`, `i18n/tests/utils.test.ts`, `getUserRoundTrip.test.ts`.

Validity: `setDefaultLocale` accepts only an offered locale (`locales` of `$lib/i18n`, built from `staticSettings.supportedLocales`); any other value (NULL, a locale the instance does not offer, a malformed string) leaves the fallback in place and the memo logs an error once. The fallback is the static default, which equals the build's base locale.

### Redirect: `/<base>` and `/<base>/…` land on the unprefixed URL

A handle placed before `paraglideHandle` in `hooks.server.ts`: for `GET`/`HEAD`, when the path (after `$app/paths` `base`, empty today) is exactly `/<baseLocale>` or starts with `/<baseLocale>/`, answer `307` to the same path with that one segment removed, search kept. The decision is a pure function `basePrefixRedirectTarget(url, method, baseLocale)` so the unit test can drive it with `fi` as well as `en`. 307, not 308: a permanent redirect cached by browsers would keep sending `/fi/x` to `/x` after an operator rebuilt with another base, where `/fi/x` must then serve Finnish under its prefix. Non-GET/HEAD requests pass (a form action posted to a prefixed URL is not redirected). The client router never produces a `/<base>/` URL (`localizeHref` omits the base prefix), so only typed URLs, bookmarks and mailed links reach it.

Consequence upstream (base `en`): `/en/…` now answers 307 to `/…`. This is criterion 2's "configuration, not a fork": the rule is the same for every base. Mailed links built by `account-access` as `/<locale>/auth/confirm?token_hash=…` keep working (307 keeps the query; the fragment is kept by the browser). Tests that assert a settled `/en/…` address change (§ Pitfalls 4).

### Proof strategy for criterion 1 without forking the suite

One new E2E project, `voter-locale-prefix`, whose spec is base-agnostic: it computes the expected base locale from the built `@openvaa/app-shared` `staticSettings.supportedLocales` (the overlay merged in; `isDefault`, else the first) — independently of Paraglide's compiled project — and asserts: the base at `/` (`html[lang]`), every other offered locale under its prefix, and `/<base>/` and `/<base>/<route>?q=1` landing unprefixed through a 307. In the normal suite (base `en`) it proves criterion 2 and the upstream redirect; run once by Plan 04 against a build with a temporary `instance/staticSettings.json` marking `fi` default (sv, en offered), it proves criterion 1 in a browser. The overlay file sits outside `apps packages tests`, so the tree-state rule's `git status` check is unaffected, and Plan 04 records its creation and removal and rebuilds `@openvaa/app-shared` before and after.

### Files per plan (for wave splitting)

| Plan | Files |
|---|---|
| 01 | `schema/301-auth-functions.sql` (beside `project_open_for_voters`), `migrations/00009_project_default_locale.sql`, `migrations.manifest.json`, `tests/database/61-project-default-locale.test.sql`, `tests/database/07-rpc-security.test.sql` (§ 8c census strings l.377, l.401), `packages/supabase-types/`, `.claude/skills/database/SKILL.md`, `schema-reference.md` |
| 02 | `src/lib/server/i18n/basePrefixRedirect.ts` (+ test), `src/hooks.server.ts`, `tests/tests/specs/voter/voter-locale-prefix.spec.ts`, `tests/playwright.config.ts`, `tests/tests/utils/entryAxeScan.ts` or its two `addressLocale: 'en'` entries, `tests/tests/specs/voter/voter-prefs-tracking.spec.ts`, docs `locale-resolution`, `locale-routes` |
| 03 | `src/lib/i18n/init.ts`, `src/lib/contestant/utils/nameRule.ts`, `src/lib/api/dataProvider.ts`, `src/lib/api/adapters/supabase/supabaseAdapter.ts`, `supabaseAdapter.type.ts`, `utils/toDataObject.ts`, `utils/localizeRow.ts`, `dataProvider/supabaseDataProvider.ts`, `src/lib/api/base/{dataProvider.type.ts,dataTypes.ts,universalDataProvider.ts}`, `src/lib/server/i18n/projectDefaultLocale.ts` (+ tests), `src/hooks.server.ts`, `src/app.d.ts`, `src/routes/+layout.server.ts`, `src/routes/+layout.ts` (+ their tests), test importers of `defaultLocale`, docs `supported-locales`, `instance/README.md`, `src/lib/i18n/README.md`, env-var docs row of `BOOTSTRAP_DEFAULT_LOCALE` |
| 04 | evidence only (temporary `instance/staticSettings.json`, created and removed) |
| 05 | evidence only |

02 and 03 both edit `hooks.server.ts`, so 03 follows 02.

### Anti-patterns to avoid

- A custom Paraglide strategy to make the URL base follow the column (todo option B): replaces `localizeHref`/`deLocalizeUrl`/the middleware's redirect; not asked for.
- Reading `projects.default_locale` per request in `hooks.server.ts` (a round trip on every request).
- Passing `defaultLocale` at each of the ~20 adapter construction sites: `resolveAdapterConfig` is the one place every arm passes through.
- Granting anon SELECT on `public.projects` instead of a narrow function (discloses `name`, `account_id`, `open_for_voters` of every project).
- Throwing at start-up on a build/column disagreement: a database the server cannot reach at boot would stop the server, and an operator changing the column at run time would take the site down.

## Don't Hand-Roll

| Problem | Don't build | Use instead |
|---|---|---|
| Locale extraction / localization of hrefs | own URL parsing | Paraglide runtime (`baseLocale`, `localizeHref`, `deLocalizeUrl`); only the `/<base>/` redirect is ours, as a pure function |
| Anon read of a project column | new RLS policy | SECURITY DEFINER function in the `project_open_for_voters` shape |
| The default-locale rule (`isDefault`, else first) at build time | a second copy | `defaultLocaleOf` (instanceMessages.ts, node-only) at build; `init.ts` keeps its own browser-safe loop (moving `defaultLocaleOf` into app-shared is out of scope) |

## Common Pitfalls

### Pitfall 1: the live ESM binding
Replacing `let defaultLocale` by a setter but keeping `export { defaultLocale }` leaves readers that copied the value stale. Remove the binding export; export `getDefaultLocale()`.

### Pitfall 2: the first request and a hung RPC
A first request that awaits the memo without a bound hangs on a stalled PostgREST call. Bound it (2 s) and continue with the fallback; the background refresh retries on the next request after a failure (one in flight at a time).

### Pitfall 3: the RPC census and siblings
`07-rpc-security.test.sql` § 8c pins the exact list of anon- and authenticated-executable definer functions (l.377, l.401). Adding `project_default_locale` changes both strings; 201/203 may add RPCs too, so the strings conflict at merge (resolve by the union, alphabetical). The skill's "six that anon can execute" becomes seven.

### Pitfall 4: E2E assertions on a settled `/en/…` address
With the redirect, `page.goto('/en/…')` still works (48 such calls in 16 files) but lands unprefixed. Assertions that pin the settled address break: `voter-prefs-tracking.spec.ts` l.403 (`toHaveURL(/\/en\/privacy/)`) and the two `addressLocale: 'en'` entries read by `entryAxeScan.ts` l.86-88 (`contestant-entry-scan.spec.ts` l.372 `auth-confirm-signed-out`, `contestant-a11y.spec.ts` l.492). `contestantLoginPage.fixture.ts` l.363 already strips `/en`. `tests/tests/utils/mailedLink.test.ts` l.359 is a recorded-page unit test, unaffected. `invitation-contract.spec.ts` l.147 checks the mailed link itself, unaffected. Plan 02 re-greps at execution.

### Pitfall 5: root load shape tests
`routes/layout.server.test.ts` l.61 asserts the whole returned object with `toEqual`; adding `defaultLocale` changes it. `routes/layout.load.test.ts` covers the universal load.

### Pitfall 6: the adapter-boundary lint rule
`hooks.server.ts` and `$lib/server/**` must not import `$lib/supabase/*` directly; `createSupabaseAnonClient` and `createDataProvider` are reached through `$lib/api/dataProvider` (its re-exports exist for this). The memo calls `createDataProvider({ fetch, client: createSupabaseAnonClient({ fetch }) }).getProjectDefaultLocale()`.

### Pitfall 7: the overlay is a build input
`@openvaa/app-shared` merges `instance/staticSettings.json` at its build (`tsup.config.ts`, turbo inputs). Plan 04 must rebuild app-shared after creating and after removing the overlay, and confirm the compiled base (`apps/frontend/.instance/project.inlang/settings.json` exists with `"baseLocale": "fi"`, then is gone) before trusting a run.

### Pitfall 8: the mismatch is visible in Plan 04's overlay run
The suite's project is seeded with `default_locale` `en` (dev-seed `supabaseAdminClient.ts` l.713), so the `fi` overlay run disagrees by construction and the server logs the error. That is expected and is recorded as the guard's positive observation; the walk then sets the column to `fi` and sees the log stay quiet.

### Pitfall 9: an open redirect through a doubled slash
`/en//evil.example/x` minus `/en` is `//evil.example/x`, which a browser reads as another host. The remainder's leading slashes must be collapsed to one; Plan 02 unit-tests it.

## Code Examples

```ts
// $lib/server/i18n/basePrefixRedirect.ts — the pure decision (Plan 02)
export function basePrefixRedirectTarget(url: URL, method: string, baseLocale: string, basePath = ''): string | undefined {
  if (method !== 'GET' && method !== 'HEAD') return undefined;
  const prefix = `${basePath}/${baseLocale}`;
  if (url.pathname !== prefix && !url.pathname.startsWith(`${prefix}/`)) return undefined;
  // A leading run of slashes is collapsed, so `/en//host/x` cannot become the protocol-relative `//host/x`.
  const rest = url.pathname.slice(prefix.length).replace(/^\/+/, '/');
  return `${basePath}${rest || '/'}${url.search}`;
}
```


```sql
-- schema/301-auth-functions.sql (Plan 01), beside project_open_for_voters
CREATE OR REPLACE FUNCTION public.project_default_locale (p_project_id uuid) RETURNS text LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = '' AS $$
  SELECT p.default_locale FROM public.projects p WHERE p.id = p_project_id;
$$;
GRANT EXECUTE ON FUNCTION public.project_default_locale (uuid) TO anon, authenticated;
```

## State of the Art

Paraglide 2's default URL pattern (no `urlPatterns` compiler option, `TREE_SHAKE_DEFAULT_URL_PATTERN_USED`) serves the base unprefixed and redirects a document request only when `localizeUrl` differs from the request; an explicit base-locale prefix is accepted and served as is. Per-tenant base locales are build-time only (todo option A), which the overlay now does.

## Assumptions Log

| # | Assumption | Status |
|---|---|---|
| A1 | The installed runtime uses the default URL pattern (no `urlPatterns` in `PARAGLIDE_OPTIONS`) | read in `paraglide.options.ts`; Plan 02's red run confirms `/en/` is served unredirected today |
| A2 | `event.url` in a handle is the original (un-rerouted) URL | SvelteKit documents it; Plan 02's unit and E2E tests exercise it |
| A3 | The base dataset's pages render at `/`, `/fi/`, `/sv/` for a visitor | upstream offers en, fi, sv; Plan 02's E2E run shows it |
| A4 | `perm-closed-project`'s dependencies are derived from every leaf, so a new leaf joins the covering run | stated in `playwright.config.ts` l.933-935; Plan 02 checks with `--list` |
| A5 | No production caller passes `defaultLocale` to an adapter | grep: only tests and `identity-provider/+server.ts` (reads it back) |

## Open Questions (RESOLVED)

1. **Can the URL base follow the column?** No, not without replacing Paraglide's routing; criterion 3 does not ask it. Resolved: build-time base from the overlay, run-time check against the column (error log).
2. **Static `isDefault`: remove or keep?** Keep, in two roles only: the build's base locale and the fallback. The ruling allows "or goes"; it cannot go while Paraglide needs a compile-time base.
3. **How fresh must the runtime default be?** Within 60 s of a column change (memo). The column is a bootstrap value.
4. **How is criterion 3's "changes the column" shown?** pgTAP changes the column and sees the RPC follow; a vitest integration test changes the RPC's answer and sees the i18n default, a provider and a writer built through `resolveAdapterConfig`, and `requiredNameLocale()` follow after the memo window; Plan 04 changes the column on a live stack and sees the served root data follow. No E2E test changes the column: the suite's project is shared by concurrent specs whose name rule reads it.
5. **Does `/en/…` redirect upstream?** Yes, the same rule for every base (criterion 2).
6. **Mail links and `send-email`'s `availableLocales[0]` default?** Phase 203's (FIX-04, I18N-12). This phase edits no Edge Function.

## Environment Availability

Not probed during planning (stack in use). Execution needs: the shared Supabase stack via `openvaa-stack-up` under the lock, Docker for `check:schema-equivalence`, Node 24, the wrapper. Plan 04 needs a moment with no other E2E run (it rebuilds app-shared with an overlay, which every dev server on the box would pick up).

## Validation Architecture

### Test framework

| Property | Value |
|---|---|
| Framework | pgTAP (`yarn workspace @openvaa/supabase test:db`), vitest (frontend), Playwright via `tests/scripts/e2e-run.sh` |
| Quick run | `yarn workspace @openvaa/frontend vitest run src/lib/server/i18n src/lib/i18n src/lib/contestant/utils/nameRule.test.ts src/lib/api/dataProvider.test.ts src/routes/layout.server.test.ts src/routes/layout.load.test.ts` |
| DB run | under the lock: `openvaa-stack-up`, `yarn db:reset`, then `yarn workspace @openvaa/supabase test:db` |
| Full | `yarn test:unit`, `yarn lint:check`, `yarn db:lint:sql`, `yarn assert:migrations-frozen`, `yarn check:schema-equivalence`, full E2E at phase end |

### Requirement → test map

| Req | Behaviour | Test | Red first on today's tree |
|---|---|---|---|
| I18N-08 / SC1 | fi build: `/` fi, `/sv/` sv, `/en/` en, `/fi/…` → unprefixed | `voter-locale-prefix` against the fi overlay (Plan 04) + `basePrefixRedirect.test.ts` with `fi` | unit: yes (module absent); E2E: the redirect test is red on today's tree in en mode (Plan 02) |
| I18N-08 / SC2 | en build: `/` en, `/fi/` fi, `/sv/` sv, `/en/…` → unprefixed | `voter-locale-prefix` in the normal suite | yes (redirect test) |
| I18N-09 / SC3 | column → RPC | `61-project-default-locale.test.sql` | yes (function absent) |
| I18N-09 / SC3 | RPC answer → i18n default, adapters' fallback, name rule | `projectDefaultLocale.follow.test.ts` | yes (`getDefaultLocale` absent) |
| I18N-09 | build/column disagreement is logged | `projectDefaultLocale.test.ts` + Plan 04 observation | yes |

### Wave 0 gaps

All test files above are new; each plan creates its own red-first file in its first task.
