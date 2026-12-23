---
phase: 272-central-bank-id-callback-and-multi-host-probes
plan: 13
subsystem: infra (hosted conformance probe)
tags: [probe, project_for_host, host-list, INFRA-05, paste-safe]
requires:
  - public.project_for_host (anon-callable, schema/306-project-domains.sql)
  - infra/scripts/probe-hosted.mjs, probe/checks.mjs, probe/sources.mjs (the existing probe)
provides:
  - "probe-hosted.mjs --host <host> (repeatable)"
  - "CHECKS entry kind `runHost(expected, responses, host)`; checks `hosts.project` (host-only) and the per-host lines of `rows.read-whole`"
  - "checkLine(result) in probe/checks.mjs; runChecks results carry `host` for a host's result"
  - "collect({ ..., hosts }) -> responses.public.hosts = [{ host, answer: 'project' | 'none' | 'not-read', reason?, rows? }]"
affects: [272-15 (docs), 272-16 (close)]
tech-stack:
  added: []
  patterns:
    - "a registry entry that expands once per host given, its lines right after the entry's own"
    - "a per-host read failure is that host's finding, never a could-not-run"
key-files:
  created: []
  modified:
    - infra/scripts/probe-hosted.mjs
    - infra/scripts/probe/checks.mjs
    - infra/scripts/probe/sources.mjs
    - infra/scripts/probe-hosted.test.ts
decisions:
  - "Registry shape: a per-host entry kind. A CHECKS entry may hold `runHost` beside or instead of `run`; `hosts.project` holds only `runHost` (no result without --host), `rows.read-whole` holds both (its own line, then one per host that answers a project)"
  - "Line format: `PASS hosts.project <h>`, `FAIL hosts.project <h>: answers no project`, `FAIL hosts.project <h>: not read (<reason>)`, `PASS|FAIL rows.read-whole <h>[: finding]`. The host's rows finding names `the host's project` where the root's names `the root's public_project_id`"
  - "Order: `hosts.project` sits right after `auth.public-settings` and before `rows.read-whole`, so the host lines come between the two public checks they belong with"
  - "A host that answers no project, or whose lookup is not read, gets no `rows.read-whole` line: its `hosts.project` FAIL already fails the run"
  - "Host rule: the syntax of 272-11's SMOKE_HOSTS reader (lower-case DNS labels joined by dots, ≤ 63 per label, ≤ 253 total, no scheme, port, path, user info, empty label), but no lower-casing and no trailing-dot stripping (the plan refuses `X.example`), and no zone admission: the probe sends nothing to the host, only asks the root's own project with the publishable key, so a custom verified domain can be probed too. A host holding a 32-hex run is refused, since its line would fail pasteSafe"
  - "`--check hosts.project` without `--host`, and `--host` with only checks that read no host (e.g. `--check functions.deployed`), are usage errors (exit 2), so a host list is never silently ignored"
  - "The lookup sends the probe's usual public headers (`apikey` and `Authorization: Bearer` of the publishable key, the frontend's call shape), where 272-11's gate sends `apikey` alone; both are the publishable key only. Only a lower-case canonical uuid or `null` is accepted; anything else is `not read`"
  - "The project id a host answers is used for its one nominations read and then dropped: `responses.public.hosts` holds no id (a test asserts JSON.stringify of the responses does not contain it)"
  - "The public source reads the host's nominations whenever it is given hosts, also under `--check hosts.project` alone, as every public check already makes every public read"
metrics:
  duration: ~30 min
  completed: 2026-12-20
  tasks: 1
  files: 4
---

# Phase 272 Plan 13: The hosted probe's host list Summary

`probe-hosted.mjs --host <h>` (repeatable) asks the root's project `project_for_host(h)` with the publishable key for each host and prints `PASS hosts.project <h>` or `FAIL hosts.project <h>: answers no project` / `: not read (…)`, then runs `rows.read-whole` for each resolved project with a line naming the host, never the project id. Without `--host`, the output and exit status are byte-for-byte today's.

## Answers applied

Q12 ★ (the host answers a project, and `rows.read-whole` runs for that project too). No non-★ box is ticked, so nothing in this plan changed.

## Tasks

| # | Task | Commit |
|---|------|--------|
| 1 | The --host argument and the per-host project check | `17e7b530b` feat(272-13): the hosted probe checks that each listed host resolves to a project |

## What was built

- **`probe-hosted.mjs`**: `--host <host>` parsed and validated (`hostProblem`); usage line `--root <dir> [--host <host>]... [--check <name>]...`; the header doc describes `--host`, what the public source reads for it, the line formats, the paste-safe rule for host lines and the two new usage errors; lines printed through `checkLine`.
- **`probe/sources.mjs`**: `collect` takes `hosts`; the public source, after its existing reads, runs `readHosts`: per host `POST /rest/v1/rpc/project_for_host` with `{ "p_host": h }` (`askProjectForHost`, never throws for an unusable answer), then `readRows` for a resolved project (a read that does not answer becomes `{ error }`). The source's preflight, key refusal (`privilegedKeyProblem`) and other reads are unchanged; with no hosts it returns no `hosts` member.
- **`probe/checks.mjs`**: the `runHost` entry kind documented in the module header; `hosts.project`; `rows.read-whole.runHost`; `runChecks` expands per host (results carry `host`); `checkLine` formats a result and withholds a line that would fail `pasteSafe`; `readWholeCheck` takes the subject it names.

