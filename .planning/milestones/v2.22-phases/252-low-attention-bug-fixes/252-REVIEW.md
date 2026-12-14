---
phase: 252-low-attention-bug-fixes
reviewed: 2026-12-14T00:00:00Z
depth: standard
files_reviewed: 44
files_reviewed_list:
  - apps/docs/src/routes/(content)/developers-guide/frontend/components/generated/components/constituencySelector/ConstituencySelector/+page.md
  - apps/docs/src/routes/(content)/developers-guide/frontend/components/generated/components/constituencySelector/MultiConstituencySelector/+page.md
  - apps/docs/src/routes/(content)/developers-guide/frontend/components/generated/components/constituencySelector/SingleGroupConstituencySelector/+page.md
  - apps/docs/src/routes/(content)/developers-guide/frontend/components/generated/components/modal/drawer/Drawer/+page.md
  - apps/frontend/src/lib/components/constituencySelector/ConstituencySelector.svelte
  - apps/frontend/src/lib/components/constituencySelector/ConstituencySelector.type.ts
  - apps/frontend/src/lib/components/constituencySelector/MultiConstituencySelector.svelte
  - apps/frontend/src/lib/components/constituencySelector/MultiConstituencySelector.svelte.test.ts
  - apps/frontend/src/lib/components/constituencySelector/MultiConstituencySelector.type.ts
  - apps/frontend/src/lib/components/constituencySelector/SingleGroupConstituencySelector.svelte
  - apps/frontend/src/lib/components/constituencySelector/SingleGroupConstituencySelector.type.ts
  - apps/frontend/src/lib/components/modal/drawer/Drawer.svelte
  - apps/frontend/src/lib/components/modal/drawer/Drawer.svelte.test.ts
  - apps/frontend/src/lib/i18n/overrides.ts
  - apps/frontend/src/lib/i18n/tests/overrides.test.ts
  - apps/frontend/src/lib/supabase/server.test.ts
  - apps/frontend/src/lib/supabase/server.ts
  - apps/frontend/src/lib/utils/sorting.test.ts
  - apps/frontend/src/lib/utils/sorting.ts
  - apps/frontend/src/routes/(voters)/intro/+page.svelte
  - apps/frontend/src/routes/auth/confirm/+page.svelte
  - apps/frontend/src/routes/auth/confirm/page.svelte.test.ts
  - apps/supabase/supabase/functions/_shared/envConfig.test.ts
  - apps/supabase/supabase/functions/_shared/envConfig.ts
  - apps/supabase/supabase/functions/_shared/failureDetail.test.ts
  - apps/supabase/supabase/functions/_shared/failureDetail.ts
  - apps/supabase/supabase/functions/account-access/flowConformance.test.ts
  - apps/supabase/supabase/functions/account-access/index.ts
  - apps/supabase/supabase/tests/database/66-admin-entity-writes.test.sql
  - apps/supabase/supabase/tests/database/67-admin-contestant-reads.test.sql
  - packages/dev-seed/src/cli/cliEnv.ts
  - packages/dev-seed/src/cli/teardown.ts
  - packages/dev-seed/src/emitters/answers.ts
  - packages/dev-seed/src/emitters/latent/project.ts
  - packages/dev-seed/src/supabaseAdminClient.ts
  - packages/dev-seed/src/template/schema.ts
  - packages/dev-seed/tests/cli/cliEnv.test.ts
  - packages/dev-seed/tests/emitters/answers.test.ts
  - packages/dev-seed/tests/ensureProject.test.ts
  - packages/dev-seed/tests/localSupabaseUrl.test.ts
  - packages/dev-seed/tests/supabaseAdminClient.test.ts
  - packages/dev-seed/tests/template.test.ts
  - tests/tests/specs/contestant/invitation-landing.spec.ts
  - tests/tests/specs/voter/cold-entry-dataroot.spec.ts
findings:
  critical: 0
  warning: 5
  info: 4
  total: 9
status: issues_found
---

# Phase 252: Code Review Report

**Reviewed:** 2026-12-14
**Depth:** standard (with targeted cross-file checks)
**Files Reviewed:** 44
**Status:** issues_found

## Summary

Scope: `git diff bbf217057..HEAD -- . ':!.planning' ':!yarn.lock'`. Several things checked out against the installed sources:

- **The cookie-error swallow is not too broad.** `isWriteAfterResponse` matches only `error.name === 'SvelteKit error'` and a first message line of `cookies_set_after_response` or `set_headers_after_response`. This is the exact shape of `throw_error` in `@sveltejs/kit@3.4.0` (`messages/internal/server.js`, `respond.js:795-803`). It logs the cookie names and never their values, and it rethrows every other error.
- **The `<noscript>` button does not reach a browser that runs scripts.** Svelte 5.57's client `RegularElement` visitor drops `<noscript>` children, and Tailwind 4.3's `noscript:` variant is `@media (scripting: none)`.
- **`describeFailure` stays safe.** It adds `variable` only for `ERR_ENV_UNCONFIGURED`, and only when the value is a safe token.
- **Smaller checks passed:**
  - The sort comparators are correct.
  - The Drawer has no in-app consumer.
  - The dev-seed bounds match `getEffectiveSelectionBounds`.
  - The pgTAP scoping is correct.
  - No new comment-hygiene violations were found under `apps/`, `packages/` or `tests/`.

There are no critical findings. The warnings cover three areas:

- **Robustness regressions** on the confirm page (a hydration-only Continue) and in i18n logging (a warn on every `t()` call).
- **Fixes that treat the symptom and leave the root defect live:**
  - the lost session refresh behind the cookie swallow;
  - the stale `constituenciesSelectable` derived behind the intro gate.
- **A leftover `SUPABASE_URL` fallback** that contradicts the D-05 change.

## Narrative Findings (AI reviewer)

## Warnings

### WR-01: Confirm page: Continue stays disabled forever when scripts are enabled but the bundle fails to load or hydrate

**File:** `apps/frontend/src/routes/auth/confirm/+page.svelte:82-88`
**Issue:** Continue is server-rendered with `disabled` and is only enabled in `onMount`. The `<noscript>` fallback and `noscript:hidden` only cover a browser with scripting *off*. In a browser with scripting *on* whose JS fails, nothing replaces the button. Examples:
- a blocked or failed chunk;
- a CSP or extension block;
- a hydration error;
- a stale deployment's missing asset.

The user then sees a disabled button with no reason, and the mailed link cannot be used from this page at all. Before the change, the same markup was a working native form post. The trade made to stop a pre-hydration double-spend turns a degraded path into a dead end on the page that gates sign-in, recovery and email change. A natively disabled button is also out of the Tab order and gives no reason, which `Button`'s own docs (lines 42ff) advise against when a user can be stuck.
**Fix:** Do not depend on hydration to make the form usable. Leave the button enabled and make the action idempotent against a second post. Alternatively, guard the pre-hydration press without disabling: for example, a tiny inline `<script>` in the page head that sets a `data-pending` flag on the first submit, or rely on `handleSubmit`'s `submitting` guard and accept a single native post. At minimum, enable Continue from a timeout or on `error`/`unhandledrejection`, so that a failed hydration falls back to the native post.

### WR-02: Dropping the late cookie write silently discards a rotated refresh token, so the user is later signed out

**File:** `apps/frontend/src/lib/supabase/server.ts:39-47` (root cause: `apps/frontend/src/hooks.server.ts:85-111`)
**Issue:** The swallow stops the process crash, but the write it drops is a **session refresh**. `config.toml` sets `enable_refresh_token_rotation = true` and `refresh_token_reuse_interval = 10`. The auth service has already rotated the refresh token, and the browser keeps the old cookie. The next request more than 10 s later presents a revoked refresh token, which makes reuse detection revoke the session family. The voter-route user who carried a session, typically a contestant browsing voter pages, is then signed out with only a server-side `warn` as a trace. 252-04-SUMMARY:127 records this as a todo. As shipped, a crash has been converted into silent session loss.
**Fix:** Remove the race at its source. In `handle`, await the session load before `resolve`, so that a refresh's `setAll` always lands on the response, for example `await event.locals.supabase.auth.getSession()`. Keep the narrow swallow only as a backstop.

### WR-03: A broken translation override logs at warn on every `t()` call

