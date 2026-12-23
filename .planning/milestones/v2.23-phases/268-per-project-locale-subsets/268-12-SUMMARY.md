---
phase: 268-per-project-locale-subsets
plan: 12
subsystem: docs, agent-instructions
tags: [i18n, multi-tenant, docs, skills, claude-md]
requires: [268-04, 268-05, 268-06, 268-07, 268-08, 268-09, 268-10, 268-11]
provides:
  - developer docs for the per-project locale model (locale resolution, supported locales, multi-locale data, routing, bootstrap and launch)
  - the i18n README and the instance README on the run-time default and offered locales
  - the CLAUDE.md routing bullet on the custom-project strategy and the app's localizeHref
  - the components skill note and two openvaa-review i18n lens checks
affects: [268-13]
tech-stack:
  added: []
  patterns: []
key-files:
  created:
    - .planning/workstreams/multi-tenant/phases/268-per-project-locale-subsets/deferred-items.md
  modified:
    - apps/docs/src/routes/(content)/developers-guide/localization/intro/+page.md
    - apps/docs/src/routes/(content)/developers-guide/localization/locale-resolution/+page.md
    - apps/docs/src/routes/(content)/developers-guide/localization/supported-locales/+page.md
    - apps/docs/src/routes/(content)/developers-guide/localization/storing-multi-locale-data/+page.md
    - apps/docs/src/routes/(content)/developers-guide/deployment/+page.md
    - apps/docs/src/routes/(content)/developers-guide/deployment/contestant-app-launch/+page.md
    - apps/docs/src/routes/(content)/developers-guide/configuration/environmental-variables/+page.md
    - apps/docs/src/routes/(content)/developers-guide/frontend/routing/+page.md
    - apps/docs/src/routes/(content)/developers-guide/frontend/components/generated/dynamic-components/navigation/languages/LanguageSelection/+page.md
    - apps/frontend/src/lib/i18n/README.md
    - instance/README.md
    - CLAUDE.md
    - .claude/skills/components/SKILL.md
    - .claude/skills/openvaa-review/references/lenses/i18n.md
decisions:
  - "instance/README.md describes the static default as the messages' fallback and the locale served while a project's own locales are unknown (or its stored default is outside the pool). The plan also called it 'a new project's default', but `projects.default_locale` is `NOT NULL DEFAULT 'en'` and the bootstrap writes `BOOTSTRAP_DEFAULT_LOCALE` (else `en`), so that claim is false and was left out. Pending operator review."
  - "The launch check reads the whole HTML root (`curl -sL <site>/ | grep -o '<html[^>]*>'`) rather than only `lang=\"…\"`, so it shows `lang`, `data-default-locale` and `data-locales` at once and is not fooled by a `lang` attribute elsewhere in the page; `-L` follows a gate redirect. Pending operator review."
  - "Two docs pages outside the plan's list (frontend/routing, the generated LanguageSelection page) still said hrefs are built with Paraglide's `localizeHref`; both corrected so no page contradicts the model (Rule 2). Pending operator review (an addition only)."
metrics:
  duration: ~45 min
  completed: 2026-12-17
---

# Phase 268 Plan 12: Docs, agent instructions and skills follow per-project locales Summary

The developer docs, the two READMEs, `CLAUDE.md` and two skills now describe how locales work after this phase. Each project offers a subset of `supportedLocales`, with a default inside it, and both are read at run time. The default is served without a prefix. A prefix for the project's default, or for a locale the project does not offer, answers 307 to the unprefixed URL. A withdrawn locale's translations are hidden, not deleted. Mail goes out in a locale the project offers. No document still ties a project's default to the build's base locale or says that changing it needs a rebuild.

## Operator round and standing decisions

