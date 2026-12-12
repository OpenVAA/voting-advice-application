---
phase: 207-portrait-caching-and-election-scale-load
plan: 06
subsystem: load-check
tags: [PERF-04, LOAD-05, k6, load-check, egress]
requires:
  - "207-01: the render-endpoint thumbnail query width=100&height=100&resize=cover"
provides:
  - "infra/scripts/load-check/common.sh: K6_IMAGE, STAGING_URL, STAGING_SUPABASE_REF, LOCAL_BASE_RE, check_base_and_target, KEY_CHECK_JS (sourced by load-check.sh; plan 07's candidate wrapper sources it too)"
  - "load-check.sh: --add-host host.docker.internal:host-gateway, --no-relay (RELAY=off), STAGING_SUPABASE_REF passed to k6, the per-base Supabase origin rule"
  - "figure.mjs: bytesPerJourney(summary); bytes_received_per_journey and storage_bytes_per_journey lines"
  - "voter-journey.js: storage_bytes counter, RELAY switch, per-base Supabase origin, load_check.relay"
  - "staging-journey.json: 50 render URLs, no /object/public/"
affects: [207-07, 207-08, 207-09]
tech-stack:
  added: []
  patterns:
    - "a sourced common.sh for the pieces several load-check wrappers share (image pin, target rule, key check)"
key-files:
  created:
    - infra/scripts/load-check/common.sh
    - .planning/workstreams/contestant-production/phases/207-portrait-caching-and-election-scale-load/evidence/207-06-local-voter-smoke.md
  modified:
    - infra/scripts/load-check.sh
    - infra/scripts/load-check/voter-journey.js
    - infra/scripts/load-check/figure.mjs
    - infra/scripts/load-check/staging-journey.json
    - infra/scripts/load-check/README.md
    - infra/scripts/load-check.test.ts
decisions:
  - "207-06: the shared load-check pieces live in infra/scripts/load-check/common.sh (sourced), not in a mode of load-check.sh"
  - "207-06: staging-journey.json is rewritten in place to render URLs (?width=100&height=100&resize=cover); 188-18 figures stay in their evidence; session 1 re-records the journey from the deployed build as the authoritative check; k6 sends no Accept: image/webp, so it measures the JPEG upper bound"
  - "207-06: the only Supabase origin is https://cofbsatfrdysyphajsky.supabase.co (STAGING_SUPABASE_REF, tested equal to the staging tfvars project_ref) for the staging base and the literal http://host.docker.internal:54321 for a local base"
  - "207-06: --no-relay drops the relay threshold in k6 but leaves figure.mjs's met rule unchanged, so a no-relay run prints relay_p95_ms=none, met=no and figure 0, and is read for its egress lines alone"
metrics:
  duration: "about 25 min"
  completed: 2026-12-06
  tasks: 3
  files: 8
---

# Phase 207 Plan 06: Voter load harness on Linux Docker, egress per journey and one shared source Summary

The voter load harness now shares its pinned k6 image, staging URL, staging Supabase ref, target rule and key check through one sourced file, `infra/scripts/load-check/common.sh`; runs locally on a Linux Docker (`--add-host host.docker.internal:host-gateway`, local Supabase `http://host.docker.internal:54321` admitted for a local base only); can skip the relay (`--no-relay`); and prints `bytes_received_per_journey` (188-18 method, `data_received` / `iterations`) and `storage_bytes_per_journey` (a `storage_bytes` counter of `Content-Length` on `/storage/v1/` responses). The committed `staging-journey.json` asks its 50 portraits as 100×100 renditions.

## Decisions recorded (from the plan)

