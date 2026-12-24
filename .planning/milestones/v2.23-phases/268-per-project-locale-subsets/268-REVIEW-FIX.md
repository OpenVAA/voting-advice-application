---
phase: 268-per-project-locale-subsets
fixed_at: 2026-12-17T13:20:00Z
review_path: .planning/workstreams/multi-tenant/phases/268-per-project-locale-subsets/268-REVIEW.md
iteration: 1
findings_in_scope: 6
fixed: 6
skipped: 0
status: all_fixed
---

# Phase 268: Code Review Fix Report

**Fixed at:** 2026-12-17
**Source review:** `268-REVIEW.md`
**Iteration:** 1

**Summary:**

- Findings in scope: 6 (WR-01 to WR-05, and IN-01, which is comment-only)
- Fixed: 6
- Skipped: 0
- Left as they are, as asked: IN-02, IN-03, IN-04, IN-05

Every finding was checked against the code before it was changed, and each one held. Every code fix was red first: its new or changed unit or pgTAP case failed before the change and passed after it. IN-01 changes comments only, so it has no test.

## Fixed Issues

### WR-01: `pickLocalized`'s `locales` filter uses an exact match

**Files modified:** `packages/core/src/i18n/pickLocalized.ts`, `packages/core/src/i18n/pickLocalized.test.ts`
**Commits:** `7e866caad`; `f03fc6bdb` (joins the option's doc comment onto one line for the comment-hygiene guard); `4edb799dd` (docs)
**Status:** fixed: requires human verification (logic)
**Applied fix:**

- A key is kept when `matchLocale(key, offered)` finds it, so it must be of an offered locale's language family. Examples: `fi-FI` for `fi`, `es` for `es-CO`, `en-GB` for `en`.
- Tier 1 still prefers an exact key.
- A key outside every offered family is still never picked, in any tier.
- New cases pin:
  - `{ 'fi-FI': 'x' }` under `['fi']`;
  - the review's `es`/`es-CO` scenario;
  - exact-over-family priority;
  - `sv-FI` refused under `['en', 'fi']`.
- The plan-08 case `en-GB` under `['en']` now answers `'G'` rather than `undefined`. That is the behaviour the operator asked for.
- Red: 1 of 14 failed before the change. Green: core 39/39.
- The docs page "Multi-locale data" says the same.

### WR-02: Locale-prefix detection is case-sensitive, but Paraglide's `reroute` is not

**Files modified:** `apps/frontend/src/lib/i18n/routing.ts`, `apps/frontend/src/lib/i18n/routing.test.ts`, `apps/frontend/src/lib/testing/__mocks__/paraglide-runtime.ts` (the stub gains `toLocale`, as in the real runtime)
**Commit:** `60be3f3d3`
**Status:** fixed: requires human verification (logic)
**Applied fix:**

- `localePrefixOf` now answers `toLocale(firstSegment)`, which matches without case and returns the canonical code.
- Redirect, routing and href building therefore agree with `reroute`:
  - `/SV/x` is read as `sv`;
  - `/DA/…` and `/FI/…` (a hidden locale and the default's own prefix) redirect with 307 to the unprefixed path;
  - `localizeHref('/SV/results', en)` gives `/en/results`.
- An offered prefix in another case redirects with 307 to its canonical casing, for example `/SV/x?q=1` to `/sv/x?q=1`. This was the optional part of the review's fix.
- Red: 9 failed. Green: i18n 3832/3832.

### WR-03: The post-login redirect lost its defence-in-depth

**Files modified:** `apps/frontend/src/lib/server/auth/passwordLoginAction.ts`, `apps/frontend/src/lib/server/auth/passwordLoginAction.test.ts`, `apps/frontend/src/lib/routes/loginRedirectTarget.ts`
**Commit:** `583759b67`
**Status:** fixed
**Applied fix:**

- The sink now checks its own input and output. `localizedAppPath` refuses:
  - a rooted input `/${redirectTo}` that is not a path rooted at a single `/`;
  - a localized output that is not such a path.
- In both cases the action falls back to the app home. `//host` and `/\host` (which browsers read as `//host`) are refused at both ends.
- The test replaces the validator with a pass-through to reach the sink. Before the fix:
  - `redirectTo=/evil.example/contestant` threw a non-redirect;
  - `\evil.example/contestant` landed on `/contestant`, not the home.
- The stale header and the `RELATIVE_APP_PATH` doc in `loginRedirectTarget.ts` now describe the current composition: rooted at `/`, localized with `localizeHref`.
- Red: 3 failed. Green: 58/58.

### WR-04: Mail variables still show text stored in a hidden locale

**Files modified:**

- `apps/supabase/supabase/schema/502-email-helpers.sql`
- `apps/supabase/supabase/migrations/00043_mail_names_in_project_locales.sql` (new)
- `apps/supabase/supabase/migrations.manifest.json`
- `apps/supabase/supabase/tests/database/95-project-locales.test.sql`
- `.claude/skills/database/schema-reference.md`

**Commits:** `92c47a910`; `4edb799dd` (docs)
**Status:** fixed
**Applied fix:**

- New `private.localized_in_locales(jsonb, text[])`, IMMUTABLE, with no API-role EXECUTE. It narrows a localized value to the language families of the project's subset. It uses the same family rule as WR-01's frontend filter:
  - a NULL subset leaves the value unchanged;
  - a value that is not an object is left unchanged;
  - otherwise only the matching keys are kept, and `{}` when none is left.
- `resolve_email_variables` passes the constituency, election and organization names through it before `get_localized`. It is re-issued by the appended migration `00043`; `00042` is untouched.
- Signatures are unchanged. A clean `yarn db:types` gives no diff.
- pgTAP 95 has a new Section 7 (plan 44 to 51). In project A (`fi,en`), names stored only in `sv` are not resolved:
  - for the organization user;
  - for the candidate's nominating organization;
  - for the constituency.

  The case also pins:
  - project B (no subset) still resolves `sv`;
  - the fallback goes to an offered locale;
  - `fi-FI` is resolved under `fi`;
  - a `fi` election name is resolved.
- Red: 4 of 51 failed before the change.
- Gates:
  - `yarn db:reset`: done;
  - `test:db`: 103 files, 4857 tests, PASS;
  - `check:schema-equivalence`: EQUAL;
  - `assert:migrations-frozen`: 43 migrations match;
  - `db:lint:sql`: exit 0, 0 errors. Its 3 warnings are the existing unindexed foreign keys.

### WR-05: The global-setup locale restore does not reach a reused dev server's memo

**Files modified:** `tests/global-setup.ts`, `tests/tests/utils/servedLocales.ts` (new), `tests/tests/utils/servedLocales.test.ts` (new)
**Commit:** `040202f44`
**Status:** fixed
**Applied fix:**

- After `setProjectLocales(null, 'en')`, global setup polls the served root with `awaitServedLocales`. It waits until `<html>` publishes `data-default-locale="en"` and every pool locale (`staticSettings.supportedLocales`):
  - every 500 ms;
  - with a 30 s deadline;
  - and the error names the expected and the last served locales.
- A server already serving those locales is read once, so a normal run does not wait.
- Red: the test module did not exist. Green: 5/5, including a memo that answers `fi` for two reads.

### IN-01: Comments claim Paraglide's first `getLocale()` caches its answer

**Files modified:** `apps/frontend/src/hooks.client.ts`, `apps/frontend/src/lib/i18n/strategy.ts`
**Commit:** `e366c5f8e`
**Status:** fixed (comments only)
**Applied fix:** Verified in the compiled `runtime.js`: `getLocale` resolves the strategies on every call, and only its first call's `setLocale(resolved, { reload: false })` runs once. Both comments now state that mechanism, and that the app renders before a root layout load could provide the routing.

## A test change outside the findings

### The contestant journey's ceiling

**Files modified:** `tests/tests/specs/contestant/contestant-journey.spec.ts`
**Commit:** `9bc197e96`
**Why:**

- The first full-chain run, `268-review-perm-locale-subset`, was red in one test: `contestant-journey` › full contestant journey end-to-end. It timed out at 251 s against its 240 s ceiling, with all 22 steps completed. The 531 tests after it did not run.
- Diagnosis:
  - The tests running beside the journey were the same in this run, in `268-full` (180 s) and in `268-11b` (167 s): 51 to 53 tests of `contestant-entry-phone` and 17 of `contestant-entity-selection`.
  - Every project of the red run was about 22% slower than in `268-full`. Examples: `admin-questions` ×1.25, `voter-locale-prefix` ×1.30.
  - An A/B of the journey alone on this host took 112 s on both sides:
    - before the fixes: `268-review-control-baseline-contestant-journey`, at `2f26dc591`;
    - after them: `268-review-contestant-journey-2`.
  - In `268-09` the same test took 87 s.
- So the host's speed varies by a quarter from hour to hour; the review fixes did not slow the journey. The 240 s ceiling left 1.33× over the reference full run, and that variance consumes it.
- The ceiling is now 360 s, and the comment records the measured range.

## Gates (after all fixes)

| Gate | Result |
| --- | --- |
| `yarn build` | 0 |
| `yarn test:unit` (`DENO_CERT` set) | 0 (27 turbo tasks; `test:unit:tests` 1071; `test:unit:infra` 555) |
| `yarn lint:check` | 0 (the remaining warnings are in files these commits do not touch) |
| `yarn format:check` | 0 |
| `@openvaa/supabase` `test:unit` | 43 files, 1828 tests |
| `@openvaa/supabase` `typecheck` (`deno check`) | 0 |

## E2E

The targeted runs come after the last code commit, `9bc197e96`, one at a time, with `--no-db-reset --no-watch --project <p>` and the dependencies included.

Each run is judged against `restack/E2E-EXPECTED.json` (counts) and `tests/e2e-runs/268-full` (titles), for every project the run contains.

The password login action is driven by:

- `contestant-journey` and `contestant-password-recovery`, which sign in through the form;
- `admin-access`, the admin login.

| Run dir | exit | VOID | expected / unexpected / skipped / flaky | Projects | Counts and titles |
| --- | --- | --- | --- | --- | --- |
| `tests/e2e-runs/268-review-perm-locale-subset` | 1 | no | 595 / 1 / 0 / 0, 531 did not run | the full chain | **red**: the journey timed out at 251 s with all 22 steps completed. Diagnosis and fix above (`9bc197e96`). |
| `tests/e2e-runs/268-review-contestant-journey` | 0 | no | 7 / 0 / 0 / 0 | 5 | equal; the journey took 109 s |
| `tests/e2e-runs/268-review-control-baseline-contestant-journey` | 0 | no | 7 / 0 / 0 / 0 | 5 | A/B control at `2f26dc591`, before the fixes; the journey took 112 s |
| `tests/e2e-runs/268-review-contestant-journey-2` | 0 | no | 7 / 0 / 0 / 0 | 5 | A/B at the fixes; the journey took 112 s |
| `tests/e2e-runs/268-review-perm-locale-subset-b` | 0 | no | 1127 / 0 / 0 / 0 | 141, the full chain | every project equal to `E2E-EXPECTED.json` and to `268-full`'s titles; `perm-locale-subset` 6, `candidate-mail` 3, `perm-localisation-positive` 2, `contestant-journey` 3 (the journey took 202 s), `contestant-password-recovery` 6, `admin-access` 17 |
| `tests/e2e-runs/268-review-candidate-mail` | 0 | no | 5 / 0 / 0 / 0 | 3 | equal |
| `tests/e2e-runs/268-review-perm-localisation-positive` | 0 | no | 522 / 0 / 0 / 0 | 66 | equal |
| `tests/e2e-runs/268-review-admin-access` | 0 | no | 953 / 0 / 0 / 0 | 120 | equal |

The delta against the last full run (`268-full`, 1127) is 0. No test was added or renamed, so the count and title pins are unchanged.

---

_Fixed: 2026-12-17_
_Fixer: Claude (gsd-code-fixer)_
_Iteration: 1_
