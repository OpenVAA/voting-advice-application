---
phase: quick-261204-i87
verified: 2026-12-04T00:00:00Z
status: passed
score: 6/6 must-haves verified
covered_files:
  - .planning/workstreams/deployment/quick/261204-i87-i3-sweep-decision-operator-chose-any-https-origin-let-infra/261204-i87-PLAN.md
  - .planning/workstreams/deployment/quick/261204-i87-i3-sweep-decision-operator-chose-any-https-origin-let-infra/261204-i87-SUMMARY.md
  - infra/README.md
  - infra/scripts/load-check.sh
  - infra/scripts/load-check.test.ts
  - infra/scripts/load-check/README.md
  - infra/scripts/relay-refusals.sh
  - infra/scripts/relay-refusals.test.ts
  - scripts/lib/https-origin.sh
covered_digest: "v4:sha256:23d1658fa1f3d269201b5dee2e2db7bc584d6f358f6929781ec91d19a18bf27d"
behavior_unverified: 0
---

# Quick 261204-i87 Verification

**Goal:** let load-check.sh and relay-refusals.sh accept any https origin behind `--confirm-target`, reject non-https, update headers, tests and README.

| # | Truth | Status | Evidence |
|---|-------|--------|----------|
| 1 | relay-refusals.sh accepts any https origin only with an identical `--confirm-target`; flag is new | VERIFIED | `main()` parses `--confirm-target`; https branch requires non-empty equal value, then `BASE_URL="$origin"`. Self-test cases `https-origin-with-confirm-target-is-sent`, `-without-confirm-target-is-a-usage-error`, `confirm-target-that-differs-is-a-usage-error` PASS. |
| 2 | load-check.sh accepts https origin behind existing rule; trailing `/` dropped before journey check and k6 `BASE_URL` | VERIFIED | `check_arguments` sets `BASE_URL="$origin"` before journey check (line 173) and `docker -e BASE_URL` (line 192). Self-test `https-origin-reaches-k6-without-trailing-slash` PASS. |
| 3 | Exit 2 before any request for unconfirmed or differing https, non-https non-local, malformed https | VERIFIED | Ran `https_origin` under bash: uppercase host, trailing dot, user info, path, query, fragment, space, newline, leading `-`, port 0, 443, 65536, leading-zero port, `[::1]`, `http://` all refused; ports 1 and 65535 and `127.0.0.1:9` accepted. Local forms unchanged in both scripts. Vitest malformed tables (20 and 21 rows) pass. |
| 4 | One rule `https_origin` in `scripts/lib/https-origin.sh`, sourced by both; no staging origin in code | VERIFIED | Both scripts source it; `grep staging.openvaa.org` hits only the header usage examples. `STAGING_URL` removed. BASH_REMATCH indices (1 origin, 2 host, 7 port) checked by running. |
| 5 | Headers, two README rows and load-check method README describe the rule, no history | VERIFIED | Diff read: README table changes exactly 2 rows (2/2 lines); headers and method README rewritten in present tense. |
| 6 | Self-tests and infra unit tests pass; no request to a non-loopback host | VERIFIED | Ran `relay-refusals.sh --self-test` (cases=25 failed=0) and `load-check.sh --self-test` (cases=28 failed=0); `yarn test:unit:infra relay-refusals load-check`: 2 files, 87 tests passed. Self-test https acceptance case targets `https://127.0.0.1:<closed port>` with proxy vars unset; refusals exit before curl. Neither script was aimed at a remote host. |

## Anti-patterns

None found in the changed files (no debt markers, no stubs). Working tree outside `.planning/` is clean.

## Notes

- shellcheck was not run (not installed, as the summary says).
- Summary reports an extra fourth commit (7349bf3d4) tightening the `needs --confirm-target` assertion; confirmed present and harmless.
- The first manual run of `https_origin` under zsh printed nothing because it needs bash (`BASH_REMATCH`); both scripts run under bash, so this is not a defect.

## Human verification

None.
