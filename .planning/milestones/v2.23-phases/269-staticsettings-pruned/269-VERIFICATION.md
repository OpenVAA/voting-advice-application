---
phase: 269-staticsettings-pruned
round: 1
scope: "STATIC-02, STATIC-03, STATIC-06 (plans 269-01..269-05); STATIC-04/05 deferred"
verified: 2026-12-17T17:20:00Z
verified_at_commit: ce00ac517
status: passed
score: 13/13 round-1 must-haves verified (2 roadmap success criteria deferred with STATIC-04/05)
overrides_applied: 0
deferred:
  - truth: "SC3: a project with stored theme inputs and a stored font renders with them, and a project without renders with the static colours and font; no per-instance theme is compiled that a project cannot override (STATIC-04, STATIC-05)"
    addressed_in: "Phase 269 round 2 (plans 269-06 onward), after a rebase brings v2.20 BRAND-01/02"
    evidence: "ROADMAP Phase 269 Plans line: 'STATIC-04/05 held on v2.20 BRAND-01/02, which are not in this branch's history (checked 2026-12-17), so their plans (269-06 onward) are written after a rebase brings them'. The compiled theme to replace is apps/frontend/vite.settingsTheme.ts, the +layout.svelte font link and the two theme-color metas (STATE hand-over)."
  - truth: "Overlay docs classify colors and font as 'deployment-wide (compiled)'; once STATIC-04/05 land they must be reclassified as defaults a project overrides"
    addressed_in: "Phase 269 round 2"
    evidence: "instance/README.md:68-72 and the static-settings docs page say per-project colours and fonts are not available in this release; true of the tree today, to be revised with STATIC-04/05."
human_verification_resolved:
  - resolved: "2026-12-17, operator: \"in the app only\" (the ★; no database-side pool check)"
    test: "Confirm the operator round 269-OPERATOR-ROUND.md Q1 answer applied at the star: the pool (supportedLocales) is enforced at the application tier only (createProject and setProjectLocales refuse before the request; effectiveProjectLocales drops a stored entry on read), with no database-side refusal"
    expected: "The operator accepts that SC4's 'a subset entry outside it is refused' is met by the application writers, and that a direct create_project / set_project_locales RPC call can store a pool-external entry that is never served (T-269-06), or orders the database-side alternative (a stop item)"
    why_human: "Q1-Q7 were unanswered at planning and applied at the star by default; whether application-tier refusal satisfies the contract is an operator decision, not something the code can settle"
---

# Phase 269: StaticSettings Pruned — Verification Report (round 1)

