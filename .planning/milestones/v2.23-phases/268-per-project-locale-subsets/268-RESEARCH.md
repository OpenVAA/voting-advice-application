# Phase 268: Per-Project Locale Subsets - Research

**Researched:** 2026-12-15
**Domain:** Paraglide JS 2 locale routing made per project at run time; locale surfaces of the Voter, Contestant and Admin Apps; zod and form validation of localized values; Edge Function mail locale; SQL readers and writer of `projects.locales`
**Confidence:** HIGH for the routing verdict (measured on this tree's compiled runtime), HIGH for the inventory (file:line reads), MEDIUM for the browser-boot half (reasoned from the runtime source, not run in a browser)

<user_constraints>
## User Constraints (from the roadmap, the requirements and the rulings; no CONTEXT.md)

There is no `268-CONTEXT.md`. The constraints below are copied from `ROADMAP.md` (Phase 268, "Parallel waves", "Research flags" 268), `REQUIREMENTS.md` (TEN-05, STATIC-06) and AUDIT §§ 4, 11, 12.

### Locked decisions
- **Goal (ROADMAP):** "A visitor, a candidate and an admin of a project meet only that project's languages, with the project's default served at the unprefixed URL."
- **Criterion 1:** "The language switcher offers exactly the project's locales, and the unprefixed URL serves the project's own default locale, not a compile-time base locale."
- **Criterion 2:** "The contestant and admin locale lists, `requiredLocale` inputs and the validation of localized values use the project's subset: a value required in a locale outside the subset is not demanded, and a value in an unknown locale is refused."
- **Criterion 3:** "Mail to a user is sent in a locale inside the project's subset; a stored preferred locale outside it falls back to the project's default."
- **Criterion 4:** "Removing a locale from a project hides its stored translations without deleting them: adding the locale back shows them again. The phase closes on a green full E2E run."
- **TEN-05:** "Each project stores its own locale subset, with a default inside it, drawn from `StaticSettings.supportedLocales`. Every locale surface honours the subset: the language switcher; the unprefixed URL locale, which is the project's default; the contestant and admin locale lists; `requiredLocale` inputs; validation of localized values; mail locale selection. Removing a locale hides its stored translations without deleting them."
- **STATIC-06 (Phase 269, not this phase):** "`supportedLocales` means 'the locales any project may use', and TEN-05's subset is drawn from it." 268 must already treat `supportedLocales` as the pool, because 269 only prunes and documents.
- **Depends on Phase 262:** `projects.locales text[]` (NULL = every supported locale) and `projects.default_locale`, CHECK `private.project_locales_valid` (shape, non-empty, unique, default ∈ list). 262's verification records "locale entries within `supportedLocales`" as deferred to 268/269 (`262-VERIFICATION.md:76`).
- **Builds on XC-56** (`bd439c851`, on the base): request-scoped i18n state (`#lib/i18n/scope.ts`, `lib/server/i18n/requestScope.ts`) and the per-project default-locale memo (`lib/server/i18n/projectDefaultLocale.ts`).
- **Wave B overlap (ROADMAP "Parallel waves"):** "265 and 268 both touch `hooks.server.ts` and the root layout's locale handling … plans name the files each owns." "270 and 268's mail locale choice meet in `_shared/`; 270 owns the origin and sender only." 266, 267 and 268 "may each append a migration; numbers are taken at merge in that order."
- **Research flag 268:** "the hardest item of the milestone (AUDIT § 4): a custom Paraglide strategy vs always-prefixed URLs with a redirect from `/`; spike before planning."
- **Rulings 2026-12-13:** one central host serves the Admin App (RES-06, Phase 265); a project-scoped read must go through one accessor 265 can reroute.
- **CLAUDE.md:** the E2E hard rule, the targeted-run policy (one-project runs inside a plan, one full run at the phase end, judged against the last full run), comment hygiene, localization of every user-facing string, the Context Destructuring Rule, the `(located)` load invariant.

### Claude's discretion
- The routing mechanism (the spike below), the shape of the per-request accessor, the SQL reader and writer, where hidden translations are filtered, the memo window, the E2E project layout. Each choice an operator should confirm is an Open Question with a ★.

### Deferred (out of scope)
- An Admin App page to edit a project's subset (the ★ of Q2 ships the RPC and the adapter method, as 266/267 did; the UI is downstream, SEAM-01).
- Refusing a stored subset entry outside `supportedLocales` in SQL (STATIC-06, Phase 269); 268 refuses it in the adapter and ignores it at read time.
- Host resolution, the central host's Admin project and `data-project-id` per request (Phase 265).
- Mail origin, sender display name and reply-to (Phase 270, EDGE-01/03).
- hreflang / sitemap: none exist in the tree (Finding 8), so nothing to make per project.
</user_constraints>

<phase_requirements>
## Phase Requirements

| ID | Description | Research Support |
|----|-------------|------------------|
| TEN-05 | Per-project subset with a default inside it, drawn from `supportedLocales`; switcher, unprefixed URL locale, contestant/admin locale lists, `requiredLocale` inputs, validation of localized values, mail locale; removal hides without deleting | Spike verdict (Approach C: a `custom-project` Paraglide strategy plus app-owned href building, measured); locale-surface inventory (Finding 3); SQL reader/writer and mail functions (Findings 5, 6); hide-not-delete audit (Finding 7); E2E placement (Validation Architecture) |
| STATIC-06 (support only; owned by 269) | `supportedLocales` is the pool | 268 resolves the effective subset as `stored ∩ pool` and refuses pool-external entries in the adapter (Pattern 2) |
</phase_requirements>

## Summary

Paraglide 2.25.4 (installed; `package.json` range `^2.15.0`, `yarn.lock:1239-1241`) compiles `baseLocale` into its runtime as an immutable `export const` (`src/lib/paraglide/runtime.js:14`) and hard-codes it into every URL function: `extractLocaleFromUrl` answers `baseLocale` for any unprefixed path, `localizeUrl` drops the prefix only for `baseLocale`, and the middleware redirects to whatever `localizeUrl` produces. There is no `overwriteBaseLocale`, `overwriteLocalizeHref` or `overwriteExtractLocaleFromUrl`; the only overwrite hooks are `overwriteGetLocale`, `overwriteSetLocale`, `overwriteGetUrlOrigin`, `overwriteServerAsyncLocalStorage`, `defineCustomServerStrategy` and `defineCustomClientStrategy` (measured: `e1-stock.mjs`). Assigning `baseLocale` throws `TypeError: Cannot assign to read only property` (measured). So the unprefixed URL cannot follow the project's default through configuration alone. XC-56 knew this: its memo refuses a `projects.default_locale` other than the build's base locale and `init` refuses to start on a mismatch (`projectDefaultLocale.ts:1-9,144-151`, `hooks.server.ts:192-204`).

The spike compiled this tree's `project.inlang` four ways and drove each runtime from Node 24 (scripts under the session scratchpad, results quoted below). **Always-prefixed URLs (B)** work with stock Paraglide but answer `/` with a 307 to `/en/` (the compile-time base, or a cookie), violate criterion 1's "serves … at the unprefixed URL", and would move every unprefixed address the suite asserts (126 `toHaveURL`, 53 `page.goto('/…')`). **A custom strategy placed before `url` (C′)** makes the middleware redirect `/` to `/fi/` (measured). **A custom strategy that replaces `url` (C)** resolves the request locale correctly per project (`/` → `fi`, `/en/about` → `en`, no redirect, measured), 2000 interleaved requests of two projects with different defaults all resolved to their own project (0 crossed, measured), and the compiled messages follow (`Valitse kieli` / `Välj språk`). What C leaves broken is href building: Paraglide's `localizeHref('/about', {locale:'en'})` still answers `/about` under a Finnish default (measured). The app has only four call sites of Paraglide's URL functions (`buildRoute.ts:3,73`, `LanguageSelection.svelte:19,39`, `hooks.ts:2,5`, `loginRedirectTarget.ts:14,23`), two of which (`deLocalizeUrl`) are project-independent and stay. A 30-line app-owned `localizeHref` equals Paraglide's on 81 of 84 href × locale cases when the project's default is the base locale; the 3 differences are canonicalisations of an already-prefixed input (measured, `e5-equivalence.mjs`).

**Primary recommendation:** Approach C. Compile Paraglide with `strategy: ['custom-project', 'baseLocale']`; register one server and one client `custom-project` strategy that answer "the path's prefix when the project offers it, else the project's default", reading the request's i18n scope (server) or the HTML root (browser); build every same-origin href through an app-owned, project-aware `localizeHref`; generalise `basePrefixRedirect` into one redirect for the default's own prefix and for a prefix outside the subset; extend XC-56's memo to answer `{ defaultLocale, locales }` per project from one anon-readable definer function; drop XC-56's "default must equal the base locale" refusal. Everything else is threading the effective subset (`stored ∩ pool`) to the surfaces in Finding 3 through one accessor, `getProjectLocales()`, that Phase 265 reroutes by changing only how the memo's reader names the project.

## Project Constraints (from CLAUDE.md)

- **E2E hard rule:** no failing, flaky or did-not-run test; a void run (exit 8) is not evidence. Inside the phase, one-project targeted runs (red first, then green) plus one targeted green run after each plan's last code commit per touched project; the final plan makes one full run judged against the last full run (`tests/e2e-runs/restack-mt-full`, 1125/1125) with the summed deltas.
- **Cloud box:** `openvaa-stack-up` before any `yarn db:*`, `yarn dev` or E2E run; full run via `tests/scripts/e2e-run.sh --run-dir tests/e2e-runs/<name> --no-db-reset --no-watch`; `E2E_SLOW_HOST=1` gives 3 workers / 180 s (only on branches carrying PR #909).
- **Comment hygiene** under `apps/`, `packages/`, `tests/`, `infra/`: no history, no `.planning` paths, plan numbers or `D-NN`; `see phase 268` is the only reference form.
- **Localization:** every user-facing string in every locale's catalogue; WCAG 2.1 AA.
- **Context Destructuring Rule:** components destructure `{ locales, t } = ctx` from the component context today (`Input.svelte:180`, `MultilingualTextPart.svelte:58`, `MultipleTextPart.svelte:69`, `LanguageSelector.svelte:26`, `LanguageSelection.svelte:27`). `locales` must stay a plain value fixed at context init; making it reactive would turn every one of those destructures into the trap.
- **`(located)` invariant:** the `(located)` load must not read the URL tracked. The client strategy must read `window.location`, never `page.url` / a load's `url`.
- **After a schema change:** `yarn db:types`, `yarn db:lint:sql`; new SQL goes into `apps/supabase/supabase/schema/` plus an appended migration.
- **Svelte warnings:** `// svelte-warning: accepted — …` only as a fallback.
- **Code review checklist** (`.agents/code-review-checklist.md`) applies.
- **Do not** commit `.env`; no `any` without the documented escape.

## Architectural Responsibility Map

| Capability | Primary Tier | Secondary Tier | Rationale |
|------------|-------------|----------------|-----------|
| Store the subset and default | Database (`projects.locales`, `default_locale`, CHECK) | — | 262 owns the columns; 268 adds the anon reader and the writer RPC |
| Read the project's `{default, locales}` per request | Frontend server (memo keyed by project, in a `handle`) | Database (definer reader) | Needed before routing decides the locale; one read per window per project |
| Decide the request locale from the URL | Frontend server (`custom-project` server strategy inside `paraglideMiddleware`) | Browser (`custom-project` client strategy) | Paraglide's `url` strategy cannot; both halves share one pure function |
| Redirect the default's prefix and a prefix outside the subset | Frontend server (`handle`, 307, GET/HEAD) | — | Generalises today's `basePrefixRedirect` |
| Build same-origin hrefs in a locale | Shared frontend module (`#lib/i18n/routing.ts`) | — | Paraglide's `localizeHref` is compile-time-base only |
| Offer locales (switcher, inputs, admin forms) | Browser components via the i18n/component context | Frontend server (form actions read the same accessor) | One accessor, `getProjectLocales()` |
| Refuse unknown-locale input | Frontend server (form actions, JSON endpoints, interchange import) | — | The DB does not know the pool, and a DB refusal would break hidden round-trips (Finding 7) |
| Pick a mail's locale | Edge Functions `_shared/mailTemplates.ts` + SQL `resolve_email_variables` | — | Both read the subset in the one settings read they already make |

## Standard Stack

### Core (already in the tree; nothing new is installed)
| Library | Version | Purpose | Why Standard |
|---------|---------|---------|--------------|
| `@inlang/paraglide-js` | 2.25.4 installed (`^2.15.0`) | Message compile, `getLocale`, ALS, middleware, custom strategies | Already the app's i18n; custom strategies are a documented runtime API in this version [VERIFIED: generated `runtime.js:2140-2186`, compiled and run in the spike] |
| Node `AsyncLocalStorage` | Node 24.21.0 | Request-scoped i18n state | XC-56 already installs it (`requestScope.ts`) [VERIFIED: tree] |
| zod | 4 (tree) | Reply and input schemas | Existing `LocalizedStringSchema` is read-side; write refusal is per surface (Finding 4) [VERIFIED: tree] |

### Alternatives Considered
| Instead of | Could Use | Tradeoff |
|------------|-----------|----------|
| C: `custom-project` strategy + app-owned `localizeHref` | B: always-prefixed `urlPatterns` + redirect from `/` | Stock Paraglide does everything, but `/` is never served (criterion 1 wording fails), every unprefixed URL in the suite gains a hop or changes, and the runtime imports `@inlang/paraglide-js/urlpattern-polyfill` (measured: `out-prefixed/runtime.js:3`) |
| C | C′: custom strategy before `url` | Measured: the middleware 307s `/` → `/fi/` and `/about` → `/fi/about`, i.e. B by accident |
| C | `overwriteGetLocale` on both sides + own ALS handle, no `paraglideMiddleware` | Works, but re-implements the middleware's ALS/origin set-up; C keeps the middleware and needs one strategy object per side |
| C | Patch the generated runtime (post-compile rewrite of `baseLocale`) | Rejected: generated output, rewritten on every build, cross-tenant by construction (one module constant) |
| C | One build per default locale | Rejected: one process serves many projects (RES-01) |

**Installation:** none.

## Package Legitimacy Audit

No package is installed or upgraded in this phase. `slopcheck` was not run (nothing to check). Paraglide stays at the locked 2.25.4; a planner who bumps it must re-run the spike's E2/E5/E6 against the new runtime (A5).

## The Spike (custom strategy vs always-prefixed)

**Method.** `compile()` from the repo's `@inlang/paraglide-js` was run on `apps/frontend/project.inlang` into four scratch outdirs; each runtime was imported by Node 24 ESM scripts. The stock variant's `runtime.js` is byte-identical to the committed `src/lib/paraglide/runtime.js` (`diff` empty), so the measurements are of this tree's runtime. Scripts: `/tmp/claude-0/s/342170612977/scratchpad/spike/compile.mjs`, `e1-stock.mjs`, `e2-custom.mjs`, `e4-prefixed.mjs`, `routing.mjs`, `e5-equivalence.mjs`, `e6-concurrency.mjs`, `e7-client.mjs` (ephemeral; the load-bearing code is reproduced in Code Examples).

| # | Variant (`strategy`) | What was measured | Result |
|---|----------------------|-------------------|--------|
| E1 | stock `['url','cookie','baseLocale']` | `extractLocaleFromUrl` of `/`, `/about`, `/xx/about` | `en` for all three (base) |
| E1 | stock | `paraglideMiddleware` documents `/`, `/en/about` | 200 `en`; `/en/about` is **not** redirected by Paraglide (the app's `basePrefixRedirect` does it) |
| E1 | stock | overwrite hooks exported | `defineCustomClientStrategy, defineCustomServerStrategy, overwriteGetLocale, overwriteGetUrlOrigin, overwriteServerAsyncLocalStorage, overwriteSetLocale` — no base-locale or URL-function overwrite |
| E2 | `['custom-project','cookie','baseLocale']`, project default `fi` | middleware `/`, `/about`, `/fi/about`, `/en/about`, `/sv/about` | 200 `fi`, `fi`, `fi`, `en`, `sv`; no redirect (no `url` in the list, so `shouldRedirect` answers false) |
| E2 | same | `getLocale()` inside the request; `localizeHref('/about',{locale:'en'})`; `localizeHref('/about',{locale:'fi'})` | `fi`; `/about` (wrong, want `/en/about`); `/fi/about` (wrong, want `/about`) |
| E2 | same | `deLocalizeUrl('/en/about')` with `url` removed | `/about` (still works: `TREE_SHAKE_DEFAULT_URL_PATTERN_USED` stays true) |
| E2 | — | `rt.baseLocale = 'fi'` | `TypeError: Cannot assign to read only property 'baseLocale'` |
| E3 | `['custom-project','url','cookie','baseLocale']` | middleware `/`, `/about` | **307 → `/fi/`, `/fi/about`** |
| E4 | `url` with every locale prefixed (`urlPatterns`) | `/`, `/about`, `/about`+cookie `sv`, `/fi/about` | 307 → `/en/`; 307 → `/en/about`; 307 → `/sv/about`; 200 `fi` (request de-localized to `/about`) |
| E5 | app-owned `localizeHref` vs Paraglide's, default = base | 12 hrefs × 7 locales | 81 equal, 3 differ: `('/fi','fi')` → `/fi/` vs `/fi`; `('/en/about?q=1','en')` → `/about?q=1` vs unchanged; `('/da','da')` → `/da/` vs `/da` |
| E5 | app-owned, default `fi`, subset `fi,sv,en` | locale and redirect of `/`, `/fi`, `/fi/about?q=1`, `/en/about`, `/da/about`, `/fr`, `/finland` | `fi`/none; `fi`→`/`; `fi`→`/about?q=1`; `en`/none; `fi`→`/about`; `fi`→`/`; `fi`/none |
| E6 | C, two projects (A: `fi`+`sv`; B: `sv`+`en`), interleaved with random delays | locale, `getLocale()`, `m['common.language.select']()` | 2000 requests, **0** served in another project's default; samples: A `/` → `fi` "Valitse kieli", B `/` → `sv` "Välj språk", B `/fi/x` → `sv` (fi outside B's subset) |
| E7 | C, browser simulated (`globalThis.window`) | client strategy, routing unknown vs known | Unknown: `getLocale()` → `en` **and** the first call writes `PARAGLIDE_LOCALE=en` (Paraglide's first-call `setLocale(…, {reload:false})`). Known (`fi`): `/` → `fi`, `/en/results` → `en`, `/results` → `fi` with matching messages |
| E7 | C, browser | stock `setLocale('en')` with no `url` strategy | `window.location.reload()` of the same URL — so `setLocale` must never be the switcher (it is not today: no call outside the test mock) |

**Verdict: C.** Measured facts behind it: only C serves the project's default at `/` with no hop (E2), isolates projects under concurrency (E6), and keeps Paraglide's middleware, ALS and messages. Its one gap, href building, is closed by an app-owned function whose behaviour equals Paraglide's when the default is the base (E5). Two browser hazards, both measured in E7, become rules: the client routing must be known before the first `getLocale()` (read it from the HTML root, not from a load), and the `cookie` strategy is dropped so no stale `PARAGLIDE_LOCALE` can answer while it is not. What was **read, not run:** SvelteKit loading `hooks.client.ts` before the first universal load (A1), and the Vite plugin honouring a `custom-*` strategy name in `PARAGLIDE_OPTIONS` (the same `compile()` call accepted it).

## Findings (what the tree holds)

### 1. XC-56 as it stands
- `I18nScope { defaultLocale?, overrides }` (`lib/i18n/scope.ts:11-16`); server storage installed by `lib/server/i18n/requestScope.ts:8-9`; browser keeps one module scope replaced by the root load (`scope.ts:6`, `routes/+layout.ts:24`).
- `getDefaultLocale()` reads the scope, else the static `isDefault` (`lib/i18n/init.ts:31,46-48`); 7 call sites, including the adapters' fallback (`supabaseAdapter.ts:79`) and the required name locale (`contestant/utils/nameRule.ts:73-78`).
- The memo: `createProjectDefaultLocaleSource` keyed by project id (`projectDefaultLocale.ts:71-101`), 60 s window, 2 s first-read bound; **refuses any default other than the compile-time `baseLocale`** (`:144-151`); `init` throws on that disagreement in production (`hooks.server.ts:192-204`).
- The handle (`projectDefaultLocale.ts:214-224`) builds the reader with `createProjectDefaultLocaleReader()` — a data provider over the anon client scoped by `PUBLIC_PROJECT_ID` (`:205-207`). **This factory is the seam Phase 265 reroutes.**
- `locals.defaultLocale` → root server load (`routes/+layout.server.ts:42`) → `setDefaultLocale` in the browser (`routes/+layout.ts:24`).
- `basePrefixRedirect.ts:16-41` already takes the base as a parameter but is called with the compile-time `baseLocale` (`:39`).
- Handle order (`hooks.server.ts:162-170`): inFlight → basePrefixRedirect → supabase → logoutDeadline → projectDefaultLocale → paraglide → appGate.

### 2. Paraglide in this tree
- Options: `paraglide.options.ts:24-31`, `strategy: ['url','cookie','baseLocale']`, base = static default (`defaultLocaleCode(staticSettings.supportedLocales)`), compiled locales `en, fi, sv, da, et, fr, lb` (`project.inlang/settings.json:3`).
- Runtime facts used above: `baseLocale` const (`runtime.js:14`), `getLocale` reads the ALS store first (`:188-213`), custom strategies (`:2140-2186`), `extractLocaleFromUrl` caches by URL string alone (`:932-972`; cross-project unsafe if ever reused with a per-project base), `localizeUrlDefaultPattern` (`:1105-1126`), middleware (`server.js`), `shouldRedirect` returns false without `url` in the strategy (`runtime.js:1800-1808`).
- Unit tests alias the runtime to `lib/testing/__mocks__/paraglide-runtime.ts` (`vitest.config.ts:19-24`), which has no `defineCustom*Strategy`: Wave 0 extends it.

### 3. Locale-surface inventory (file:line)

**Routing and the switcher**
| Surface | Where | Today | 268 change |
|---|---|---|---|
| Strategy | `apps/frontend/paraglide.options.ts:30` | `['url','cookie','baseLocale']` | `['custom-project','baseLocale']` (Q4) |
| Reroute | `src/hooks.ts:1-7` | `deLocalizeUrl` | unchanged (project-independent, E2) |
| Server locale | `src/hooks.server.ts:115-121` (`paraglideHandle`) | middleware + `url` | middleware + server `custom-project` strategy |
| Default-prefix redirect | `lib/server/i18n/basePrefixRedirect.ts:16-41`; `hooks.server.ts:164` | compile-time base | project default + prefixes outside the subset; must run **after** the project-locales handle |
| Default memo | `lib/server/i18n/projectDefaultLocale.ts` | default only, base-equality refusal | `{defaultLocale, locales}`, refusal removed, window per Q5 |
| Boot check | `hooks.server.ts:192-204` | refuses default ≠ base | remove the disagreement throw; keep the warm-up read |
| `<html lang>` and root attributes | `src/app.html:2,9`; `hooks.server.ts:119` | `%lang%`, `%projectId%` | add the routing attributes the client strategy reads (Pattern 1) |
| Switcher | `lib/dynamic-components/navigation/languages/LanguageSelection.svelte:19,27-41` | `ctx.locales` (pool) × Paraglide `localizeHref` | context subset × app `localizeHref` |
| Route builder | `lib/routes/buildRoute.ts:3,73` | Paraglide `localizeHref` | app `localizeHref` |
| Login redirect | `lib/server/auth/passwordLoginAction.ts:65` | `` `/${locale}/${redirectTo}` `` | build through the app `localizeHref` (today it relies on the 307) |
| Login target | `lib/routes/loginRedirectTarget.ts:14,23` | `deLocalizeUrl` | unchanged |
| Voter path allowlist | `lib/routes/voterAppPath.ts:1,30` | pool `locales` | unchanged (pool) |
| OIDC flow locale | `routes/api/oidc/callback/+server.ts:50,118-124` | `isLocale` (pool) | subset check (a pool locale outside the subset only costs a 307 today) |
| Mail confirm URL | `functions/_shared/signInLink.ts:59-63` | always `/${locale}/auth/confirm` | unchanged; the default's prefix 307s to unprefixed with the query kept |
| Fallback error page | `src/error.html:2` | `lang="en"` | unchanged (served only when the root itself fails); note in docs |
| hreflang / sitemap | none (`grep -ri hreflang\|sitemap` empty) | — | nothing |

**Locale lists and `requiredLocale`**
| Surface | Where | Today | 268 change |
|---|---|---|---|
| i18n context `locales` | `lib/contexts/i18n/i18nContext.ts:1,18`; init `routes/+layout.svelte:48` | `#lib/i18n` `locales` = pool (`init.ts:21-29`) | `getProjectLocales()` at init (plain value) |
| Inputs | `components/input/Input.svelte:180,196,203,208`; `parts/MultilingualTextPart.svelte:58,67`; `parts/MultipleTextPart.svelte:69,79` | context `locales` | follows the context |
| Admin LLM target language | `lib/admin/components/languageFeatures/LanguageSelector.svelte:26,39` | context | follows |
| Admin question/category locales | `lib/admin/questions/readinessMessages.ts:35-49` (`projectLocales()`, `projectLocaleNames()`), used at `QuestionForm.svelte:106-108`, `CategoryForm.svelte:69-71`, `QuestionCategorySection.svelte:67-68`, `QuestionStatus.svelte:38`, `SemanticChanges.svelte:40`, `routes/admin/(protected)/questions/+page.svelte:105-106`, `[questionId]/+page.svelte:28`, `categories/[categoryId]/+page.svelte:24` | static pool, static default first | subset, **project** default first |
| Admin question servers | **module-level** `const LOCALES = projectLocales()` in `questions/+page.server.ts:51`, `[questionId]/+page.server.ts:33`, `new/+page.server.ts:32`, `categories/new/+page.server.ts:29`, `categories/[categoryId]/+page.server.ts:33` | process-wide constant | read per request (Pitfall 3) |
| Admin entity form | `routes/admin/(protected)/contestants/[entityType]/[entityId]/+page.server.ts:57,408-448`; `lib/admin/contestants/components/EntityFieldsForm.svelte:96` | static pool | subset per request |
| Account preferred-locale name | `lib/admin/contestants/components/AccountSummary.svelte:61` | pool names | unchanged (account-wide value) |
| `requiredLocale` | `EntityProfileFields.svelte:15,51,107-108` → `nameRule.requiredNameLocale()` (`nameRule.ts:73-78`); `CreatePartyDialog.svelte:196`; `IdentityProviderGate.svelte:282` | project default | unchanged (default ∈ subset by CHECK); `Input.svelte:196` already drops a `requiredLocale` not in `locales` |
| Readiness ("demanded") | `lib/admin/questions/readiness.ts:47-94` | every pool locale demanded | subset only (criterion 2) |
| Preferred-locale store | `lib/server/auth/storePreferredLocale.ts:21`; `supabaseDataWriter.ts:271-276,399` | pool | store-side check stays pool (the value is account-wide, shared across projects); mail resolves it against the subset (Finding 6) |

**Validation of localized values**
| Surface | Where | Today | 268 change |
|---|---|---|---|
| Read-side schema | `packages/app-shared/src/data/schemas/localizedString.schema.ts:7` (`z.record(z.string(), z.string())`), used by 9 reply schemas | any key | unchanged (reply parsing must admit hidden keys) |
| Frontend JSONB parse | `apps/frontend/src/lib/api/adapters/supabase/utils/parseJsonbColumn.ts:39` | any key | unchanged |
| Stored answers | `packages/app-shared/src/data/schemas/storedAnswers.schema.ts:11,57` (`DEFAULT_LOCALE` static) | static default for a plain `info` | unchanged label; noted for 269 |
| Identity-provider registration | `lib/server/contestant/identityProviderRegistration.ts:83,136,179-214`; `routes/api/contestant/identity-provider/+server.ts:22` | refuses locales outside the static pool | subset per request (a refusal, criterion 2) |
| Question / category forms | `lib/admin/questions/questionForm.ts:114-155`, `categoryForm.ts:51-79,131-174` | reads only `options.locales`; others ignored | `options.locales` = subset |
| Admin entity names | `+page.server.ts:408-448` + `lib/admin/contestants/localizedField.ts:18-29` (`mergeLocalizedField` keeps stored keys) | pool | subset; merge already keeps hidden keys |
| Question interchange | `packages/app-shared/src/data/interchange/parseQuestionInterchange.ts:29,68`, `questionInterchangeTable.ts:112,170,235`, `fromStoredRows.ts:50` | `options.locales ?? pool`; unknown locale refused | callers pass the subset (Q6) |
| SQL | `011-validation-functions.sql:20-60` (`is_localized_string`: any non-empty string-valued object) | any key | unchanged (Finding 7) |

**Mail locale** — see Finding 6 for the call sites.

### 4. "Demanded" and "refused" today
Nothing in SQL demands a locale other than the default (the only per-locale construction is `509-admin-nomination-review-rpcs.sql:980`, which writes a requested name under `project_default_locale`). Demands are in the frontend: readiness (every pool locale), the contestant name rule (default), `Input` required-locale (default when in `locales`). Refusals of unknown locales exist only in the identity-provider endpoint and the interchange parser; forms ignore unknown inputs.

### 5. SQL: what exists and what is missing
- `projects.locales text[]` with CHECK (`100-tenancy.sql:17-50,100-106`); **outside the UPDATE grant** and inside the INSERT grant (`303-column-grants.sql:236-261`); `default_locale` is in the UPDATE grant behind `project.edit_project_settings` (`302-rls.sql:96-111`).
- Writers today: `private.project_create` / `create_project` (`510-tenancy-rpcs.sql:69-172`) only. **No writer changes a project's subset after creation**, so criterion 4 needs one (Q2).
- Readers today: none for anon. `project_default_locale(uuid)` is the anon definer reader of the default only (`301-auth-functions.sql:381-397`, pgTAP 62).
- Audit: `record_project_audit` records `status` and `features` changes (`511-access-rpcs.sql:63-110`); a subset change records nothing today.
- Mail readers: `account_access_mail_settings` answers `defaultLocale` (`502-email-helpers.sql:205-260`, re-issued by `00041`, must stay PL/pgSQL per 267-04); `resolve_email_variables` resolves `preferred_locale` by shape only (`502:20-90`: regex, else default).
- Migrations end at `00041_per_project_settings.sql`; pgTAP ends at `94-per-project-settings.test.sql` (102 files). 266/267 already took their numbers; 268's migration is the next free number at merge.

### 6. Mail locale call sites
| Site | Where | Input | Resolution today |
|---|---|---|---|
| Link mails (sign-in, recovery) | `functions/account-access/linkIssue.ts:140` | request `locale` (the page's) | `resolveMailLocale(request.locale, settings.defaultLocale)` |
| Address confirmation | `account-access/addressConfirmation.ts:117` | request `locale` | same |
| Address-change notice | `contestant-admin/operations.ts:199-201` | stored preferred | same |
| Account notice | `contestant-admin/operations.ts:224-227` | stored preferred (`deps.ts:58-63`) | same |
| Request-outcome notices | `contestant-admin/operations.ts:305-315,355` | stored preferred | same |
| Template rendering | `_shared/mailTemplates.ts:282,318,410` | resolved locale | `resolveMailLocale(locale)` (pool) |
| Bulk mail (send-email) | `send-email/index.ts:148-166` + `templateVars.ts:62-74` | `resolve_email_variables.preferred_locale` | preferred if a template exists, else project default, else first template |
| `resolveMailLocale` | `_shared/mailTemplates.ts:148-152` | — | input ∈ `MAIL_LOCALES` → input; else default; else `en` |
| `MailSettings` | `_shared/mailTemplates.ts:87-101`; parse `:162-...`; fetch `_shared/mailSettings.ts:19` | — | no subset field |

One change covers every Edge site: `account_access_mail_settings` answers `locales`, `MailSettings` carries it, `resolveMailLocale(input, settings)` admits `input` only when it is in `MAIL_LOCALES` and in `settings.locales` (NULL = every). `resolve_email_variables` admits the stored preferred locale only when `locales IS NULL OR stored = ANY(locales)`. Phase 270 also edits `parseMailSettings` (to keep `senderName` and `adminContact`, per the 267-09 hand-over): the two edits are to different members of the same function; whichever lands second merges.

### 7. Hide, never delete (criterion 4)
- **No SQL strips locale keys.** `grep` of `schema/*.sql` for `jsonb - <locale>`, `#-`, `jsonb_strip_nulls` finds only `506:1517` (identity metadata) and `507:359,421` (nulls in admin items); no trigger or RPC rewrites a localized object by locale [VERIFIED: grep].
- **Frontend writers keep hidden keys.** `mergeLocalizedField` spreads the stored object and overwrites only submitted locales (`localizedField.ts:18-29`); `MultilingualTextPart` writes `{...pending, [locale]: text}` (`Input.svelte:496`); `MultipleTextPart` seeds rows from the stored object (`:105`) and emits every non-empty key (`:123-136`). A removed row removes all its locales, which is the user's act.
- **Reads can still show a hidden locale** through the last fallback tier "first remaining key" in `pickLocalized` (`packages/core/src/i18n/pickLocalized.ts:34-38`), used by `translateObject` (`init.ts:83-91`) and the adapter's `getLocalized` (`localizeRow.ts`), and by SQL `get_localized` (`010-utility-functions.sql:20-50`). Q3 decides whether to filter.
- **Consequence for "refused":** contestant answers and some entity edits go straight to PostgREST and carry hidden keys back on every save. A DB-level refusal of keys outside the subset would therefore refuse those saves after a locale is removed. "Refused" belongs on server-validated input surfaces (Q6).

### 8. What is not there
No hreflang, no `rel="alternate"`, no sitemap, no `Accept-Language` negotiation (`preferredLanguage` strategy unused), no `setLocale` caller outside the test mock, no `PARAGLIDE_LOCALE` reader outside the generated runtime [VERIFIED: grep].

## Architecture Patterns

### System Architecture Diagram

```
request ──► reroute (hooks.ts: deLocalizeUrl, project-independent) ──► route id
   │
   ▼ hooks.server.ts sequence
inFlight ─► supabase ─► logoutDeadline ─► [265: resolve project → locals.projectId]
   ─► projectLocalesHandle: memo.resolve(reader(event))  ──(miss/stale)──► RPC project_locale_settings(p) ─► projects row
        │  effective = { defaultLocale, locales = stored ∩ pool }
        │  locals.defaultLocale/locales; runInI18nScope({defaultLocale, locales, overrides})
        ▼
   localePrefixRedirect: GET/HEAD /<default>/… or /<not-in-subset>/… ──► 307 unprefixed
        ▼
   paraglideHandle: paraglideMiddleware ─► custom-project server strategy
        │      (prefix ∈ subset ? prefix : scope.defaultLocale) ─► Paraglide ALS {locale}
        │  transformPageChunk: %lang%, %projectId%, routing attributes on <html>
        ▼
   appGate ─► loads/actions ─► getProjectLocales() / getDefaultLocale() / localizeHref()
        ▼
HTML ──► browser: hooks.client.ts registers custom-project client strategy
            reading <html data-*> + window.location ─► getLocale() ─► messages
         root +layout.ts: setDefaultLocale/locales into the tab scope; i18nContext.locales = subset
mail ──► Edge Functions: account_access_mail_settings {defaultLocale, locales,…}
            ─► resolveMailLocale(input, settings) ∈ MAIL_LOCALES ∩ subset, else default
         send-email: resolve_email_variables(preferred ∈ subset ? preferred : default)
```

### File ownership in wave B (268 vs 265)
| File | 268 owns | 265 owns |
|---|---|---|
| `lib/server/i18n/*` (`projectDefaultLocale.ts` → project locales memo and handle, `basePrefixRedirect.ts` → locale prefix redirect, `requestScope.ts`) | all of it, including the reader **factory signature** `createReader(event)` | only the body of the default reader factory: where the project id comes from (`event.locals.projectId` in `host` mode) |
| `lib/i18n/*` (`init.ts`, `scope.ts`, new `routing.ts`, new strategy module) | all | — |
| `paraglide.options.ts`, `src/hooks.ts`, `src/hooks.client.ts` (strategy registration only) | yes | — |
| `src/hooks.server.ts` | `paraglideHandle`, the two locale handles and their place in `sequence`, the `init` disagreement removal, the routing replacements in `transformPageChunk` | `SERVED_PROJECT_ID`, the project-resolution handle (placed **before** 268's locale handle), `%projectId%`'s source, `requiredEnv` |
| `src/app.html` | the routing attributes on `<html>` | `data-project-id` on `<body>` |
| `routes/+layout.server.ts` / `+layout.ts` | `locales` beside `defaultLocale` in the returned object | the project id they return |
| `app.d.ts` | `Locals.locales`, `PageData.locales` | `Locals.projectId` |
| `supabaseDataProvider.ts` | `getProjectLocales()` | the adapter's project source |
| `functions/_shared/mailTemplates.ts`, `mailSettings.ts` | `MailSettings.locales`, `resolveMailLocale`, the `locales` member of `parseMailSettings` | (270) origin, sender, `senderName`/`adminContact` members |

The one line both phases edit is `hooks.server.ts:119` (`transformPageChunk`). Recommend 268 turns it into a small named function of the locals, so 265 changes one argument.

### Recommended file layout (new files)
```
apps/frontend/src/lib/i18n/routing.ts            # pure: prefixOf, localeOfPath, localePrefixRedirectTarget, localizeHref(href, locale, routing)
apps/frontend/src/lib/i18n/projectLocales.ts     # effectiveProjectLocales(stored, pool, fallback) + getProjectLocales()/isProjectLocale() over the scope
apps/frontend/src/lib/i18n/strategy.ts           # PROJECT_STRATEGY = 'custom-project'; client strategy factory reading <html> data
apps/frontend/src/lib/server/i18n/projectLocales.ts   # memo + handle (successor of projectDefaultLocale.ts)
apps/frontend/src/lib/server/i18n/localePrefixRedirect.ts  # successor of basePrefixRedirect.ts
apps/supabase/supabase/schema/513-project-locales-rpcs.sql (or appended to 512) # project_locale_settings, set_project_locales
apps/supabase/supabase/tests/database/95-project-locales.test.sql
tests/tests/specs/perm/perm-locale-subset.spec.ts (+ template or fixture)
```

### Pattern 1: one routing function, two strategies
**What:** a pure `localeOfPath(pathname, { defaultLocale, locales })` used by the server strategy (routing from the request's i18n scope) and the client strategy (routing from `<html data-default-locale data-locales>` written by the handle). **When:** every locale decision from a URL. **Why the HTML root and not the root load:** E7 measured that Paraglide's first `getLocale()` caches and writes a cookie with whatever it resolves; the HTML attributes exist before any script runs, so there is no window in which routing is unknown.

### Pattern 2: effective subset = stored ∩ pool, default inside it
`locales = stored === null ? pool : stored.filter(inPool)` (each dropped entry logged once per project); empty → pool (logged as error); `defaultLocale = stored default ∈ locales ? it : (static default ∈ locales ? static default : locales[0])`; order = pool order (Q7). Pool = the `#lib/i18n` `locales` (static `supportedLocales`, already asserted compiled at build, `paraglide.options.ts:15`).

### Pattern 3: one accessor, project-keyed memo, rerouted by 265
`getProjectLocales()` and `getDefaultLocale()` read the i18n scope; the memo is `Map<projectId, entry>` (as today); the handle takes `createReader(event)`. 265's interleave test (RES-04) then covers the locale memo by construction.

### Pattern 4: a writer RPC like `set_project_features`
`set_project_locales(p_project_id uuid, p_locales text[], p_default_locale text)`, SECURITY DEFINER, authority per Q2, 22023 for a NULL project, P0002/42501 ordering as `set_project_features` (`512-project-settings-rpcs.sql:24-72`), CHECK refusal 23514 (already mapped to `invalid-locales` by 266-05), `record_project_audit` extended to a `project.locales` row on a change of `locales` or `default_locale`.

### Anti-Patterns to Avoid
- **Keeping `url` in the strategy beside the custom one** (E3: it redirects `/` to `/<default>/`).
- **Calling Paraglide's `localizeHref`/`localizeUrl`/`extractLocaleFromUrl` anywhere after this phase** — each answers against the compile-time base; add a lint or unit guard that only `#lib/i18n/routing.ts` may import them.
- **Reading `page.url` or a load's `url` in the client strategy** (breaks the `(located)` invariant).
- **Making context `locales` reactive** (Context Destructuring Rule; five destructuring sites).
- **A DB trigger refusing keys outside the subset** (breaks the hidden round-trip, Finding 7).
- **Module-level `const LOCALES = …` in a `+page.server.ts`** (one value for every project of the process).

## Don't Hand-Roll

| Problem | Don't Build | Use Instead | Why |
|---------|-------------|-------------|-----|
| Request-scoped locale + messages | an own ALS + message dispatch | `paraglideMiddleware` + `defineCustomServerStrategy` | measured to isolate projects (E6) |
| Stripping a locale prefix | regex on paths | Paraglide `deLocalizeUrl` (project-independent) | already the reroute's function |
| Request-scoped i18n state | new storage | XC-56 `runInI18nScope` / `currentI18nScope` | already installed |
| Per-project memo | new cache | extend `createProjectDefaultLocaleSource` | keyed, bounded, tested |
| Authority/refusal shape of the writer | new pattern | `set_project_features` template | pgTAP and adapter mapping exist |

## Common Pitfalls

### Pitfall 1: the client resolves before it knows the project
**What goes wrong:** first `getLocale()` in the browser answers the compile-time base and writes `PARAGLIDE_LOCALE` (E7). **Avoid:** register the client strategy in `hooks.client.ts` reading `<html>` attributes at registration; drop `cookie` from the strategy. **Warning sign:** an unprefixed page under a Finnish default hydrates in English.

### Pitfall 2: a client strategy registered on the server
`hooks.ts` is universal; a client strategy defined there is also consulted by the server's `getLocale()` outside a request and reads `document`. Register it only in `hooks.client.ts`.

### Pitfall 3: module-level locale constants on the server
Five admin `+page.server.ts` files compute `LOCALES` at import. Read per request.

### Pitfall 4: the redirect runs before the project is known
Today `basePrefixRedirectHandle` runs second (`hooks.server.ts:164`), before the default memo. The generalised redirect must run after the project-locales handle (and after 265's resolution).

### Pitfall 5: the memo window hides the change from the E2E spec
A 60 s window with background refresh means a spec that changes the subset sees it up to ~60 s + one request later; the default per-test timeout is 90 s. See Q5.

### Pitfall 6: mutating the one served project while other specs run
Changing the E2E project's default switches every concurrent spec's unprefixed pages to another language. The spec must run where `perm-closed-project` runs: after every leaf (`playwright.config.ts:1059-1064`).

### Pitfall 7: hidden keys refused on save
See Finding 7; refuse only on server-validated input.

### Pitfall 8: mail functions and the frontend disagree on the subset
Both must read the same columns; the Edge side reads them inside `account_access_mail_settings`, the SQL side inside `resolve_email_variables`, the frontend through the memo. pgTAP pins the two SQL readers on a two-project fixture.

### Pitfall 9: XC-56's tests assert the refusal being removed
`projectDefaultLocale.test.ts`, `projectDefaultLocale.follow.test.ts`, `basePrefixRedirect.test.ts`, `layout.server.test.ts`, `lib/i18n/tests/defaultLocale.test.ts` pin "default ≠ base is refused". They change with the behaviour (new red-first cases for default ≠ base served at `/`).

### Pitfall 10: the test mock of the runtime
`lib/testing/__mocks__/paraglide-runtime.ts` lacks `defineCustomServerStrategy`, `defineCustomClientStrategy` and `deLocalizeHref`; its `localizeHref` is the identity, so `buildRoute` unit tests silently pass whatever the routing does. Test `routing.ts` as a pure module, and add the strategy functions to the mock.

### Pitfall 11: three canonicalisation differences
The app `localizeHref` normalises `/en/x` → `/x` under an English default and `/fi` → `/fi/` (E5). Any unit test that pinned Paraglide's exact output for an already-prefixed input changes; no E2E asserts those shapes [ASSUMED: from the grep of `toHaveURL`, not each one read].

### Pitfall 12: the scoped-query guard and generated types
New RPCs need dispositions in `scripts/assert-project-scoped-queries.mjs` (`project_locale_settings`: requires `p_project_id`; `set_project_locales`: scoped-by-identity) and `yarn db:types`.

## Code Examples

### Routing (prototype measured in the spike, E5/E6)
```js
// Source: spike routing.mjs; `pool` = compiled `locales`, `deLocalizeUrl` = Paraglide's.
function prefixOf(pathname) {
  const first = pathname.replace(/^\/+/, '').split('/')[0];
  return pool.includes(first) ? first : undefined;
}
function localeOfPath(pathname, { defaultLocale, locales }) {
  const prefix = prefixOf(pathname);
  return prefix && locales.includes(prefix) ? prefix : defaultLocale;
}
function prefixRedirectTarget(url, method, { defaultLocale, locales }) {
  if (method !== 'GET' && method !== 'HEAD') return undefined;
  const prefix = prefixOf(url.pathname);
  if (!prefix || (prefix !== defaultLocale && locales.includes(prefix))) return undefined;
  const rest = url.pathname.replace(/^\/+/, '/').slice(prefix.length + 1).replace(/^\/+/, '/');
  return `${rest || '/'}${url.search}`;
}
function localizeHref(href, locale, { defaultLocale }) {
  const bare = deLocalizeUrl(new URL(href, 'http://origin.invalid'));
  if (locale !== defaultLocale) bare.pathname = `/${locale}${bare.pathname === '/' ? '/' : bare.pathname}`;
  return href.startsWith('/') ? bare.pathname + bare.search + bare.hash : bare.href;
}
```

### Strategy registration (shape)
```ts
// paraglide.options.ts
strategy: ['custom-project', 'baseLocale']
// hooks.server.ts (module scope)
defineCustomServerStrategy('custom-project', {
  getLocale: (request) => {
    const scope = currentI18nScope();
    return scope?.locales ? localeOfPath(new URL(request.url).pathname, scope) : undefined;
  }
});
// hooks.client.ts (module scope)
const routing = readRoutingFromHtml(document.documentElement); // data-default-locale, data-locales
defineCustomClientStrategy('custom-project', {
  getLocale: () => localeOfPath(new URL(window.location.href).pathname, routing),
  setLocale: () => {}
});
```

### SQL reader (shape)
```sql
CREATE OR REPLACE FUNCTION public.project_locale_settings (p_project_id uuid) RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT jsonb_build_object('defaultLocale', p.default_locale, 'locales', to_jsonb(p.locales))
  FROM public.projects p WHERE p.id = p_project_id;
$$;
GRANT EXECUTE ON FUNCTION public.project_locale_settings (uuid) TO anon, authenticated;
```

### Mail locale (shape)
```ts
export function resolveMailLocale(input: unknown, settings: Pick<MailSettings, 'defaultLocale' | 'locales'>): MailLocale {
  const offered = (l: unknown): l is MailLocale => isMailLocale(l) && (settings.locales === null || settings.locales.includes(l));
  if (offered(input)) return input;
  if (isMailLocale(settings.defaultLocale)) return settings.defaultLocale;
  return DEFAULT_MAIL_LOCALE;
}
```

## Recommended plan split

| Plan | Scope | Gates / targeted runs |
|---|---|---|
| 01 | Pure i18n core: `routing.ts`, `projectLocales.ts` (effective subset), `I18nScope.locales`, `getProjectLocales()`, mock extension; unit tests incl. the E5 equivalence table | `yarn workspace @openvaa/frontend test:unit`; no E2E (no served behaviour changes) |
| 02 | SQL: `project_locale_settings`, `set_project_locales`, audit `project.locales`, re-issue `account_access_mail_settings` (+`locales`, PL/pgSQL) and `resolve_email_variables` (subset); migration; pgTAP 95 + 62/63/94 updates; types; guard | `yarn workspace @openvaa/supabase test:db`; `candidate-mail`, `invitation-contract` |
| 03 | Server and browser routing: memo/handle successor, redirect successor, strategy swap, HTML attributes, root data, `buildRoute`/`LanguageSelection`/`passwordLoginAction` on the app `localizeHref`, `init` check removal | `voter-locale-prefix`, `voter-journey`, `contestant-email-registration`, `contestant-password-recovery`, `admin-account-flows`, `auth-service-contract` |
| 04 | Surfaces: context `locales`, admin `projectLocales()` per request, entity form, readiness, identity-provider endpoint, interchange callers, OIDC flow locale, hidden-translation filter (Q3) | `admin-questions`, `admin-contestants`, `contestant-identity-provider`, `perm-contestant-nominations`, `a11y-smoke`, `contestant-a11y-scan`, `admin-a11y-scan` |
| 05 | Edge `_shared`: `MailSettings.locales`, `parseMailSettings`, `resolveMailLocale(input, settings)` at the 5 sites; vitest | `candidate-mail`, `invitation-contract`, `contestant-password-recovery` |
| 06 | Adapter: `SupabaseDataProvider.getProjectLocales`, `SupabaseAdminWriter.setProjectLocales` (pool refusal, typed outcomes), integration case | unit + `dev-seed-integration` style live case |
| 07 | E2E `perm-locale-subset` on the terminal node + docs/skills + the full run | red-first `--no-deps`; full run vs `restack-mt-full` |

## State of the Art

| Old Approach | Current Approach | When Changed | Impact |
|--------------|------------------|--------------|--------|
| One build per instance default (`instanceInlangProject` regenerates the project when the static default ≠ `en`) | Build base = static default only for message fallback; per-project default at run time | this phase | `paraglide.options.ts` doc comment and the deployment guide change; rebuild no longer needed to change a default |
| XC-56: default must equal base, boot refuses otherwise | default free within the subset | this phase | removes `disagreementMessage` and the `init` throw |

**Deprecated/outdated:** `basePrefixRedirect` (generalised); the CLAUDE.md sentence "locale is resolved by Paraglide's `url` strategy (`strategy: ['url', 'cookie', 'baseLocale']`)" must be rewritten in the same phase.

## Assumptions Log

| # | Claim | Section | Risk if Wrong |
|---|-------|---------|---------------|
| A1 | SvelteKit imports `hooks.client.ts` before running the first universal load and rendering, so a strategy registered at its module scope precedes the first `getLocale()` | Pattern 1, Pitfall 1 | First paint in the wrong locale; mitigated by reading `<html>` in the strategy lazily on each call |
| A2 | No E2E asserts Paraglide's exact output for an already-prefixed href (`/fi` vs `/fi/`) | Pitfall 11 | A few targeted reds in plan 03, fixed by the canonical form |
| A3 | A 10 s memo window is acceptable (one tiny RPC per 10 s per project per process) | Q5 | Slower propagation if raised; spec waits scale with it |
| A4 | The Vite plugin passes `strategy: ['custom-project','baseLocale']` through to the same `compile()` the spike ran | Spike | Build error at plan 03, visible immediately |
| A5 | Paraglide stays at 2.25.4 for the phase (lockfile) | Spike | A bump re-runs E2/E5/E6 |
| A6 | Locale switching never needs Paraglide's `setLocale` (it reloads the same URL without `url`) | E7 | A future caller would need an app `switchLocale` |
| A7 | The central host's Admin App (265, RES-06) takes its locale subset from the project the request names, through the same `createReader(event)` | File ownership | 265 must place its admin-project resolution before the locale handle |

## Open Questions (RESOLVED)

1. **Approach (the spike).**
   - What we know: measured table above.
   - ★ **C:** `strategy: ['custom-project', 'baseLocale']`, server and client `custom-project` strategies over one pure `localeOfPath`, app-owned `localizeHref`, generalised 307 redirect, the default served at `/`.
   - Alternative: **B** (always-prefixed, `/` → 307 `/<project default>/`). Change: criterion 1's wording narrowed by the operator; every unprefixed URL in specs and mails changes; `urlpattern-polyfill` enters the client bundle. **stop** (re-plan of 03 and 07).
   - RESOLVED: ★ C per 268-OPERATOR-ROUND.md Q1 (plans 268-01, 268-04, 268-05).
2. **Who may change a project's subset, and through what?**
   - What we know: no writer exists after creation (Finding 5); `default_locale` is already a project admin's column; `features` and `status` are account-admin columns.
   - ★ `set_project_locales(project, locales, default)` gated on `project.edit_project_settings` (the project admin, like `default_locale`), one `project.locales` audit row per change, adapter method `setProjectLocales` refusing entries outside the pool; no Admin App page (downstream).
   - Alternative: `account.manage_projects` (account/global admin only, like `features`). Change: one literal in the RPC and its pgTAP; the adapter doc.
   - RESOLVED: ★ `project.edit_project_settings` per 268-OPERATOR-ROUND.md Q2 (plans 268-02, 268-10).
3. **Does "hides" filter the last fallback tier?**
   - What we know: `pickLocalized`'s "first remaining key" can show a removed locale's text when neither the current nor the default locale has one (Finding 7).
   - ★ **Yes:** `translateObject` and the adapter's localization consider only the project's locales (a field written only in a removed locale renders empty); SQL `get_localized` (admin sort keys and mail variables) is left as is.
   - Alternative: hide only from the switcher, the inputs and readiness, keep the fallback. Change: drop the filter tasks in plan 04 and soften criterion 4's E2E assertion to the admin/contestant forms.
   - RESOLVED: ★ Yes per 268-OPERATOR-ROUND.md Q3 (plan 268-08).
4. **Keep the `cookie` strategy?**
   - What we know: with `url` in the list the cookie never decided a locale; with C it would answer only while routing is unknown, i.e. wrongly (E7). Nothing else reads `PARAGLIDE_LOCALE`.
   - ★ **Drop it** (`['custom-project', 'baseLocale']`); CLAUDE.md's routing sentence is rewritten.
   - Alternative: keep `['custom-project','cookie','baseLocale']`. Change: one array entry; Pitfall 1 then needs the HTML read to be guaranteed first.
   - RESOLVED: ★ Drop it per 268-OPERATOR-ROUND.md Q4 (plans 268-04, 268-12).
5. **Memo window for the subset and default.**
   - What we know: XC-56 uses 60 s with background refresh; the E2E spec must observe two changes (remove, add back).
   - ★ **10 s** window, same first-read bound (2 s), and the frontend writer drops its own process's entry after a successful `setProjectLocales`; the spec polls `html[lang]` up to 30 s.
   - Alternative: keep 60 s. Change: the spec's polls grow to ~75 s each and the test needs `test.setTimeout(180_000)`.
   - RESOLVED: ★ 10 s with `forget` per 268-OPERATOR-ROUND.md Q5 (plans 268-03, 268-10, 268-11).
6. **What counts as "a value in an unknown locale is refused"?**
   - What we know: forms render only offered locales and ignore other inputs; contestant answers go to PostgREST carrying hidden keys (Finding 7).
   - ★ A locale outside the **project's subset** in a server-validated JSON input (identity-provider registration body, question interchange import) is refused with a message naming it; form posts read only the subset's fields (other fields ignored, as every unknown field is); stored hidden keys are kept by merge; no DB-level refusal.
   - Alternative: "unknown" = outside the pool only (a pool locale outside the subset is accepted and stored hidden). Change: the two parsers keep the pool; one unit case each.
   - RESOLVED: ★ outside the project's subset per 268-OPERATOR-ROUND.md Q6, with one change from the line above: the question interchange is not touched, because `parseQuestionInterchange` has no caller in the application (only dev-seed's CLI); the refusal lands in the identity-provider registration body alone (plan 268-07).
7. **Order of the offered locales.**
   - ★ Pool order (`supportedLocales` order) for the switcher and inputs, the project default first in admin forms (today's convention, now the project's default).
   - Alternative: the stored order of `projects.locales`. Change: `effectiveProjectLocales` keeps stored order; one unit case.
   - RESOLVED: ★ pool order, the default first in admin question forms and readiness, per 268-OPERATOR-ROUND.md Q7 (plans 268-01, 268-06).
8. **E2E placement of the subset spec.**
   - What we know: changing the served project's default breaks every concurrent spec (Pitfall 6); `perm-closed-project` is the terminal node and a `--project` run of it is the whole suite (~60 min here).
   - ★ A new `perm-locale-subset` triad chained **after** `perm-closed-project` on the terminal node, restoring `locales = NULL, default_locale = 'en'` in `afterAll` and in its teardown (and the next run's global setup, as the closed project does); red-first iterations with `--no-deps` after `data-setup-base`, the green proof is the phase's full run.
   - Alternative: a second seeded project and a second dev server for the spec. Change: harness work that belongs to 273's `host` mode; **stop**.
   - RESOLVED: ★ per 268-OPERATOR-ROUND.md Q8, with two changes from the line above: `perm-locale-subset` is a single self-seeding project after `perm-closed-project`, not a triad, so a `--no-deps` run needs no `data-setup-base`; the restore has two layers (the spec's `afterAll` and the next run's global setup, no teardown project), and the green proof is plan 268-11's targeted whole-suite run before the phase's full run (plans 268-11, 268-13).

## Environment Availability

| Dependency | Required By | Available | Version | Fallback |
|------------|------------|-----------|---------|----------|
| Node | frontend, spike | ✓ | 24.21.0 | — |
| `@inlang/paraglide-js` | compile | ✓ | 2.25.4 | — |
| Docker daemon + Supabase CLI | pgTAP, E2E | client ✓, daemon not started; `/usr/local/bin/supabase` ✓ | Docker 29.9.3 | `openvaa-stack-up` |
| psql | pgTAP debugging | ✓ | — | — |
| Deno | Edge typecheck | ✓ (`node_modules/.bin/deno`, 2.9.6) | 2.9.6 | — |
| Mailpit | `candidate-mail` / mail-locale E2E | via Supabase stack | — | — |

**Missing with no fallback:** none. **Note:** `inlang.com` is not reachable from this session (docs fetch failed); the runtime source and the spike stand in for the docs.

## Validation Architecture

### Test Framework
| Property | Value |
|----------|-------|
| Framework | vitest (frontend, app-shared, Edge Functions under `apps/supabase`), pgTAP (`supabase test db`), Playwright |
| Config file | `apps/frontend/vitest.config.ts`, `apps/supabase/vitest.config.*`, `tests/playwright.config.ts` |
| Quick run command | `yarn workspace @openvaa/frontend test:unit src/lib/i18n src/lib/server/i18n src/lib/routes` |
| Full suite command | `yarn test:unit`; `yarn workspace @openvaa/supabase test:db`; `tests/scripts/e2e-run.sh --run-dir tests/e2e-runs/268-full --no-db-reset --no-watch` |

### Phase Requirements → Test Map
| Req / criterion | Behavior | Test Type | Automated Command | File Exists? |
|--------|----------|-----------|-------------------|-------------|
| TEN-05 c1 | `localeOfPath`, redirect target, `localizeHref` (E5 table, default ≠ base) | unit | `yarn workspace @openvaa/frontend test:unit src/lib/i18n/routing.test.ts` | ❌ Wave 0 |
| TEN-05 c1 | memo answers `{default, locales}` per project; two projects interleaved (seen failing unkeyed) | unit | `… test:unit src/lib/server/i18n/projectLocales.test.ts` | ❌ (successor of `projectDefaultLocale*.test.ts`) |
| TEN-05 c1 | `/` served in project default `fi`; switcher shows exactly the subset; `/da/…` outside subset → 307 unprefixed; `/fi/…` → 307 | E2E | `tests/scripts/e2e-run.sh … --project perm-locale-subset` (with `--no-deps` iterations) | ❌ |
| TEN-05 c1 regression | default = base unchanged | E2E | `--project voter-locale-prefix` (3) | ✅ |
| TEN-05 c2 | readiness demands subset only; identity-provider and interchange refuse outside subset; entity form reads subset | unit | `… test:unit src/lib/admin src/lib/server/contestant`; `yarn workspace @openvaa/app-shared test:unit` | partial ✅ |
| TEN-05 c2 | contestant/admin forms show subset fields only, required locale = default | E2E | `perm-locale-subset`; `admin-questions` (66), `admin-contestants` (47), `perm-contestant-nominations` (164) | partial |
| TEN-05 c3 | `resolveMailLocale(input, settings)` with subset | unit | `yarn workspace @openvaa/supabase test:unit supabase/functions/_shared/mailTemplates.test.ts` | ✅ (extend) |
| TEN-05 c3 | `resolve_email_variables` / `account_access_mail_settings` on two projects | pgTAP | `yarn workspace @openvaa/supabase test:db` (63, 94, new 95) | partial |
| TEN-05 c3 | mail arrives in default when preferred ∉ subset | E2E | `candidate-mail` (3) extended or `perm-locale-subset` + Mailpit | partial |
| TEN-05 c4 | `set_project_locales` authority, CHECK, audit; stored JSON untouched | pgTAP | `test:db` (new 95) | ❌ |
| TEN-05 c4 | remove `sv` → `sv` text hidden in voter and admin; add back → shown | E2E | `perm-locale-subset` | ❌ |
| close | full suite green | E2E | full run vs `restack-mt-full` 1125/1125 + delta | — |

### Targeted E2E projects that touch locales (from `tests/playwright.config.ts`, counts from `restack/E2E-EXPECTED.json`)
`voter-locale-prefix` 3, `voter-journey` 3, `perm-localisation-positive` 2 (perm chain: pulls the chain), `perm-contestant-nominations` 164 (perm chain), `candidate-mail` 3, `invitation-contract` 16, `contestant-email-registration` 17, `contestant-password-recovery` 6, `contestant-identity-provider` 48, `admin-questions` 66, `admin-contestants` 47, `admin-account-flows` 25, `auth-service-contract` 8, `a11y-smoke` 26, `contestant-a11y-scan` 46, `admin-a11y-scan` 18, `perm-closed-project` 22 (whole suite, ~60 min). Expected delta: `+N` in the new `perm-locale-subset` project and any new cases in `voter-locale-prefix`; every other project 0.

### Sampling Rate
- **Per task commit:** the quick unit command; `test:db` for SQL tasks.
- **Per plan:** its targeted projects above, red first for new or rewritten tests.
- **Phase gate:** one full run (`268-full`, plus `-consent-free`) judged against `restack-mt-full` with the summed deltas.

### Wave 0 Gaps
- [ ] `apps/frontend/src/lib/i18n/routing.test.ts` (E5 cases, both defaults)
- [ ] `apps/frontend/src/lib/i18n/projectLocales.test.ts` (stored ∩ pool, empty, default outside)
- [ ] successor tests of `projectDefaultLocale.test.ts`, `.follow.test.ts`, `basePrefixRedirect.test.ts`
- [ ] mock: `defineCustomServerStrategy`, `defineCustomClientStrategy`, `deLocalizeHref` in `lib/testing/__mocks__/paraglide-runtime.ts`
- [ ] `apps/supabase/supabase/tests/database/95-project-locales.test.sql`
- [ ] `tests/tests/specs/perm/perm-locale-subset.spec.ts` + its triad in `playwright.config.ts`

## Security Domain

### Applicable ASVS Categories
| ASVS Category | Applies | Standard Control |
|---------------|---------|-----------------|
| V2 Authentication | no | — |
| V3 Session Management | no | — |
| V4 Access Control | yes | `set_project_locales` authority (Q2) asked before existence, as `set_project_features`; reader anon but answers only locale codes |
| V5 Input Validation | yes | shape CHECK in SQL; pool check in the adapter; subset check on JSON inputs (Q6); redirect targets built from the path only, leading slashes collapsed (as `basePrefixRedirect.ts:29`) |
| V6 Cryptography | no | — |

### Known Threat Patterns
| Pattern | STRIDE | Standard Mitigation |
|---------|--------|---------------------|
| Open redirect via `//host` after stripping a prefix | Spoofing | collapse leading slashes; relative target only (existing rule, kept) |
| Cross-tenant locale or overrides through module state | Information disclosure | project-keyed memo, request-scoped scope, no URL-keyed cache (E6) |
| Header injection through a locale in `Content-Language` | Tampering | only `MAIL_LOCALES` members reach the header (`mailer.ts:60`) |
| Preferred-locale metadata written by any user | Tampering | resolved against the subset at send time (SQL and Edge) |

## Sources

### Primary (HIGH)
- Generated runtime `apps/frontend/src/lib/paraglide/runtime.js` and `server.js` (Paraglide 2.25.4), read and recompiled; spike measurements E1–E7.
- Tree reads at the file:line references above (frontend, Edge Functions, schema, pgTAP, Playwright config, `restack/E2E-EXPECTED.json`).
- `.planning/workstreams/multi-tenant/{ROADMAP,REQUIREMENTS,STATE}.md`, `AUDIT.md` §§ 2.3, 4, 11, 12, 13, `262-VERIFICATION.md`, `267-RESEARCH.md` (format).

### Secondary (MEDIUM)
- None used.

### Tertiary (LOW)
- Paraglide's online strategy docs could not be fetched (`inlang.com` unresolvable from this session); no claim rests on them.

## Metadata

**Confidence breakdown:**
- Routing verdict: HIGH — measured on this tree's compiled runtime, four variants, with concurrency.
- Browser boot: MEDIUM — simulated `window` in Node; SvelteKit hook ordering assumed (A1).
- Inventory: HIGH — file:line reads and greps.
- SQL and mail: HIGH — read; the shapes are new code.

**Research date:** 2026-12-15
**Valid until:** 2027-01-15, or until Paraglide is upgraded past 2.25.4
