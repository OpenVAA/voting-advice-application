---
phase: 256-operator-rulings-follow-ups
plan: 04
subsystem: frontend embedding (spike, no product change)
tags: [spike, embedding, iframe, cookies, storage-partitioning, csp]
requires:
  - phase: 256
    plan: 03
    provides: "the previous plan of the sequential phase (D-07); the spike runs last before the close so that its dev server does not overlap a targeted run"
provides:
  - "256-SPIKE-EMBEDDING.md: Chromium measurements M1-M5 in two cookie modes with controls, documented Firefox and Safari rows (not measured), the operator's measurement list, options and a recommendation"
  - "the embedding todo's ## Spike findings section; the todo stays needs_decision: yes with resolves_phase: null"
affects: [256-05]
tech-stack:
  added: []
  patterns:
    - "Playwright disables Chromium's ThirdPartyStoragePartitioning by default; an embedding measurement or E2E drops that switch (ignoreDefaultArgs) and passes the rest of the list"
key-files:
  created:
    - .planning/workstreams/test-speed-debt/phases/256-operator-rulings-follow-ups/256-SPIKE-EMBEDDING.md
  modified:
    - .planning/todos/pending/2026-11-28-voter-app-embeddable.md
key-decisions:
  - "Storage partitioning measured at the browser's default: Playwright's default switch that disables ThirdPartyStoragePartitioning was dropped. A control run with Playwright's defaults is kept, and it showed the answers unpartitioned"
  - "Blocked mode = --test-third-party-cookie-phaseout, confirmed by its own control (SameSite=None; Secure not stored in the iframe, CDP reason ThirdPartyPhaseout)"
  - "Real session-cookie attributes read off a first-party sign-in of the seeded candidate@openvaa.test. The 12 sessions, the 13 audit entries and the user-row changes it made were reverted, and the md5 snapshot of the public, auth and storage schemas equals the pre-spike one"
  - "The recommendation is advice only (D-06): iframe for the Voter App, frame-ancestors from an embedder-origin setting, framing refused on /contestant, /admin and /auth"
requirements-completed: [SC-4, SC-6]
e2e_test_delta: 0
metrics:
  duration: "about 45 min"
  completed: 2026-12-15
---

# Phase 256 Plan 04: The embedding spike Summary

**In full Chromium 158, both with third-party cookies allowed and with them blocked, the Voter App works inside a cross-site iframe and needs no cookie. Its answers live in localStorage, partitioned per embedding site: they are kept across a reload of the embedder, and neither the standalone app nor a second embedder sees them. The Lax Supabase session cookie is rejected in the iframe, so sign-in inside an embed fails in both modes. Only a `Partitioned` (CHIPS) cookie survives blocking. A `frame-ancestors` allowlist admits the listed embedder, refuses the unlisted one, and leaves the top-level app and the confirm page's inline guard alone. Firefox and Safari are documented, not measured. The recommendation (iframe, voter routes only) is advice; the todo stays `needs_decision: yes`.**

## Tasks

| Task | Name | Commit | Files |
|------|------|--------|-------|
| 1 | The Chromium harness and its measurements | (scratchpad only, no commit, per the plan) | `/tmp/claude-0/s/265529498115/scratchpad/256-04/` |
| 2 | Documented Firefox and Safari policies, the spike note, the todo | see the docs commit | `256-SPIKE-EMBEDDING.md`, the todo, this SUMMARY |

## Task 1

**Result files.** All are in `/tmp/claude-0/s/265529498115/scratchpad/256-04/`:

- `m1-default.json` … `m5-blocked.json` (ten files)
- `control-http-loopback.json`, `control-csrf.json` and `control-first-party-{default,blocked}.json`
- `control-playwright-storage-partitioning.json`, with the raw run in `playwright-default-args-run/`
- `environment.json`

The plan's verify command passes.

**Binary.** Full Chromium (Chrome for Testing build) `158.0.8127.88`, in new headless mode. It runs from `/opt/pw-browsers/chromium-1243/real/chrome-linux64/chrome` behind the `chrome-linux64/chrome` wrapper. It is not the headless shell.

**Measured matrix (Chromium default / 3PC blocked):**

- **M1:** no `X-Frame-Options` or CSP is sent, and both embedders frame the app (default and blocked).
- **M2:**
  - Two answers in A's iframe are kept across A's reload.
  - Top-level shows 0 answers, and embedder B shows 0 answers.
  - `hasStorageAccess()` is `true` in default and `false` in blocked.
  - `requestStorageAccess()` after a click is granted in default and rejected with `NotAllowedError` in blocked.
- **M3:**
  - The voter journey wrote no cookie in the iframe: no `Set-Cookie` across 885 app responses.
  - The app's own `document.cookie` strings are all rejected in the iframe (default and blocked) and accepted top-level. These are the locale cookie (no SameSite), `logout-pending`/`logout-deadline` (Lax, Secure) and the `@supabase/ssr` browser write (Lax).
- **M4:**
  - Lax: rejected in default (`SchemefulSameSiteLax`) and in blocked (`UserPreferences`).
  - `None; Secure`: stored unpartitioned in default, and sent top-level and in B. Rejected in blocked (`ThirdPartyPhaseout`).
  - `Partitioned`: stored with `partitionKey` `https://localhost` in both modes, sent only in A's iframe.
  - A real sign-in in the iframe: POST 303 with `Set-Cookie: sb-127-auth-token=…; SameSite=Lax`, the cookie blocked, and `/contestant` leads back to login, so no session in either mode. The first-party control held the session.