**Phase Goal:** The static settings hold only what is deployment-wide by nature; everything a tenant might change is either per project or a default a project overrides.
**Round-1 scope:** STATIC-02, STATIC-03, STATIC-06 (plans 269-01..269-05). STATIC-04 and STATIC-05 are held on v2.20 BRAND-01/02 (not in this branch's history) and are reported as deferred, not gaps.
**Verified:** 2026-12-17 at `ce00ac517` (the diff `2074bfa86..ce00ac517`, after the full E2E run, touches only `.planning/` files)
**Status:** passed for round 1 (all round-1 truths verified in code; the operator confirmed Q1 at the ★ on 2026-12-17: "in the app only")
**Re-verification:** No — initial verification

## Goal Achievement

### Observable Truths

| # | Truth (source) | Status | Evidence |
|---|----------------|--------|----------|
| 1 | SC1: `StaticSettings` holds exactly `admin.email`, `appVersion`, `colors`, `font`, `supportedLocales`; `dataAdapter` is gone (STATIC-06, STATIC-03) | VERIFIED | `packages/app-shared/src/settings/staticSettings.keys.test.ts:9-18` pins the schema shape and the shipped object to the five keys; app-shared unit 636/636 pass (rerun). No reader of `staticSettings.dataAdapter`/`publisherLogo`/`logo` remains in `apps packages scripts infra tests` (grep: 0 hits; the only `dataAdapter` hits are the refusal, its test, docs sentences and an unrelated guard fixture). |
| 2 | SC1 / STATIC-02: `appVersion` stays static and deployment-wide | VERIFIED | `apps/frontend/src/lib/api/adapters/supabase/storedSettings.parity.test.ts:37-46`: type-level `'appVersion' extends keyof StoredSettings/DynamicSettings` is `false`, and the strict `StoredSettingsSchema` refuses it; test passes (rerun). Documented deployment-wide in `instance/README.md:67` and the static-settings page. |
| 3 | SC2 / STATIC-03: the page size is one frontend constant | VERIFIED | `apps/frontend/src/lib/api/adapters/supabase/pageSize.ts:6` `export const SUPABASE_PAGE_SIZE = 50000;`; every paged read passes it: `supabaseDataProvider.ts:425,466,483,536,727`, `supabaseAdminWriter.ts:1166,1175`. |
| 4 | SC2 / STATIC-03: a unit test holds it equal to `max_rows` in `config.toml` and hosted settings, seen failing on a planted mismatch | VERIFIED | `pageSize.parity.test.ts` reads `[api] max_rows` (`config.toml:28` = 50000) and `api.max_rows` (`hosted-settings.json:5` = 50000); passes (rerun). The seen-red control is recorded in 269-01-SUMMARY; the test also carries three planted-mismatch cases that assert the one-message disagreement. |
| 5 | 269-01: the hosted-settings parity guard and the hosted probe read the page size from the new module, three ways | VERIFIED | `scripts/assert-hosted-settings-parity.mjs:146,627,857,1365,1635` (channel `pageSize`, `--page-size`) via `scripts/lib/page-size.mjs`; run on the tree: exit 0, "max_rows compared three ways". `infra/scripts/probe/expected.mjs:45,82,95`. `scripts/tests/hostedSettingsParityGate.test.ts` 135/135 and `infra/scripts/probe-hosted.test.ts` 123/123 pass (rerun), incl. the planted page-size mismatch case (`hostedSettingsParityGate.test.ts:173`). |
| 6 | 269-02: an overlay setting `dataAdapter` fails the build naming `SUPABASE_PAGE_SIZE` | VERIFIED | `packages/app-shared/src/settings/resolveStaticSettings.ts:16-20,38-40` (`REMOVED_KEYS`, checked before the merge); `resolveStaticSettings.test.ts:42-43`. |
| 7 | 269-02: an overlay setting `publisherLogo` fails the build naming the project's app-customization logo | VERIFIED | Same `REMOVED_KEYS` entry; test in `resolveStaticSettings.test.ts` passes. |
| 8 | 269-02 / STATIC-06 (logo bullet): `AppLogo` shows the project's `publisherLogo` or the bundled OpenVAA logo; no static logo tier | VERIFIED | `apps/frontend/src/lib/dynamic-components/appLogo/AppLogo.svelte:47-54` reads only `appCustomization.current.publisherLogo`, else the bundled logo; `ctx.darkMode` read through the context (no destructure). `AppLogo.svelte.test.ts` passes (rerun). |
| 9 | SC4 / STATIC-06: `supportedLocales` is the pool every project's subset is drawn from; an entry outside it is refused | VERIFIED (Q1 confirmed by the operator 2026-12-17) | `supabaseAdminWriter.ts:1667` (`createProject`) and `:1881` (`setProjectLocales`) call one helper `isValidLocaleSubset` (`:2011-2020`) before the RPC; `isOfferedLocale` (`apps/frontend/src/lib/i18n/init.ts:67`) tests against `locales`, built from `staticSettings.supportedLocales` (`init.ts:19-27`). Cases `supabaseAdminWriter.test.ts:2228-2237,2646-2650`. Refusal is application-tier only; a direct RPC can store an out-of-pool entry, which the read tier drops (operator-round Q1 at the star, T-269-06). |
| 10 | 269-03: writers and read tier draw from the same pool | VERIFIED | `apps/frontend/src/lib/i18n/projectLocales.test.ts:59-75` derives the pool from `staticSettings.supportedLocales`, checks it with `isOfferedLocale`, and holds that an accepted subset is served unchanged and a refused entry dropped by `effectiveProjectLocales`; passes (rerun). |
| 11 | SC4: overlay docs say which keys are defaults and which deployment-wide | VERIFIED | `instance/README.md:61-72` five-key table (`admin.email` default; `appVersion`, `colors`/`font` deployment-wide (compiled), `supportedLocales` deployment-wide pool) and the static-settings page with a scope word per key. The plan's must-have phrase "will override" for colors/font was deliberately not used (docs describe the tree as it is; plan action table and 269-04-SUMMARY deviation agree); reclassification is deferred with STATIC-04/05. |
| 12 | 269-04: docs name no removed key as a setting; page size documented as `SUPABASE_PAGE_SIZE`; removed keys documented as failing the build; writers documented as refusing pool-external locales | VERIFIED | `dataAdapter`/`publisherLogo` appear in docs only in the "fails the build" sentences (`instance/README.md:110`, static-settings page § Instance overlay). Page-size and pool-refusal paragraphs present on the static-settings page. |
| 13 | SC4 / 269-05: the round closes on a green full E2E run | VERIFIED (on record, not rerun per instruction) | `tests/e2e-runs/269-full/exit` = 0, `head` = `2074bfa86`, no `VOID-*` marker; `269-full-consent-free/exit` = 0. 1127/0/0/0 and 7/0/0/0, judged equal to `restack/E2E-EXPECTED.json` and `268-full` titles (269-05-SUMMARY). Tip after the run changes only `.planning/`. |

**Score:** 13/13 round-1 truths verified. Roadmap SC3 deferred (STATIC-04/05).

### Deferred Items

| # | Item | Addressed In | Evidence |
|---|------|-------------|----------|
| 1 | SC3: per-request stored theme and font, static values as defaults; no un-overridable compiled theme (STATIC-04, STATIC-05) | Phase 269 round 2 (269-06+) | Held on v2.20 BRAND-01/02, not ancestors of HEAD; ROADMAP Phase 269 Plans line |
| 2 | Docs reclassify `colors`/`font` from "deployment-wide (compiled)" to defaults a project overrides | Phase 269 round 2 | Follows STATIC-04/05 |

### Required Artifacts

| Artifact | Expected | Status | Details |
|----------|----------|--------|---------|
| `apps/frontend/src/lib/api/adapters/supabase/pageSize.ts` | `SUPABASE_PAGE_SIZE = 50000` | VERIFIED | exists, exact line, imported by provider and admin writer |
| `apps/frontend/src/lib/api/adapters/supabase/pageSize.parity.test.ts` | parity test | VERIFIED | reads both files, passes |
| `scripts/lib/page-size.mjs` | `readPageSize(text)` | VERIFIED | imported by the parity guard and the probe |
| `packages/app-shared/src/settings/staticSettings.keys.test.ts` | five-key pin | VERIFIED | schema and shipped object |
| `apps/frontend/src/lib/api/adapters/supabase/adminWriter/supabaseAdminWriter.ts` | `isValidLocaleSubset` in `createProject` | VERIFIED | `:1667`, before `rpc('create_project')` |
| `instance/README.md` | default vs deployment-wide table | VERIFIED | `:61-72` |
| `269-05-SUMMARY.md` | round's closing record | VERIFIED | run table, pending operator review list |

### Key Link Verification

| From | To | Via | Status |
|------|----|-----|--------|
| `scripts/assert-hosted-settings-parity.mjs` | `pageSize.ts` | `pageSize` channel, `--page-size` | WIRED (guard run exit 0) |
| `infra/scripts/probe/expected.mjs` | `pageSize.ts` | `EXPECTED_PATHS.pageSize` | WIRED |
| `AppLogo.svelte` | `appCustomization.current.publisherLogo` | only logo source besides bundled | WIRED |
| `SupabaseAdminWriter.createProject` | `isValidLocaleSubset` | called before `rpc('create_project')` | WIRED |
| `instance/README.md` | static-settings docs page | same five-key classification | WIRED (both say `admin.email` default, the other four deployment-wide) |

### Data-Flow Trace (Level 4)

| Artifact | Data Variable | Source | Produces Real Data | Status |
|----------|---------------|--------|--------------------|--------|
| `AppLogo.svelte` | `logo` | `appCustomization.current.publisherLogo` (project's stored app customization, via the app context) | Yes; bundled-logo fallback when unset | FLOWING |
| paged reads | `pageSize` | `SUPABASE_PAGE_SIZE` constant | Yes | FLOWING |

### Behavioral Spot-Checks

| Behavior | Command | Result | Status |
|----------|---------|--------|--------|
| Five-key pin, overlay refusals | `yarn workspace @openvaa/app-shared test:unit` | 34 files, 636/636 | PASS |
| Page-size parity, appVersion pins, pool agreement, writer refusals, AppLogo | `vitest run pageSize.parity.test.ts storedSettings.parity.test.ts projectLocales.test.ts supabaseAdminWriter.test.ts appLogo/` (frontend) | 5 files, 262/262 | PASS |
| Hosted-settings guard on the tree | `node scripts/assert-hosted-settings-parity.mjs` | exit 0, "max_rows compared three ways" | PASS |
| Guard gate tests | `vitest run scripts/tests/hostedSettingsParityGate.test.ts` | 135/135 | PASS |
| Hosted probe tests | `vitest run --config infra/vitest.config.ts infra/scripts/probe-hosted.test.ts` | 123/123 | PASS |

### Probe Execution

No `scripts/*/tests/probe-*.sh` declared or implied by this phase. SKIPPED.

### Requirements Coverage

| Requirement | Source Plan | Status | Evidence |
|-------------|-------------|--------|----------|
| STATIC-02 | 269-02, 269-04 | SATISFIED | truths 1, 2 |
| STATIC-03 | 269-01, 269-02, 269-04 | SATISFIED | truths 3-6, 12 |
| STATIC-06 | 269-02, 269-03, 269-04 | SATISFIED (operator confirmed Q1, 2026-12-17) | truths 1, 7-12 |
| STATIC-04 | — | DEFERRED | held on v2.20 BRAND-01 |
| STATIC-05 | — | DEFERRED | held on v2.20 BRAND-02 |

No orphaned requirement: REQUIREMENTS.md maps STATIC-02..06 to Phase 269, and all five are accounted for above.

### Anti-Patterns Found

Scanned the added lines of the 38 files under `apps packages scripts infra instance tests` changed since the first 269 commit for `TBD|FIXME|XXX|TODO|HACK`, planning references and narrative wording.

| File | Line | Pattern | Severity | Impact |
|------|------|---------|----------|--------|
| `packages/app-shared/src/settings/resolveStaticSettings.ts` | 40 | "no longer a static setting" | Info | A run-time error message for an overlay that still sets a removed key, not a code comment; the wording is useful to the person reading it |

No debt markers, no stubs.

### Human Verification Required

#### 1. Operator-round Q1: where the pool is enforced

**Test:** Read `269-OPERATOR-ROUND.md` Q1 and confirm the star answer (application-tier refusal, no migration).
**Expected:** Either accept that `createProject`/`setProjectLocales` refuse before the request and `effectiveProjectLocales` drops a stored out-of-pool entry, with a direct RPC able to store one that is never served (T-269-06), or order the database-side alternative (a stop item).
**Why human:** Q1-Q7 were unanswered and applied at the star by default (269-05-SUMMARY § Pending operator review, item 1). Whether this meets SC4's "a subset entry outside it is refused" is the operator's decision. The rest of that review list is wording and scope choices, also reversible. None of it blocks round 1.

**Resolved 2026-12-17:** the operator confirmed "in the app only": application-tier refusal, no database-side pool check.

### Gaps Summary

No gaps. Every round-1 must-have from plans 269-01..05 and the round-1 parts of roadmap SC1, SC2 and SC4 hold in the code, and the spot-checks rerun green. SC3 (STATIC-04/05) is deferred to round 2 because v2.20 BRAND-01/02 are not on this branch, so the phase stays open. The operator confirmed the Q1 default on 2026-12-17 ("in the app only"), so round 1 has no open human item.

---

_Verified: 2026-12-17T17:20:00Z_
_Verifier: Claude (gsd-verifier)_