- Shared pieces in `infra/scripts/load-check/common.sh` (sourced), not a mode of `load-check.sh`.
- `staging-journey.json` rewritten in place: `/storage/v1/object/public/public-assets/<p>` → `/storage/v1/render/image/public/public-assets/<p>?width=100&height=100&resize=cover`. The 188-18 figures stay in their evidence file. Session 1 re-records the journey from the deployed build as the authoritative check. k6 sends no `Accept: image/webp`, so it measures the JPEG upper bound.
- Local Supabase origin: the single literal `http://host.docker.internal:54321`. Staging Supabase origin: `https://${STAGING_SUPABASE_REF}.supabase.co`, `STAGING_SUPABASE_REF=cofbsatfrdysyphajsky`, asserted equal to `project_ref` in `infra/envs/staging/supabase/terraform.tfvars` by a vitest case.

## Tasks

| Task | Commits | What |
|---|---|---|
| 1 | `dbac91b47` (red), `ec1d76a77` (green) | `common.sh` (K6_IMAGE, STAGING_URL, STAGING_SUPABASE_REF, LOCAL_BASE_RE, `check_base_and_target`, KEY_CHECK_JS); `load-check.sh` sources it; `JOURNEY_CHECK_JS` takes `baseIsLocal` and the staging ref; `--add-host`; `-e RELAY`, `-e STAGING_SUPABASE_REF`; `--no-relay`; header updated. 9 new self-test cases. |
| 2 | `db5aaba41` (red), `bf653071e` (green) | `figure.mjs` `bytesPerJourney` + two lines; `voter-journey.js` RELAY switch (post and threshold), `storage_bytes` Counter, per-base Supabase origin, `load_check.relay`; `staging-journey.json` rewritten. |
| 3 | `41bfe1a5f` | README (Linux `--host 0.0.0.0`, `--no-relay`, the per-base Supabase host, `common.sh`, the renditions journey, the egress lines); evidence of the local smoke. |
| — | `f29faeac4` | comment-hygiene fix: one header line of `voter-journey.js` joined (forced-line-break rule). |

### The journey rewrite (one-off, not committed)

```js
import { readFileSync, writeFileSync } from 'node:fs';
const file = process.argv[2];
const journey = JSON.parse(readFileSync(file, 'utf8'));
const from = '/storage/v1/object/public/public-assets/';
const to = '/storage/v1/render/image/public/public-assets/';
let changed = 0;
for (const entry of journey.requests) {
  const url = new URL(entry.url);
  if (!url.pathname.startsWith(from)) continue;
  if (url.search !== '') throw new Error(`unexpected query on ${entry.url}`);
  entry.url = `${url.origin}${to}${url.pathname.slice(from.length)}?width=100&height=100&resize=cover`;
  changed++;
}
writeFileSync(file, `${JSON.stringify(journey, null, 2)}\n`);
console.log(`rewritten=${changed}`);
```

Before the rewrite the file was byte-identical to `JSON.stringify(parsed, null, 2) + "\n"` (checked), so only the 50 URL lines changed (`50 insertions, 50 deletions`); output `rewritten=50`.

## Red runs

Task 1, `bash infra/scripts/load-check.sh --self-test` at `dbac91b47` (exit 1, `cases=34 failed=12`):

```
self_test data-request-without-key-is-refused FAIL
self_test local-supabase-origin-refused-for-staging-base FAIL
self_test staging-other-supabase-ref-refused FAIL
self_test no-relay-passed-to-k6 FAIL
self_test valid-run-calls-docker FAIL
self_test local-supabase-origin-admitted-for-local-base FAIL
self_test add-host-passed-to-docker FAIL
self_test relay-on-by-default FAIL
self_test staging-supabase-ref-passed-to-k6 FAIL
self_test valid-run-uses-pinned-image FAIL
self_test valid-run-names-key-without-value FAIL
self_test valid-run-prints-exit-and-figure FAIL
```

and vitest `3 failed | 36 passed (39)` (the self-test list, `K6_IMAGE` only in `common.sh`, the ref pin). The existing `data-request-without-key` and `valid-run-*` cases are red because their data fixture now asks the local Supabase origin, which the old wrapper refused; `local-other-port-refused` and `staging-pinned-supabase-ref-admitted` passed already and stay as guards: the old wrapper refused any `http:` Supabase origin, and admitted any `*.supabase.co` host for staging (the pin itself is red through `staging-other-supabase-ref-refused` and `staging-supabase-ref-passed-to-k6`).