- Every item is at ★. Q4 ★ (cookie dropped): `CLAUDE.md` and the docs name `['custom-project', 'baseLocale']`. P4 ★: the context's `locales` is fixed at init. That residue is documented in the locale-resolution page, the i18n README and the components skill.
- Standing decision (Kalle): compiled locales outside the pool (da, et, fr, lb) redirect to the unprefixed URL, which is served in the project's default. The supported-locales and locale-resolution pages state this.
- What the docs describe is what was built, including where it differs from the plans:
  - `data-locales` is published in pool order (268-11, Q7 ★).
  - The default's own prefix redirects as `/fi`. The plan's `/fi/` gets SvelteKit's trailing-slash 308 first, so the docs use `/fi/results`, `/sv/results`.
  - `toDataObject`/`getLocalized` filter only when given `locales`; packages and dev-seed are unchanged.
  - SQL `get_localized` still sees every key: the mail variables and the organization sort in `508`.
  - The wrapper's `--no-deps` flag was already documented in `tests/README.md` by 268-11. The plan names no page for it, so it is not repeated here.

## Tasks

| Task | Name | Commit | Files |
| ---- | ---- | ------ | ----- |
| 1 | The developer docs and the READMEs | `866edc1ad` | 9 docs pages, `apps/frontend/src/lib/i18n/README.md`, `instance/README.md` |
| 2 | `CLAUDE.md` and the two skills | `1875a3cc8` | `CLAUDE.md`, `.claude/skills/components/SKILL.md`, `.claude/skills/openvaa-review/references/lenses/i18n.md` |

`git diff --stat HEAD~1 -- CLAUDE.md` at `1875a3cc8`: `CLAUDE.md | 2 +-` (the routing bullet only). The bullet now reads:

> - No locale route param, so no `ROUTE` constant carries a locale segment: the locale is decided per project at run time by Paraglide's `custom-project` strategy (`strategy: ['custom-project', 'baseLocale']`, `apps/frontend/src/lib/i18n/strategy.ts`). The project's default locale is served without a prefix, every other locale the project offers under its own, and a prefix the project does not serve (its default's, or a locale it does not offer) redirects (307) to the unprefixed URL. Build same-origin hrefs with `localizeHref` from `#lib/i18n/routing.ts` (or `buildRoute`), never with Paraglide's URL functions; read the offered list with `getProjectLocales()`

## Claims checked against the code

- Strategy array: `paraglide.options.ts`. Server half: `serverStrategy.ts`, which reads the request's i18n scope and answers `undefined` outside it. Browser half: `hooks.client.ts`, `seedBrowserLocaleRouting(document.documentElement)` and then `defineCustomClientStrategy` over `window.location`.
- Handle order `projectLocalesHandle` → `localePrefixRedirectHandle` → `paraglideHandle`: `hooks.server.ts`. `app.html` carries `data-default-locale="%defaultLocale%" data-locales="%locales%"`.
- Redirect rule: `localePrefixRedirectTarget`. It handles GET/HEAD only, keeps the query, collapses leading slashes, and covers the default's prefix plus any compiled locale the project does not offer. `reroute` still uses Paraglide's `deLocalizeUrl`, which the guard in `routingImports.test.ts` allows in `hooks.ts` and `loginRedirectTarget.ts` only.
- `effectiveProjectLocales`:
  - pool order;
  - entries outside the pool dropped;
  - a list left empty gives the whole pool;
  - default: stored, else static if offered, else the first offered.
  The memo uses `maxAgeMs = 10_000` and `forget`.
- `set_project_locales`:
  - authority before existence (`project.edit_project_settings`), errors 42501 / P0002 / 22023;
  - EXECUTE granted to `authenticated` only;
  - `default_locale` also in the UPDATE column grant;
  - `projects.default_locale NOT NULL DEFAULT 'en'`.
- Neither `infra/scripts/bootstrap.sql` nor `bootstrap-project.sql` compares `BOOTSTRAP_DEFAULT_LOCALE` with the build. They only check that the list holds the default. So the plan's hand-back condition did not apply. Their header comments are stale (see Deferred).
- Every docs anchor added resolves: rehype-slug ids `changing-a-projects-locales` and `a-locale-the-project-does-not-offer` are in the built pages, and `scripts/validate-links.ts` reports 0 findings.

## Checks

| Check | Result |
| ----- | ------ |
| Stale-phrase grep of `<verify>` over `apps/docs/src`, the i18n README, `instance/README.md` | nothing found |
| `grep -c custom-project` locale-resolution page / `CLAUDE.md` | 2 / 1 |
| `grep -c "set_project_locales\|setProjectLocales"` supported-locales page | 3 |
| `grep -c "'url', 'cookie', 'baseLocale'" CLAUDE.md` | 0 |
| `grep -c getProjectLocales` components SKILL / i18n lens | 1 / 1 |
| `yarn workspace @openvaa/docs build` | exit 0 |
| `npx tsx apps/docs/scripts/validate-links.ts` | 0 findings |
| `yarn format:check` | exit 0 |
| `yarn lint:check` (comment-hygiene guard included: 0 violations) | exit 0; only warnings that were already there (dev-seed 15, frontend 1) |

**No E2E run.** This plan changes only documentation and serves nothing new, and the plan names no run. The last whole-suite run is still `tests/e2e-runs/268-11b-perm-locale-subset` (1127/1127). This plan's E2E delta is 0.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 2 - Correctness] Two stale docs pages outside the plan's list**
- **Found during:** Task 1, by the wider grep for `localizeHref`.
- **Issue:** `developers-guide/frontend/routing/+page.md` (two sentences) and the generated `LanguageSelection` page said hrefs are built with Paraglide's `localizeHref`.
- **Fix:** both now name the app's `localizeHref` in `#lib/i18n/routing.ts`. The generated page's line now matches the component's current `@component` docstring, which is what `generate:component-docs` emits for it. Only that page was touched. The generator's output differs from 52 other committed pages, mostly in formatting, and that is outside this plan.
- **Commit:** `866edc1ad`

**2. [Rule 1 - Factual] `instance/README.md`: the static default is not "a new project's default"**
- **Issue:** the plan's wording is contradicted by the schema (`DEFAULT 'en'`) and by the bootstrap.
- **Fix:** the README says the static default is the messages' fallback and the locale served while the project's locales are unknown or its stored default is outside the pool.
- **Commit:** `866edc1ad`

**3. Launch check form.** The plan's form was `curl -s <site>/ | grep -o 'lang="[^"]*"'`. The page uses `curl -sL … | grep -o '<html[^>]*>'` instead (see decisions). The old "seven checks on 2026-12-11" record now says that check 6 had an earlier form at the time.