- **M5:** with `frame-ancestors https://localhost:8444`:
  - A frames the app, and B is refused with the console CSP message.
  - Top-level is unaffected.
  - `/auth/confirm`'s guard cancels an unhydrated guarded submit; the controls (unguarded form, page without guard) are not cancelled. No CSP violation was logged. Both modes give the same results.

**Controls:**

- **HTTP loopback:** both `127.0.0.1` and `localhost` stored a `Secure` cookie over plain HTTP, so neither needed the HTTPS proxy. It was built anyway, for one scheme across the three sites.
- **Mixed content:** none. Over the journey there were 7 API responses, all 200.
- **CSRF:** no POST was answered 403. `vite dev` skips SvelteKit's origin check (a recorded limitation), and the iframe POST carried the app's own `Origin`.

**Stack.** `openvaa-stack-up` and `clean-raw.sh` ran first. Nothing was seeded: the default project already had its seed election. Three things were started, and each was stopped by its pid or group:

- `yarn dev` (process group 24244)
- the harness servers (`node servers.mjs`)
- every Chromium instance, closed by its script

The database is back to its pre-spike snapshot, and `git status` shows no product change.

## E2E

**No run.** `e2e_test_delta: 0`. The spike changes no product file, and no route, helper, spec or fixture of the gate (D-09, D-21). The plan's output section names this no-run reason. The running expectation for `256-final` stays at 1034 + Σ of the 256-01..04 deltas = 1034.

## Deviations from Plan

**1. [Rule 1 - Bug] Storage partitioning re-enabled in the harness.** Found during Task 1, M2. The first full run showed the iframe's answers visible top-level and in embedder B. The cause is that Playwright 1.63 adds `ThirdPartyStoragePartitioning` to its default `--disable-features`. The harness now drops that default switch and passes the same list without it. The first run is kept as a control (`control-playwright-storage-partitioning.json`, `playwright-default-args-run/`), and the note states the caveat for any future embedding E2E.

**2. [Rule 3 - Blocking] The proxy also rewrites `Location` and the bodies.** Found during Task 1, M2. The plan named only the `Origin`/`Referer` rewrite. The dev server derives `http://<Host>` for itself, so SSR wrote absolute `http://127.0.0.1:8443/…` hrefs and redirect `Location`s. A click before hydration then left the TLS origin (`ERR_EMPTY_RESPONSE`). The proxy now rewrites `http://<host>` to `https://<host>` in `Location` and in `text/html`/`application/json` bodies, which is what a TLS terminator in front of a production server achieves.

**3. [Rule 3 - Blocking] The CSRF control cannot show a 403 under `vite dev`.** SvelteKit 3.4.0 skips the origin check in dev, so the control records that no POST was 403, which is what the plan asks. It records the limitation as the plan allows, and reads the production-relevant fact (the iframe POST's `Origin` is the app's own) off the proxy log. No result depends on a refusal.

**4. [Documentation access] Firefox, Safari and Chrome policy pages could not be fetched.** The plan said WebFetch. This agent has no WebFetch, the network allowlist refused `developer.mozilla.org`, and GitHub access to `mdn/content` is not enabled. `@mdn/browser-compat-data` 8.1.13 was fetched from the npm registry (sha1 verified) and gives the version rows. The SvelteKit `embedded`/`csp` text was read from the repo's `node_modules`. Every other URL is cited as "cited, not fetched (2026-12-15)", and the operator's measurement list is the check.

**5. Real sign-ins against the shared stack.** The plan allowed a test login "if available in the seeded data". The seeded `candidate@openvaa.test` from `seed.sql` was used: one first-party and one iframe sign-in per mode, across three harness iterations. The state was restored by hand:

- the 12 created sessions deleted, which cascades their refresh tokens and AMR claims;
- the 13 audit entries deleted;
- the user's `raw_user_meta_data` (`preferred_locale` written by the sign-in), `last_sign_in_at` and `updated_at` reset.

An md5 snapshot of every row in `public`, `auth` and `storage` equals the pre-spike one.

## Known Stubs

None. No code was added to the repository.

## Threat Flags

None. The harness was loopback only. The key and certificate stayed in the scratchpad (T-256-08). The stack was restored (T-256-09). No proxy variable was set and `/root/.ccr` was not touched (T-256-10).

## Open

- **Firefox and Safari** are not measured. The operator's list is in note § 8.
- **Production build:** a run against it was not made. The note gives the reasons it would not change an outcome.
- **Locale fallback, auto-height and the voter's path out:** the effect of the dropped locale cookie, `postMessage` auto-height, and how answers could move from an embed to the standalone app are open questions in note § 9.

## Self-Check: PASSED

- FOUND: `256-SPIKE-EMBEDDING.md`, `256-04-SUMMARY.md`, and the todo's `## Spike findings (phase 256, 2026-12-15)`
- FOUND: the ten `m<N>-<mode>.json` files, `control-http-loopback.json`, `control-csrf.json` and `environment.json` in the scratchpad (the Task 1 verify command passes)
- The Task 2 verify command passes, and `git status --porcelain -- apps packages tests infra` is empty