Task 2, `yarn vitest run --config infra/vitest.config.ts infra/scripts/load-check.test.ts` at `db5aaba41` (exit 1, `10 failed | 36 passed (46)`):

```
× gives the rate of the highest step that met every threshold
× fails a step that dropped a journey, and reads an absent dropped count as none dropped
× gives the bytes received per journey, data_received over iterations, rounded
× gives the Storage bytes per journey from the storage_bytes counter
× gives none per journey without iterations, whatever was received
× accepts asset requests on the base origin and posts a relay batch after page requests only
× posts relay batches unless RELAY is off, and records the switch in its summary
× counts the Content-Length of the Storage responses in a storage_bytes counter, logging nothing
× admits the local Supabase origin for a local base only, and the pinned staging ref otherwise
× the staging journey asks the 50 portraits as 100x100 renditions, and no original
```

## Checks

| Check | Result |
|---|---|
| `infra/scripts/load-check.sh --self-test` | exit 0, `cases=34 failed=0` (25 existing + 9 new) |
| `yarn vitest run --config infra/vitest.config.ts infra/scripts/load-check.test.ts` | 46/46 |
| `yarn test:unit:infra` | exit 0, 28 files, 945 tests |
| `yarn assert:comment-hygiene` | 0 violations (after `f29faeac4`) |
| `TURBO_ENV_MODE=loose yarn lint:check` | exit 0 |
| prettier on `infra/scripts/load-check/` and the test | clean |
| JOURNEY_CHECK_JS on the committed journeys | staging (base staging, pinned ref) exit 0; local exit 0 |
| `k6 inspect` (`--network none`) of `staging-journey.json` | pinned ref exit 0; `RELAY=off` drops the relay threshold; another ref refused in k6 |
| Acceptance greps | `^K6_IMAGE=` common.sh 1 / load-check.sh 0; `add-host host.docker.internal:host-gateway` 1; `host.docker.internal:54321` 3; `STAGING_SUPABASE_REF="cofbsatfrdysyphajsky"` 1; `storage_bytes` 2; `__ENV.RELAY` 1; `console.log` 0; `/object/public/` 0; `/render/image/public/public-assets/` 50; README `0.0.0.0` 2, `--no-relay` 3, `bytes_received_per_journey` 2 |

## Local smoke (Task 3)

Under `flock -o "$HOME/.openvaa-e2e-v2.lock"`, after `openvaa-stack-up`, a dev server on `--host 0.0.0.0:5275`, then `load-check.sh --base-url http://host.docker.internal:5275 --journey infra/scripts/load-check/local-journey.json --steps 1 --step-seconds 30 --max-rate 5 --no-relay --out <scratch>/voter-smoke`:

```
k6_exit=99
step=1 rate_per_min=1 page_p95_ms=2992.6 relay_p95_ms=none error_rate=0.0000 dropped=0 met=no
figure_journeys_per_minute=0
figure_step=none
bytes_received_per_journey=247920
storage_bytes_per_journey=none
```

k6 reached the host's dev server from a Linux Docker; 2 requests, 0 failures, no relay post. 99 is the cold dev server's first compile crossing the page threshold. Dev server stopped (`curl` exit 7). Full record: `evidence/207-06-local-voter-smoke.md`.

## E2E

No served change: `infra/scripts/load-check/` is driven by no E2E project (phase convention, E2E budget). No run. Project test-count deltas against `209-full-2` (973) + phase 206 deltas (1016): **+0 everywhere**, no title changes. Cumulative phase 207 so far: 207-01 +0, 207-06 +0.

## Deviations from Plan

