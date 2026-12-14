---
phase: 202-finnish-default-locale-from-one-source
verified: 2026-12-02T12:10:00Z
status: passed
score: 3/3 must-haves verified
overrides_applied: 0
deferred:
  - truth: "Served column walk: on a served instance, projects.default_locale en -> fi -> sv is followed by the served defaultLocale and an election name's fallback after the 60 s memo (202-05 Task 2)"
    addressed_in: "Phase 207 (or Phase 206's sitting if it serves the fi build first)"
    evidence: "ROADMAP § Phase 207, 'Carried from Phase 202 (202-05 Task 2, not made in wave B ...): the served column walk ...'"
---

# Phase 202: Finnish Default Locale from One Source Verification Report

**Phase Goal:** A Finnish-default instance serves Finnish at its unprefixed URLs, and every place that needs the project's default locale reads it from one source.
**Verified:** 2026-12-02T12:10:00Z on worktree `/home/user/vaa-wt/merge`, branch `gsd/v2.18-wave-b-merge`, HEAD `bc2bc3db3`
**Status:** passed
**Re-verification:** No (initial verification)

## Goal Achievement

### Observable Truths

| # | Truth (ROADMAP success criterion) | Status | Evidence |
|---|---|---|---|
| 1 | On an fi-default instance `/` and every unprefixed route serve Finnish; `/sv/…`, `/en/…` serve Swedish and English; `/fi/…` lands on the unprefixed URL (I18N-08) | VERIFIED | `basePrefixRedirect.ts` (307, GET/HEAD, base read from Paraglide `baseLocale`, segment-matched, slash-collapse against `//host`) wired in `hooks.server.ts` `sequence` right after `inFlightHandle`. Spec `voter-locale-prefix.spec.ts` derives the base from the built settings (overlay-aware) and asserts 200/no redirect/`html[lang]` for `/`, Privacy, `/contestant/login`, every other locale under its prefix, and a 307 hop + unprefixed landing with query kept. Run `tests/e2e-runs/waveB-202-05-fi` (fi overlay): exit 0, 5 expected / 0 unexpected, no VOID marker; devserver log carries the build/column disagreement line naming base `"fi"`, proving the fi runtime served the run. |
| 2 | The upstream en-default instance keeps serving English unprefixed — configuration, not a fork | VERIFIED | Same spec, unchanged, green on the en build in `tests/e2e-runs/waveB-final-full` (exit 0, 872 expected, 0 unexpected, 0 flaky, no VOID; HEAD `f76480489`; `git diff f76480489 HEAD -- apps packages tests scripts` is empty, only `.planning` docs since). No code branches on `fi`; the base comes from `instance/staticSettings.json` via app-shared. 0 disagreement lines in the full run's devserver log. |
| 3 | `projects.default_locale` is the one source: i18n default, adapters' fallback and name rule follow it, shown by a test that changes the column (I18N-09) | VERIFIED | Chain: column -> `public.project_default_locale(uuid)` (migration `00009_project_default_locale.sql`, schema `301-auth-functions.sql`, anon+authenticated EXECUTE; pgTAP `62-…` UPDATEs the column to `fi` then `sv` and sees the RPC follow) -> `SupabaseDataProvider.getProjectDefaultLocale()` (rpc call, unit-tested) -> memo `projectDefaultLocale.ts` (60 s SWR, sole server writer, handle before `paraglideHandle`, also awaited in production `init`) -> `setDefaultLocale` in `$lib/i18n` -> readers `translateObject`, `resolveAdapterConfig` (all three arms), adapter mixin `#defaultLocale`, `requiredNameLocale()`; browser applies `data.defaultLocale` in root `+layout.ts` before building its provider. `projectDefaultLocale.follow.test.ts` changes the column answer a -> b over the real modules and asserts all seven readers follow, including after a stale write. No `'en'` literal default remains in the Supabase adapter utils. Live served walk deferred (see Deferred). |

**Score:** 3/3 truths verified

### Deferred Items

| # | Item | Addressed In | Evidence |
|---|---|---|---|
| 1 | Served `yarn dev` column walk en -> fi -> sv (202-05 Task 2) | Phase 207 (206 may take it) | ROADMAP § Phase 207 "Carried from Phase 202". The three components it composes (RPC follows column, memo/readers follow the read, fi build serves fi unprefixed) are each green; only their live composition is unobserved. |

### Required Artifacts

| Artifact | Expected | Status | Details |
|---|---|---|---|
| `apps/supabase/supabase/migrations/00009_project_default_locale.sql` | RPC migration (renumbered from 00008 at merge) | VERIFIED | STABLE SECURITY DEFINER, empty search_path, grants to anon/authenticated |
| `apps/supabase/supabase/tests/database/62-project-default-locale.test.sql` | red-first pgTAP | VERIFIED | properties, grants, follows UPDATEs, closed project, NULL for missing |
| `apps/frontend/src/lib/server/i18n/basePrefixRedirect.ts` (+ test, 20 cases) | prefix redirect | VERIFIED | wired in `hooks.server.ts:152` |
| `apps/frontend/src/lib/server/i18n/projectDefaultLocale.ts` (+ test, follow test) | memo + handle | VERIFIED | wired `hooks.server.ts:155`, `init` l.183 |
| `apps/frontend/src/lib/i18n/init.ts` | `getDefaultLocale`/`setDefaultLocale`/`getFallbackDefaultLocale` | VERIFIED | live binding export removed; setter only applies offered locales |
| `apps/frontend/src/routes/+layout.server.ts`, `+layout.ts` | publish and browser-apply | VERIFIED | `defaultLocale: locals.defaultLocale`; `if (browser) setDefaultLocale(...)` |
| `tests/tests/specs/voter/voter-locale-prefix.spec.ts` + project in `playwright.config.ts` | base-agnostic E2E | VERIFIED | LEAF project, in the perm anchor (l.292) |