## Red first, then green

- **Red** (implementation files restored to HEAD, tests as committed): `yarn test:unit:infra probe-hosted` → 13 failed, 124 passed (137). Failing: "checks each listed host after auth.public-settings…", "asks project_for_host once per host with the publishable key alone…", "fails hosts.project for a host that answers no project…", "fails hosts.project as not read for a host whose lookup is refused or answers no project id…", "fails rows.read-whole for a host whose project's read is truncated…", "fails rows.read-whole for a host whose project serves no readable row…", "runs --check hosts.project from the public source alone…", "exits 2 with COULD NOT RUN public and no request when the key under --host is a secret or service-role key", "exits 2 when the auth settings preflight fails under --host…", "exits 2 with the usage, naming the value, for a host that is not a bare lower-case host or is given twice", "exits 2 with the usage when --check hosts.project has no --host, or --host has no named check that reads a host", "keeps of each host only whether it answers a project and the rows read, never the project id", "prints paste-safe lines for every host outcome".
- One new case passed while red, as intended: "prints exactly the lines of a run without --host when none is given, and asks for no host" — the hard-coded snapshot of today's 23 PASS lines plus the NOTE line, which pins the unchanged behaviour.
- A first red run was discarded: `hostArgs` was built at describe-collection time, before `beforeAll` set `fixtureRoot`, so some cases failed for that reason too. Fixed (a function), then the red above was re-run against the HEAD implementation.
- **Green**: 137/137.
- Four existing cases now read the no-host check list from the test's own `PROJECT_CHECKS` (the 23 names) instead of `CHECKS`, because `CHECKS` now holds the host-only `hosts.project`: "runs in order, one result per check that does not read a host" (renamed from "…one result per check"), "exits 0 with one PASS line per check…", and the two batched-break cases. Their assertions are otherwise unchanged and they passed both before and after the change.

## Gates

| Gate | Result |
|------|--------|
| `yarn test:unit:infra probe-hosted` (baseline) | 123/123 |
| Same, after | 137/137 |
| `node infra/scripts/probe-hosted.mjs --help` | exit 0, new usage line |
| `yarn lint:check` | exit 0 |
| `yarn format:check` | clean |
| `yarn assert:comment-hygiene` | 0 violations (one forced line break in the `runChecks` TSDoc fixed before commit) |
| `yarn typecheck` | 25/25 tasks, 0 errors |
| `yarn test:unit` | exit 0; turbo 27/27 (frontend 16263 passed, 51 skipped); tests workspace 705; infra 1093 |

E2E: none, as the plan says. No route, helper, fixture or spec of the suite changed; project test-count deltas 0, no title pin changed. The probe was not run against any hosted project.

## Deviations from Plan

None in scope. The extra strictness (32-hex hosts refused, the two usage errors for a host list no check reads, only a canonical lower-case uuid accepted) is within the plan's paste-safe and exit-2 rules and is listed under decisions.

## Threat register

- **T-272-40:** mitigated. Lines name the host only; the project id is dropped in the source after its one read; `checkLine` re-screens each whole line; tests assert neither the uuid nor its hex form appears on stdout or stderr and that every line passes `pasteSafe`.
- **T-272-41:** mitigated. The lookup uses the public source's publishable key; the existing refusal of a secret or service-role key applies before any request (tested with `--host`).

## Notes for later plans

- **272-15 (docs):** wherever the probe is documented (`infra/README.md` or the deployment guide's probe section), add `--host <host>` (repeatable): bare lower-case host; `hosts.project` lines and the per-host `rows.read-whole` line; that a host with no project gets no rows line; `--check hosts.project` reads the public source only and needs `SUPABASE_PUBLISHABLE_KEY` (no management token, no PG*). The operator touchpoint "run the probe with each tenant host" belongs beside `smoke_hosts`. Note that `rows.read-whole` per host requires > 1000 readable nominations in each host's project, as for the root's project; a small tenant project will FAIL that line, which is the check's existing threshold, not a host problem. If that is unwanted for tenants, a later plan can relax the per-host threshold.
- **272-16 (close):** nothing to run for this plan (no E2E closure changed). The deploy pipeline's probe call (`--check functions.deployed --check functions.verify-jwt`) is unchanged and unaffected; it passes no `--host`.
- **272-12:** `deploy.yml` does not pass `--host` to the probe; if someone later wires `smoke_hosts` into it, the probe call would need `--check hosts.project` and the publishable key in its env.

## Proposed CLAUDE.md text (for the orchestrator)

None needed.

## Known Stubs

None.

## Self-Check: PASSED

- FOUND: infra/scripts/probe-hosted.mjs, infra/scripts/probe/checks.mjs, infra/scripts/probe/sources.mjs, infra/scripts/probe-hosted.test.ts
- FOUND: commit 17e7b530b
