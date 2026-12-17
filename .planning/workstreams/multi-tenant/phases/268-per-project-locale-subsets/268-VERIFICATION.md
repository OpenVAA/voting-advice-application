---
phase: 268-per-project-locale-subsets
verified: 2026-12-17T08:55:00Z
status: passed
score: 4/4 must-haves verified
overrides_applied: 0
---

# Phase 268: Per-Project Locale Subsets Verification Report

**Phase Goal:** A visitor, a candidate and an admin of a project meet only that project's languages, with the project's default served at the unprefixed URL.
**Requirement:** TEN-05
**Verified:** 2026-12-17 on tip `56e2da8d1` (branch `feat/multi-tenant-foundations`)
**Status:** passed
**Re-verification:** No, initial verification

The tip differs from the full run's head `059a87b35` only by `.planning/` files (`git diff --stat 059a87b35 HEAD`: STATE.md and 268-13-SUMMARY.md), so `tests/e2e-runs/268-full` is evidence for this tree. E2E was not rerun, as instructed.

## Goal Achievement

### Observable Truths (ROADMAP success criteria)

| # | Truth | Status | Evidence |
|---|-------|--------|----------|
| 1 | The language switcher offers exactly the project's locales, and the unprefixed URL serves the project's own default locale, not a compile-time base locale. | VERIFIED | Paraglide compiled with `strategy: ["custom-project", "baseLocale"]` (`src/lib/paraglide/runtime.js:35`); server half registered in `hooks.server.ts` via `registerServerProjectStrategy()` (`lib/server/i18n/serverStrategy.ts`, answers `localeOfPath` under the request scope's routing), client half in `hooks.client.ts:30` reading `<html data-default-locale data-locales>` written by `renderHtmlRoot`. `localePrefixRedirectHandle` answers 307 for the default's own prefix and for unoffered prefixes. Handle order: `projectLocalesHandle` → `localePrefixRedirectHandle` → `paraglideHandle`. `LanguageSelection.svelte` lists the i18n context's `locales`, which is `[...getProjectLocales()]` (`i18nContext.ts:19`), with hrefs from the app's `localizeHref`. Compiled `baseLocale` is `en`; the E2E spec sets default `fi`, subset `fi,en`, and asserts `/` served in Finnish with no redirect, switcher items exactly Suomi/English, `/fi` and `/sv/...` 307 to unprefixed (`perm-locale-subset` tests 1–2, both `expected` in `268-full/results.json`). |
| 2 | Contestant and admin locale lists, `requiredLocale` inputs and validation of localized values use the project's subset: a value required outside the subset is not demanded, an unknown-locale value is refused. | VERIFIED | `Input.svelte` reads `locales` from the app context (project list) and honours `requiredLocale` only when in it (line 196). Admin question/category forms, readiness and publish checks call `projectLocales()` per request (default first, `readinessMessages.ts:38`), in the five admin question servers. `mergeLocalizedField` reads only the subset's submitted keys and keeps hidden stored keys. Identity-provider registration passes `[...getProjectLocales()]` (`routes/api/contestant/identity-provider/+server.ts:23`) and `isBoundedName` refuses text in any locale outside it (400, nothing written). "Refused" scoped per operator round Q6 ★: server-validated JSON input refuses; form posts ignore unknown fields as every unknown field is; no DB refusal (would break the hidden round-trip). E2E: "a question named in the subset's locales only is ready to publish"; "a signed-in candidate meets only the subset on the profile page" (fi/en fields only). |
| 3 | Mail is sent in a locale inside the project's subset; a stored preferred locale outside it falls back to the project's default. | VERIFIED | Migration `00042_per_project_locales.sql`: `resolve_email_variables` answers stored `preferred_locale` only when `v_locales IS NULL OR u_stored_locale = ANY(v_locales)`, else `default_locale` (line 88); `account_access_mail_settings` returns `locales`. Edge `_shared/mailTemplates.ts` `resolveMailLocale(input, settings)` returns input only if the subset contains it, else project default; called in `account-access/linkIssue.ts:140` and `addressConfirmation.ts:117` (plus the other sites per 268-09). pgTAP `95-project-locales.test.sql`; unit `mailTemplates` 464/464 pass. E2E: "a candidate whose stored locale is outside the subset is mailed in the default" (`expected`). |
| 4 | Removing a locale hides its stored translations without deleting them; adding it back shows them again. Phase closes on a green full E2E run. | VERIFIED | `pickLocalized` (`packages/core/src/i18n/pickLocalized.ts:34`) filters keys to `locales` in every tier, including the last-resort tier; threaded through `translateObject` and the Supabase adapters (268-08). `set_project_locales` updates only `locales`/`default_locale` (no key stripping; pgTAP 95 case 36 seen red under a key-stripping control). E2E test 3 asserts a Swedish-only description hidden under `fi,en`, admin editor shows no `sv` field, stored JSON unchanged, then shown again (and editable in `sv`) after widening to `fi,en,sv`. `tests/e2e-runs/268-full`: `exit`=0, `head`=`059a87b35`, stats expected 1127 / unexpected 0 / skipped 0 / flaky 0, no `VOID-host-suspend.txt`. |

**Score:** 4/4 truths verified

### Storage and authority (TEN-05 "stores its own locale subset, with a default inside it, drawn from supportedLocales")

| Item | Status | Evidence |
|------|--------|----------|
| `projects.locales` + `projects_locales_check` | VERIFIED | `private.project_locales_valid` requires non-empty, well-formed, distinct codes and `default_locale = ANY(locales)` (00038). |
| Reader `project_locale_settings` | VERIFIED | 00042, granted anon/authenticated/service_role; read by `createProjectLocalesReader` into the project-keyed memo. |
| Writer `set_project_locales` | VERIFIED | 00042, `project.edit_project_settings` gate, `project.locales` audit row; adapter `SupabaseAdminWriter.setProjectLocales` refuses entries outside `supportedLocales` before the request; `setProjectLocalesAndRefresh` drops the memo entry. |
| Pool narrowing | VERIFIED | `effectiveProjectLocales` (`lib/i18n/projectLocales.ts`) = stored ∩ pool in pool order, default stored-if-offered else static default else first offered. SQL-side pool refusal is STATIC-06 (Phase 269), by design. |

### Key Link Verification

| From | To | Via | Status |
|------|----|-----|--------|
| `projects.locales` | request scope | `project_locale_settings` → memo (`lib/server/i18n/projectLocales.ts`) → `projectLocalesHandle` → `event.locals` + i18n scope | WIRED |
| request scope | Paraglide locale | `custom-project` server strategy (`serverStrategy.ts`) | WIRED |
| `event.locals` | browser routing | `renderHtmlRoot` attributes → `seedBrowserLocaleRouting` in `hooks.client.ts` | WIRED |
| `getProjectLocales()` | switcher / Input / admin forms / IdP endpoint | i18n context `locales`, `projectLocales()` | WIRED |
| `projects.locales` | mail locale | `account_access_mail_settings.locales` → `parseMailSettings` → `resolveMailLocale`; `resolve_email_variables` | WIRED |

### Behavioral Spot-Checks

| Behavior | Command | Result | Status |
|----------|---------|--------|--------|
| Frontend i18n, server i18n, admin questions/contestants, IdP registration, hooks | `npx vitest run src/lib/i18n src/lib/server/i18n src/lib/admin/questions src/lib/admin/contestants src/lib/server/contestant src/hooks.server` (apps/frontend) | 60 files, 4482 passed | PASS |
| `pickLocalized` locales option | `npx vitest run src/i18n` (packages/core) | 12 passed | PASS |
| Mail locale resolution | `npx vitest run mailTemplates` (apps/supabase) | 464 passed | PASS |
| Phase E2E project in full run | `results.json` of `268-full`, project `perm-locale-subset` | 6/6 `expected` | PASS |

### Probe Execution

Not applicable: the phase declares no `probe-*.sh`.

### Requirements Coverage

| Requirement | Source Plans | Status | Evidence |
|-------------|--------------|--------|----------|
| TEN-05 | 268-01 … 268-13 | SATISFIED | All six listed surfaces (switcher, unprefixed default, contestant/admin locale lists, `requiredLocale`, localized-value validation, mail locale) and hide-not-delete verified above. No orphaned requirement maps to Phase 268. |

### Anti-Patterns Found

Scanned the added lines of the 141 files under `apps/ packages/ tests/ infra/` changed since `1a47576e0~1` for `TBD|FIXME|XXX|TODO|HACK`: none. The four stale comments of `deferred-items.md` were corrected in `059a87b35`.

| File | Line | Pattern | Severity | Impact |
|------|------|---------|----------|--------|
| none | | | | |

### Observations (not gaps)

- "Refused" in criterion 2 holds only on the identity-provider JSON body; admin form posts silently ignore fields in non-offered locales. This is the operator's Q6 ★ ruling, recorded before planning, and it is consistent with how forms treat every unknown field.
- No Admin App page edits a project's subset yet; the writer and the refresh helper exist (SEAM-01, downstream, out of scope per the operator round).
- 268-13-SUMMARY lists eight reversible implementation choices marked "pending operator review" (e.g. `buildRoute` dot-segment handling, `toDataObject` fifth positional `locales`). They do not affect any criterion; they are left to the operator and are not human-verification items for this goal.
- Next rebase onto `feat/admin-content-editing` must renumber migrations `00038`–`00042` and pgTAP `84`–`95` (hand-over in 268-13).

### Human Verification Required

None. The switcher, routing, hidden translations and mail locale are each asserted in a real browser by `perm-locale-subset`, green in the full run.

### Gaps Summary

No gaps. The phase goal and TEN-05 are delivered in the code and proven end to end by the green `268-full` run (1127/1127) on a head whose source tree equals the current tip.

---

_Verified: 2026-12-17T08:55:00Z_
_Verifier: Claude (gsd-verifier)_
