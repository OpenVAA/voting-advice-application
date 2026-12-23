---
phase: 272-central-bank-id-callback-and-multi-host-probes
plan: 12
subsystem: infra (deploy pipeline)
tags: [deploy, smoke, resolve-deployment, terraform, INFRA-05]
requires:
  - "272-11: SMOKE_HOSTS reader in tests/tests/utils/deployedTarget.ts"
provides:
  - "deployments[*].smoke_hosts = optional(list(string), []) in infra/bootstrap, validated as bare lower-case hosts"
  - "resolve-deployment.sh line smoke_hosts= (deploy and destroy mode, after smoke=, twenty lines); refusal failed=bad_smoke_hosts"
  - "deploy.yml: resolve output smoke_hosts; SMOKE_HOSTS in the smoke step's and the served-build step's env; per-host served-build re-read"
affects: [272-15 (docs), 272-16 (close)]
tech-stack:
  added: []
  patterns:
    - "a host list checked three times: Terraform validation, the resolver's jq check, the workflow step's whole-string regex"
key-files:
  created: []
  modified:
    - infra/bootstrap/variables.tf
    - infra/bootstrap/tests/deployments.tftest.hcl
    - infra/scripts/resolve-deployment.sh
    - infra/scripts/resolve-deployment.test.ts
    - infra/scripts/bootstrap-tfvars.test.ts
    - .github/workflows/deploy.yml
    - infra/scripts/deploy-workflow.test.ts
    - infra/scripts/workflow-errexit.test.ts
decisions:
  - "smoke_hosts= is printed right after smoke=, so the lines that concern the smoke run sit together. Every other line keeps its text and relative order. Consumers read the lines by key (GITHUB_OUTPUT, the tests' lines() helper), never by index."
  - "A bad smoke_hosts makes the resolver refuse with a reason of its own, failed=bad_smoke_hosts, rather than bad_map, so the failed= line names the field. Its stderr note names the field and the key. A null value counts as empty. A non-list value, a non-string item, or an item that is not a host of at least two lower-case labels is refused. Plan mode ignores the field."
  - "The served-build step checks the whole SMOKE_HOSTS string against ^host(,host)*$ after it has read the domain and before it reads any listed host. This also refuses a newline, an empty entry and a trailing comma. Its error line does not echo the value, so the value cannot inject a workflow command."
  - "On a listed host whose read fails, the step prints served_build_after_smoke_host=<host> without a sha, the same pattern as the domain's empty served_build_after_smoke= line."
metrics:
  duration: ~40 min
  completed: 2026-12-21
  tasks: 2
  files: 8
---

# Phase 272 Plan 12: The deploy pipeline over a host list Summary

A deployment's entry in `infra/bootstrap/deployments.auto.tfvars.json` can now list `smoke_hosts`. The resolver passes the list on as `smoke_hosts=`. `deploy.yml` gives it to the smoke run as `SMOKE_HOSTS`, and the served-build re-read then checks every listed host after the domain. An entry without the list behaves as before. No committed entry gained the field.

## Answers applied