**File:** `apps/frontend/src/lib/i18n/overrides.ts:47,61,71`
**Issue:** `getOverride` is called from `wrapper.ts:24` for every `t(key)` call, on every render, server request and client re-evaluation. The log level moved from `debug` to `warn` with no memo. One malformed override (an operator's configuration) therefore emits a warn line per render of every component using that key, on every request: a log flood that buries real warnings. It also re-parses the template each time.
**Fix:** Keep a module-level `Set` of `${locale}:${key}:${template}` already reported, warn only on the first occurrence, and clear it in `clearOverrides()`. Caching the parsed `IntlMessageFormat` per template would also avoid the repeat parse.

### WR-04: The E2E harness keeps the `SUPABASE_URL` fallback that D-05 removed, and its doc now states something false

**File:** `tests/tests/utils/supabaseUrl.ts:6-9` (related: `packages/dev-seed/tests/localSupabaseUrl.test.ts:254-257`)
**Issue:** `SupabaseAdminClient` now throws when `SUPABASE_URL` is unset. `supabaseUrl()` still returns `'http://localhost:54321'`, and its TSDoc still calls this "the fallback the tests' admin client uses", which is no longer true. With the variable unset, the 14 call sites of `supabaseUrl()` (including the new `expiredSessionCookieHeader` in `cold-entry-dataroot.spec.ts`) talk to `localhost` while the admin client refuses to start. Two halves of one spec then disagree. The drift gate previously captured the tests' default literal. It now reads only the dev-seed hint, so this `localhost` literal (which also differs from the `127.0.0.1` everywhere else) is outside every gate.
**Fix:** Make `supabaseUrl()` throw naming `SUPABASE_URL`, as the admin client does, and update its TSDoc. Alternatively, keep the fallback and add this file to the drift gate. Either way, remove the false "the tests' admin client uses" clause.

### WR-05: The intro gate masks a stale `constituenciesSelectable` derived that `VoterNav` still reads ungated

**File:** `apps/frontend/src/routes/(voters)/intro/+page.svelte:42` (related: `apps/frontend/src/lib/dynamic-components/navigation/voter/VoterNav.svelte:57-60`, `apps/frontend/src/lib/contexts/voter/voterContext.svelte.ts:126-130`)
**Issue:** `deferred-items.md` records the measurement: after a document load, `voterCtx.constituenciesSelectable` never turned true even though the data root had filled. This is a reactivity defect of the kind § Context Destructuring Rule warns about: `dataRoot` is identity-stable, and a derived can miss the `#version` bump. Gating the list on `dataRoot.elections.length > 0` delays the first read so that the derived is computed after the data. That fixes the intro page by ordering, not by tracking. `VoterNav` (and the results page) read the same two derived values with no gate, so the step menu can still show the empty data root's steps after a document load. The comment at line 41 also gives a reason (the server render has no elections) that does not explain why the derived stayed stale on the client.
**Fix:** Diagnose why `#constituenciesSelectable` / `#electionsSelectable` fail to re-run on the data root's version bump, and make them read a tracked version, for example `this.#dataRoot.elections` through an accessor that reads `#version`. Then drop the gate, or keep it with an accurate comment. Add the `VoterNav` document-load case to the E2E project.

## Info

### IN-01: Two JSDoc lines in the spec header lack the ` * ` prefix

**File:** `tests/tests/specs/contestant/invitation-landing.spec.ts:31-32`
**Issue:** These lines start with `- `, unlike the surrounding ` * - ` lines, so they render outside the list in the header block.
**Fix:** Prefix both with ` * `.

### IN-02: `configuredMailTransport` validates through a roundabout mapping and discards the result

**File:** `apps/supabase/supabase/functions/account-access/index.ts:428-436`
**Issue:** The function maps `smtpEnv()` into a `Record`, calls `requireSmtpEnv` through a reader over that record, and throws away the returned values. `sendMail` then reads the environment again. The check and the use can drift: `sender` here, `SMTP_FROM` there.
**Fix:** Have `requireSmtpEnv` take the `SmtpEnv` shape, or have `mailer.ts` expose a `requireSmtpTransport()` that both the pre-check and `sendMail` use.

### IN-03: The expired-session case's cookie-name check would miss a chunked session cookie

**File:** `tests/tests/specs/voter/cold-entry-dataroot.spec.ts:221-225`
**Issue:** `value.split('=')[0]` yields `sb-…-auth-token.0` when `@supabase/ssr` chunks the refreshed session. The case writes chunked cookies itself above 3180 characters, so `toContain(sessionCookieName())` would fail on a larger session (more user metadata). The case's own non-vacuity check would then go red for a reason unrelated to the fix.
**Fix:** Match `name === base || name.startsWith(`${base}.`)`.

### IN-04: The unit test's single-submit-button assertion cannot see the `<noscript>` button

**File:** `apps/frontend/src/routes/auth/confirm/page.svelte.test.ts:109-115`
**Issue:** The client template never contains `<noscript>` children, so `querySelectorAll('button[type="submit"]').toHaveLength(1)` holds whatever the noscript block contains. It reads as covering the no-JS markup but asserts nothing about it. That coverage comes from the E2E case alone.
**Fix:** Drop the assertion, or add a server-render test (`svelte/server` `render`) that checks the `<noscript>` holds exactly one submit tied to the form.


## Fixes (2026-12-14)

Seven of the nine findings are fixed, one commit each. WR-02 and WR-05 are not fixed: the reviewer's evidence and suggested fix are appended, dated, to their pending todos (`6d167643a`).

| Finding | Commit | What changed |
|---|---|---|
| WR-01 | `f4c544358` | Continue is never disabled, and the `<noscript>` twin is gone. `routes/auth/confirm/earlySubmitGuard.ts` is a script the server writes into the page head. Until the form is marked `data-hydrated` (onMount), it cancels the browser's own post of the form, so an early press spends nothing. It stops cancelling once a script or module preload has failed or a rejection has gone unhandled, which is how SvelteKit's boot ends when the bundle fails to load or hydrate. Without JS it never runs, and the native post goes through. New E2E case `when the page scripts fail to load, Continue posts the form itself and signs in` (every script request aborted): red at the pre-fix tree (`252-fix-wr01-red`, the button stayed disabled), green after. The early-press and no-JS cases stay green. There are 7 unit cases for the guard. |
| WR-02 | not fixed | Appended to `todos/pending/2026-12-14-expired-session-refresh-lost-after-response.md` (needs_decision: yes). |
| WR-03 | `bcd1f6073` | An unformattable override is logged at warn once per locale, key and template (a module-level memo that `clearOverrides()` leaves alone, because the root load clears overrides on every request). The unit case was red first (4 warns, then 1). |
| WR-04 | `920e9ce4f` | `tests/tests/utils/supabaseUrl.ts` throws, naming `SUPABASE_URL`, with the admin client's hint, and its TSDoc is corrected. The hint is in the `localSupabaseUrl.test.ts` drift gate. `accountAccessClient.ts` now reads the URL per call, not at module load. There is a unit test. The suite gets the variable from the root `.env` through `playwright.config.ts`'s dotenv, and the targeted runs below are green. |
| WR-05 | not fixed | Appended to `todos/pending/2026-12-14-voter-context-selectable-flags-stale-after-document-load.md`. |
| IN-01 | `5841b8479` | The two header lines are prefixed with ` * `. |
| IN-02 | `9fa15cae4` | `mailer.ts` exports `requireSmtpTransport()`, which returns the transport options and the sender. `sendMail` sends with it, and `configuredMailTransport()` calls it, so the check and the send read the same values. `requireSmtpEnv` (no other caller) and its tests are removed, and `flowConformance.test.ts` follows the sender through it. |
| IN-03 | `6009b7d66` | The expired-session case accepts `<name>` or `<name>.<n>` chunks. |
| IN-04 | `6c7843f9c` | The vacuous assertion is dropped. After WR-01 there is no `<noscript>` markup left to assert. |

**Gates after the last code commit:** frontend `check` 0/0. Frontend `test:unit`: 456 files, 12223 passed, 33 skipped. `yarn test:unit:tests` 584 passed. dev-seed 1362 passed. Edge-function vitest 1793 passed, and `deno check` is clean. `yarn lint:check`, `yarn format:check` and `yarn typecheck:tests` are clean.

**Targeted E2E after the last code commit (deltas against `252-final-2`):**

| Run dir | Result | Delta |
|---|---|---|
| 252-fix-contestant-identity-provider-matrix (119 projects) | 903/903, restore ok | 0 in all 119, titles identical |
| 252-fix-invitation-landing | 13/13 | +1: `a mailed link on the confirm page > when the page scripts fail to load, Continue posts the form itself and signs in` |
| 252-fix-invitation-contract | 18/18 | 0 |
| 252-fix-cold-entry-dataroot | 7/7 | 0 (the IN-03 case keeps its title) |
| 252-fix-cold-entry-dataroot-contestant | 5/5 | 0 |
| 252-fix-a11y-smoke | 28/28 | 0 |
| 252-fix-bank-auth | 16/16 | 0 |
| 252-fix-storage-cleanup | 3/3 | 0 |
| 252-fix-auth-service-contract | 2/2 | 0 |

Every run has wrapper exit 0, no void marker and an ok restore. For the next full run, the summed delta is +1 in invitation-landing.

---

_Reviewed: 2026-12-14_
_Reviewer: Claude (gsd-code-reviewer)_
_Depth: standard_
