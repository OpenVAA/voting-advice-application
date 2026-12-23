---
phase: 272-central-bank-id-callback-and-multi-host-probes
plan: 04
subsystem: tests (mock OIDC issuer)
tags: [oidc, mock-issuer, redirect-uri, e2e-harness, INFRA-04]
requires: []
provides:
  - "createMockOidcIssuer({ redirectUris }) — opt-in registered redirect URI list, exact comparison"
  - "parseRedirectUris(value) — MOCK_OIDC_REDIRECT_URIS comma list -> trimmed non-empty entries | undefined"
  - "mockOidcIssuerEntry reads MOCK_OIDC_REDIRECT_URIS"
affects: [272-05 (sets the variable in the host-mode wrapper), 272-07 (browser proof), 272-16 (full run)]
tech-stack:
  added: []
  patterns: ["opt-in strictness in a test double, default behaviour untouched"]
key-files:
  created: []
  modified:
    - tests/tests/support/mockOidcIssuer.ts
    - tests/tests/support/mockOidcIssuerEntry.ts
    - tests/tests/utils/mockOidcIssuer.test.ts
decisions:
  - "A random code refused for its redirect_uri is spent all the same (the existing single-use rule deletes the code on any exchange attempt)"
  - "The fixed code `test-code` (not single-use) remembers every redirect_uri it was issued for; with a list, an exchange posting any other or none is refused"
  - "With a list, a missing redirect_uri at the token endpoint counts as a mismatch (invalid_grant)"
  - "The list parser lives in mockOidcIssuer.ts so it is unit-testable; the entry only calls it (the entry starts a server on import)"
metrics:
  duration: ~15 min
  completed: 2026-12-20
  tasks: 1
  files: 3
---

# Phase 272 Plan 04: Registered redirect URIs in the mock issuer Summary

The mock OIDC issuer can now be held to an exact registered redirect URI list (`MOCK_OIDC_REDIRECT_URIS`), refusing unregistered URIs at authorize (400 `invalid_request`, no redirect) and mismatched exchanges at the token endpoint (400 `invalid_grant`), while every default run is unchanged.

## What was built

- `MockOidcIssuerOptions.redirectUris?: ReadonlyArray<string>`. With it:
  - `/oauth2/authorize` answers 400 `{ error: 'invalid_request' }` to a JAR whose `redirect_uri` is not exactly one of the list (trailing slash, other port, the tenant's own callback all refused).
  - each issued random code remembers its `redirect_uri`; the token endpoint refuses (`invalid_grant`) a posted `redirect_uri` that differs or is absent. The refused code is spent (single-use rule unchanged).
  - the fixed code remembers the set of URIs it was issued for and is refused for any other.
- `parseRedirectUris()`; the entry passes `parseRedirectUris(process.env.MOCK_OIDC_REDIRECT_URIS)`.
- Header doc of the mock: the list's purpose (a provider registering URIs exactly, as Idura does), opt-in, set by the host-mode run.

## Verification

- RED: `yarn test:unit:tests mockOidcIssuer` before the implementation: 5 failed, 17 passed (authorize 400, mismatch invalid_grant + spent code, fixed-code refusal, two parser cases). The "exchanges with the issued redirect_uri" and the two "without a list" cases passed already, as expected (they pin unchanged behaviour).
- GREEN: 22/22 mock tests; every existing case unchanged.
- `yarn typecheck:tests` exit 0; `yarn eslint tests/tests/support tests/tests/utils` exit 0; prettier clean.
- `yarn test:unit` exit 0 (27/27 turbo tasks; tests 639 + 1079 passed).
- `grep -n MOCK_OIDC_REDIRECT_URIS tests/tests/support/mockOidcIssuerEntry.ts` finds the read.

## E2E

No E2E run in this plan (per plan: 272-05 sets the variable, 272-07 proves it in a browser). The projects whose run is deferred to 272-16 because they import the changed mock: `bank-auth`, `contestant-identity-provider`, `contestant-identity-provider-matrix`. Test-count deltas: none (no spec changed); title pins unchanged.

## Deviations from Plan

None - plan executed exactly as written. (Single commit with the plan's `test(272-04)` message carries tests and implementation; the red run is recorded above rather than as a separate commit.)

## Known Stubs

None.

## Self-Check: PASSED

- tests/tests/support/mockOidcIssuer.ts, mockOidcIssuerEntry.ts, tests/tests/utils/mockOidcIssuer.test.ts: FOUND
- commit 89ddbd580: FOUND