Q11 ★ (the list lives in the deployment's entry, and `resolve-deployment.sh` prints it). No non-★ box was ticked, so the plan ran as written.

## Tasks

| # | Task | Commit |
|---|------|--------|
| 1 | The optional map field and the resolver's line | `c4d5c83e9` feat(272-12): a deployment may list the hosts its smoke run checks |
| 2 | The workflow passes the list and re-reads every host | `e7fe26fae` feat(272-12): the deploy pipeline smokes and re-reads every listed host |

## What was built

**Terraform (`infra/bootstrap/variables.tf`):**
- New field `smoke_hosts = optional(list(string), [])`.
- A validation that every item matches `^[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)+$`. Its error message names `smoke_hosts`.
- One sentence in the description.
- Nothing in the root reads the field, so the bootstrap plan is unchanged.

**Resolver (`infra/scripts/resolve-deployment.sh`):**
- In deploy and destroy mode it prints twenty lines. `smoke_hosts=` is the new sixth line, after `smoke=`, and holds an exact comma join with no trailing comma.
- The header now documents the line and the reason `bad_smoke_hosts`.

**Workflow (`deploy.yml`):**
- The resolve job has a new output, `smoke_hosts`.
- The smoke step's env gains `SMOKE_HOSTS`.
- The re-read step's env gains `SMOKE_HOSTS`. Its script:
  1. Reads `$DOMAIN` exactly as before, and the existing lines are byte-identical.
  2. Exits 0 if the list is empty.
  3. Checks the form of the list.
  4. Reads `https://<host>/api/health` for each host in order. This is the same request the 272-11 gate makes. For each host it prints `served_build_after_smoke_host=<host> <sha>`, and it fails on the first mismatch with `::error::<host> serves build '<sha>' at /api/health, not <GITHUB_SHA>.`

## Red first, then green

**Terraform** (`terraform test` on `infra/bootstrap`):
- **Command:** Terraform 1.17.2 at `/tmp/claude-0/s/153270912476/scratchpad/tf/bin/terraform`, with `CHECKPOINT_DISABLE=1` and `TF_CLI_CONFIG_FILE` set to the scratchpad's filesystem-mirror terraformrc, because `registry.terraform.io` is blocked by the proxy. Run as `infra/scripts/terraform-checks.sh test-bootstrap`.
- **Baseline:** 12/12 passed.
- **Red:**
  - `a_smoke_host_list_is_admitted` failed with "This object does not have an attribute named smoke_hosts".
  - `terraform test` skips the runs after a failing one, so I ran the three refusal runs one at a time, each first in a temporary copy of the file. Each failed with "Missing expected failure".
- **Green:** 16/16 passed. Each refusal reports "smoke_hosts of an entry of deployments must list bare lower-case host names…".

**Resolver** (`yarn test:unit:infra resolve-deployment`):
- **Red:** 20 failed and 51 passed. The failures were the two staging byte pins, the twenty-line order, the comma join, the empty list, 13 refusal cases and the destroy-mode case.
- The plan-mode "unchanged" case passed while red, as intended, because it pins today's behaviour.
- **Green:** 71/71.

**Workflow** (`deploy-workflow`, `workflow-errexit`):
- **Red:** 12 failed. These were the resolve outputs map, the smoke step's env, the served-build env, the env-only wiring pin, and eight behavioural runs of the step against a `curl` stub.
- Two cases passed while red because they pin today's behaviour:
  - "reads the domain alone and prints only its line when no host is listed". stdout is exactly `served_build_after_smoke=<sha>\n` and only the domain is requested.
  - "fails on the domain as before, without reading any listed host".
- **Newline and upper-case refusals:** added after the first green, so I ran them against HEAD's `deploy.yml` and saw both red, then green on the new file.
- **Green:** 238/238.

## Gates

| Gate | Result |
|------|--------|
| `yarn test:unit:infra` (with `DENO_CERT`) | 31 files, 1124/1124 passed (1111 after Task 1) |
| `infra/scripts/terraform-checks.sh test-bootstrap` (pinned 1.17.2) | 16 passed, 0 failed |
| `terraform fmt -check -recursive` on `infra/bootstrap` | clean |
| `bash -n infra/scripts/resolve-deployment.sh` | ok (no `shellcheck` on this host) |
| `yarn lint:check` | exit 0 (warnings are all pre-existing, in dev-seed, frontend and tests) |
| `yarn format:check` | clean |
| `yarn assert:comment-hygiene` | 0 violations |
| `git diff --quiet -- infra/bootstrap/deployments.auto.tfvars.json` | unchanged |
| `git diff` of `deploy.yml` | the only removed lines are the two old comment lines above the re-read step. No `served_build_after_smoke=` line was removed. |

E2E: none, as the plan says. No spec, fixture or route changed, so each project's test-count delta is 0 and no title pin changed.

## Deviations from Plan

**1. [Rule 3 - Blocking] `bootstrap-tfvars.test.ts` pins the declared attributes**
- **Found during:** Task 1, in the full infra run.
- **Issue:** `DECLARED_ATTRIBUTES` lists every attribute of the `deployments` type, so adding `smoke_hosts` turned it red.
- **Fix:** I added `'smoke_hosts'` to that list. The guard is meant to be updated whenever the type gains an attribute.
- **Commit:** `c4d5c83e9`.

**2. [Scope] The behavioural tests of the re-read step are in `workflow-errexit.test.ts`**
- **Why:** That file already has the harness that runs a step's script the way the runner does, against stubs. The structural pins stay in `deploy-workflow.test.ts`, as the plan names.
- **Commit:** `e7fe26fae`.

**3. [Interpretation] Acceptance check "`grep -n SMOKE_HOSTS deploy.yml` shows it only under `env:` keys"**
- **Conflict:** The plan's behaviour also says the re-read step reads `SMOKE_HOSTS` from `env`, so its script has to name `$SMOKE_HOSTS`. Read literally, the two cannot both hold.
- **What holds:**
  - The variable is set only as an `env:` key, in exactly the two steps (smoke and served-build).
  - The expression `${{ needs.resolve.outputs.smoke_hosts }}` appears only as those two env values plus the resolve job's output.
  - No `run:` script holds a `${{ … smoke_hosts }}` expression, and there is no `vars.SMOKE_HOSTS`.
  - The script reads only the quoted env variable.
- **Pin:** `deploy-workflow.test.ts`, case "reads the host list only from the resolve job…".

**4. [Rule 2 - Defence] The re-read step checks the list's form**
- **What:** Before any host request, the step refuses a list that is not `host(,host)*`, with an error line that does not echo the value.
- **Why:** Threat T-272-38. A value cannot reach `curl`'s URL or a workflow command even if the resolver were bypassed.

## Threat register

- **T-272-38:** mitigated. The value is checked three times: by Terraform's validation, by the resolver's jq check, and by the step's whole-string regex. It is passed only through `env:`, and tests pin both the env wiring and the refusals.
- **T-272-39:** mitigated. The field is optional and defaults to empty, and no committed entry changed. The empty-list run prints today's single line and makes today's single request (pinned).

## Notes for later plans

- **272-15 (docs):**
  - Document `smoke_hosts` beside `smoke` in the deployment guide and `infra/README.md`.
  - The rule is bare lower-case hosts only. Each must be the `public_origin` host or a one-label subdomain of the entry's `tenant_zone`. The workflow does not check that rule; the 272-11 gate does, and refuses any other host by name.
  - An entry with no `tenant_zone` can list only its `public_origin` host.
  - The new log line is `served_build_after_smoke_host=<host> <sha>`. `served_build_after_smoke=` is unchanged.
  - The resolver now prints twenty lines and has the refusal reason `bad_smoke_hosts`.
  - The re-read step runs even when `smoke` is false, so a listed host is re-read on every deploy whatever `smoke` says.
  - Adding `smoke_hosts` to a hosted deployment's entry is an operator touchpoint (Q20). It needs no bootstrap apply, because the root does not use the field.
- **272-16 (close):** nothing to run for this plan, since no E2E closure changed. If the close re-runs Terraform tests, the bootstrap root now has 16 runs.
- **The probe:** `deploy.yml`'s `probe-hosted.mjs` call still does not pass `--host`, as 272-13 noted and this plan did not ask for.

## Proposed CLAUDE.md text (for the orchestrator)

None needed.

## Known Stubs

None.

## Self-Check: PASSED

- FOUND: infra/bootstrap/variables.tf, infra/bootstrap/tests/deployments.tftest.hcl, infra/scripts/resolve-deployment.sh, infra/scripts/resolve-deployment.test.ts, infra/scripts/bootstrap-tfvars.test.ts, .github/workflows/deploy.yml, infra/scripts/deploy-workflow.test.ts, infra/scripts/workflow-errexit.test.ts
- FOUND: commits c4d5c83e9, e7fe26fae