### Key Link Verification

| From | To | Via | Status |
|---|---|---|---|
| `hooks.server.ts` | `basePrefixRedirectHandle` | `sequence(...)` before supabase/paraglide | WIRED |
| `hooks.server.ts` | `projectDefaultLocaleHandle` | `sequence(...)` before `paraglideHandle`; `init` awaits `resolve()` | WIRED |
| memo | RPC | `createDataProvider({client: anon}).getProjectDefaultLocale()` -> `rpc('project_default_locale', {p_project_id})` | WIRED |
| memo | `$lib/i18n` | `setDefaultLocale(value ?? null)` on every resolve | WIRED |
| `$lib/i18n` | adapters / name rule / translateObject | `getDefaultLocale()` read per construction/call (providers are per-call) | WIRED |
| root server load | browser `$lib/i18n` | `locals.defaultLocale` -> `data.defaultLocale` -> `setDefaultLocale` | WIRED |

### Data-Flow Trace (Level 4)

| Artifact | Data | Source | Real data | Status |
|---|---|---|---|---|
| `locals.defaultLocale` / `$lib/i18n` default | locale code | `projects.default_locale` via RPC (pgTAP-proven follow) | Yes | FLOWING (live end-to-end composition deferred to 207) |

### Behavioral Spot-Checks

| Behavior | Command | Result | Status |
|---|---|---|---|
| redirect, memo, follow, i18n default units | `npx vitest run src/lib/server/i18n src/lib/i18n/tests/defaultLocale.test.ts` (apps/frontend) | 4 files, 36 passed | PASS |
| Full suite on merged tree | read `tests/e2e-runs/waveB-final-full/results.json`, `exit` | 872/0/0, exit 0, no VOID | PASS (not re-run, per instruction) |
| fi overlay run | read `tests/e2e-runs/waveB-202-05-fi` | 5/0, exit 0, disagreement line names base `fi` | PASS |
| Red-first B/C/D | read `waveB-202-02-red-{b,c,d}` | B: only "lands a request for the default locale's prefix…" failed; C/D: only `auth-confirm` (+dark) entries failed; greens 5/47/51 passed | PASS |

### Probe Execution

Not applicable: no probe declared by the phase's plans.

### Requirements Coverage

| Requirement | Source Plan | Description | Status | Evidence |
|---|---|---|---|---|
| I18N-08 | 202-02, 202-05 | fi-default instance serves Finnish unprefixed, sv/en under prefixes | SATISFIED | Truth 1, 2 |
| I18N-09 | 202-01, 202-03, 202-04, 202-05 | one source, `projects.default_locale` | SATISFIED | Truth 3 |

No orphaned requirements: REQUIREMENTS.md maps only I18N-08 and I18N-09 to Phase 202 (both still `Pending` / unticked there; ticking is the orchestrator's).

### Anti-Patterns Found

| File | Line | Pattern | Severity | Impact |
|---|---|---|---|---|
| phase source/spec/SQL files | — | TBD/FIXME/XXX/TODO/HACK | none found | — |
| `apps/frontend/src/lib/server/api/adapters/local/dataProvider/localServerDataProvider.ts` | 37 | static `isDefault` default (`defaulLocale`) | Info | Local static-data adapter (no database); outside the column's reach by design (D-202-16). Not a Supabase-path reader. |
| `passwordLoginAction.ts` | ~65 | builds `/${currentLocale}/…`, now one extra 307 hop for the base locale | Info | Functional; noted in 202-02 SUMMARY as later cleanup |

### Red-first record

Red A (`voter-prefs-tracking`) and the perm-chain reds not made in a browser, per operator ruling § 5 (2026-12-02); unit reds recorded in 202-02/03/04 evidence.

### Records

Downstream hand-off sent 2026-12-01 (operator ruling § 3); pending todo `.planning/todos/pending/2026-12-02-nuorten-2027-default-locale-fi.md`; STATE.md l.108 carries `projects.default_locale='fi'` and `BOOTSTRAP_DEFAULT_LOCALE=fi` to 207/210; both `resolves_phase: 202` todos moved to completed.

### Human Verification Required

None for this phase. The only unobserved behavior (the live served column walk) is scheduled in Phase 207's roadmap entry.

### Gaps Summary

No gaps. All three success criteria are met by code on the merged tree and by green, non-void runs. One item, the live served column walk, is deferred to Phase 207 with a named roadmap entry.

---

_Verified: 2026-12-02T12:10:00Z_
_Verifier: Claude (gsd-verifier)_