1. **[Rule 3 - Blocking] `load-check.sh` was not executable** (mode 100644, the only non-executable script in `infra/scripts/`), so the plan's verify command `infra/scripts/load-check.sh --self-test` failed with "Permission denied". Made it 100755 in `ec1d76a77`.
2. **Old refusal messages kept by checking the admitted origin after the loop.** In `JOURNEY_CHECK_JS` a request counts as Supabase when it is any `https://<ref>.supabase.co` or exactly `http://host.docker.internal:54321`; the "more than one Supabase host" refusal runs first, then a new refusal names the origin and the one admitted for the base ("... is the only Supabase host admitted for this base"). This keeps every existing message and exit code (`second-supabase-host-is-refused` still reaches its own message) while the per-base rule holds. Any other local port is refused as "neither the base host nor a Supabase host".
3. **The self-test's data fixture now asks the local Supabase origin** (`data.json`, used by the valid run and the key-refusal cases), since a local base no longer admits a `*.supabase.co` host. No case removed.
4. **Extra self-test cases beyond the plan's six:** `staging-pinned-supabase-ref-admitted`, `staging-supabase-ref-passed-to-k6`, `relay-on-by-default` (9 new in all).
5. **`--no-relay` also drops the relay threshold in k6** (no samples would otherwise sit under a threshold); `figure.mjs`'s met rule is unchanged as the plan requires, so a no-relay run's figure is 0 by construction. Documented in the wrapper header and the README.
6. **`voter-journey.js` pins the origin instead of the host shape:** the `SUPABASE_HOST` regex is gone; a data request must equal `SUPABASE_ORIGIN` (local or `https://<STAGING_SUPABASE_REF>.supabase.co`), and a non-local base without a well-formed `STAGING_SUPABASE_REF` fails in the init context.
7. **`k6 inspect` needs `--include-system-env-vars`** (docker `-e` values are not in `__ENV` for `inspect` otherwise); `run` was unaffected. Only used for evidence.
8. **Comment-hygiene fix commit** `f29faeac4` (a wrapped header line).

## Operator decisions

None; no entry in `207-OPERATOR-DECISIONS.md`.

## Notes for later plans

- **207-07 (candidate wrapper):** source `infra/scripts/load-check/common.sh` after `scripts/lib/cli.sh` and `scripts/lib/self-test.sh`; set `BASE_URL` and `CONFIRM_TARGET` and call `check_base_and_target`; use `LOCAL_BASE_RE` for "base is local"; run `node -e "$KEY_CHECK_JS"`; pass `--add-host host.docker.internal:host-gateway` and `-e STAGING_SUPABASE_REF`. The local Supabase origin literal (`http://host.docker.internal:54321`) is not in `common.sh` (the plan kept it in the journey check); add it there if the candidate wrapper needs it too. `K6_DIR` is mounted at `/scripts`, so `common.sh` is visible in the container (harmless).
- **Local dev server for k6:** `--host 0.0.0.0` with `__VITE_ADDITIONAL_SERVER_ALLOWED_HOSTS=host.docker.internal`; the first page of a cold dev server takes ~3 s, so a smoke step at threshold is red by design. Warm the server with a curl of the pages first if a met step matters.
- **207-08/09 session 1:** `--no-relay` for the egress re-measure; read `bytes_received_per_journey` against 188-18's 30277970 and `storage_bytes_per_journey` for the portrait share. The journey's Storage requests must be on the pinned ref; a re-recorded journey from another project is refused.

## Known Stubs

None.

## Self-Check: PASSED

- Files present: `infra/scripts/load-check/common.sh`, `infra/scripts/load-check.sh`, `voter-journey.js`, `figure.mjs`, `staging-journey.json`, `README.md`, `infra/scripts/load-check.test.ts`, `evidence/207-06-local-voter-smoke.md`.
- Commits in `git log`: `dbac91b47`, `ec1d76a77`, `db5aaba41`, `bf653071e`, `41bfe1a5f`, `f29faeac4`.