**4. Docs supported-locales page restructured.** It now speaks of three lists (compiled, supported pool, project's offered). The project's default and the writer have their own sections, and the plan's content requirements are kept. Admin-form hide-not-delete is described for the Admin App forms only, which 268-06 and 268-07 pinned. The Contestant App's save path was not verified for hidden keys, so the docs make no claim about it.

No auth gates. No package installed.

## Deferred Issues

Logged in `deferred-items.md`. These are code comments, which this plan does not edit (its constraints: "touches no code"; `infra/scripts/*.sql` is read, not edited):
- the header comments in `infra/scripts/bootstrap.sql:37` and `bootstrap-project.sql:24`, which still say "must equal the instance's default locale … refuses to start";
- `apps/frontend/scripts/i18n/instanceMessages.ts:19,36`;
- `apps/supabase/supabase/config.toml:193`, which says the base locale is served unprefixed.

None of these scripts refuses a default other than the build's base locale. A comment-only fix fits 268-13 or a quick task.

## Pending for the operator

- The three decisions in the frontmatter: the instance README wording, the launch-check form, and the two pages edited beyond the plan's list.
- The deferred stale comments listed above.

## Known Stubs

None.

## Threat Flags

None. T-268-39 is mitigated: the launch checklist's log query for the removed refusal is replaced by a direct check of the HTML root at `/`. T-268-40 is mitigated: `CLAUDE.md`, the components skill and the review lens each forbid Paraglide's URL functions, and `routingImports.test.ts` enforces it.

## Self-Check: PASSED

- FOUND: every modified file listed above; `deferred-items.md`
- FOUND: commits `866edc1ad`, `1875a3cc8` on `feat/multi-tenant-foundations`
