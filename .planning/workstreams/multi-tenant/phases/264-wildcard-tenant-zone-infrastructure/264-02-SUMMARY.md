---
phase: 264-wildcard-tenant-zone-infrastructure
plan: 02
requirements: [INFRA-03]
status: complete
completed: 2026-12-13
subsystem: infra
tags: [terraform, supabase, redirect-allow-list, parity-gate, probe]
key-files:
  modified:
    - infra/modules/supabase/variables.tf
    - infra/modules/supabase/settings.tf
    - infra/modules/supabase/outputs.tf
    - infra/modules/supabase/tests/settings.tftest.hcl
    - infra/envs/staging/supabase/variables.tf
    - infra/envs/staging/supabase/main.tf
    - infra/envs/example/supabase/variables.tf
    - infra/envs/example/supabase/main.tf
    - infra/envs/example/supabase/tests/plan.tftest.hcl
    - infra/envs/scratch/supabase/variables.tf
    - infra/envs/scratch/supabase/main.tf
    - infra/scripts/probe/expected.mjs
    - infra/scripts/probe/checks.mjs
    - infra/scripts/probe-hosted.test.ts
    - scripts/assert-hosted-settings-parity.mjs
    - scripts/fixtures/hosted-settings-parity/cases.mjs
    - scripts/tests/hostedSettingsParityGate.test.ts
    - infra/envs/staging/supabase/README.md
    - infra/README.md
    - apps/docs/src/routes/(content)/developers-guide/deployment/hosted-settings/+page.md
---

# 264-02 Summary: the Supabase module's wildcard-host redirect entries, the probe and the parity gate

With `tenant_zone` set, the Supabase module's `uri_allow_list` is the public origin's two confirm-page entries followed by `https://*.<tenant_zone>` with the same two paths; unset, it is the two-entry list it was. The hand-run hosted probe expects the same list, and the hosted-settings parity gate reads and bounds each root's `tenant_zone`. `apps/supabase/supabase/config.toml` is untouched by this plan.

## Commits

| Task | Commit | Message |
| ---- | ------ | ------- |
| 1 | `578c2281f` | feat: admit a wildcard tenant zone in the Supabase module's redirect list |
| 2 | `97c211dc6` | feat: pass tenant_zone through the Supabase roots and the hosted probe |
| 3 | `b33ee2570` | feat: hold tenant_zone to the hosted-settings parity gate and document the redirect entries |

Toolchain: `TF_SCRATCH=/tmp/claude-0/s/153270912476/scratchpad/tf264`, as in 264-01.

## Orchestrator assumptions carried by this plan

1. **The reading of INFRA-03.** "One wildcard redirect entry" is read as one wildcard host with the two pinned confirm-page paths, a list that does not grow per project. It is two list entries, `https://*.<zone>/auth/confirm` and `https://*.<zone>/*/auth/confirm`; not `https://*.<zone>/**`, which would open the path and fails the repository's own parity gate; and not `/**/auth/confirm`, which cannot match the unprefixed confirm page. The operator may overrule this before the hosted apply; the change would be one expression (`redirect_origins` / the join in `settings.tf`) and two test literals.
2. The tenant zone is a strict subdomain of the deployment's `domain`, in the same hosted zone. The Supabase module has no `domain` input, so it checks only the name's form; "under the domain" is 264-04's cross-root test.
3. The deploy-role and bootstrap change is in scope (264-03).
4. `HOST_HEADER`/`PROTOCOL_HEADER` belong to Phase 265.
5. Behaviour the research marks [ASSUMED] stays marked unobserved.

## Red first, then green

| Assertion | Red | Green |
| --------- | --- | ----- |
| Module run `tenant_zone`, the four-entry literal, on the old expression (**the roadmap's "seen failing on the old single-origin entry"**) | `Error: Test assertion failed` with `- "https://staging.example.org/auth/confirm,https://staging.example.org/*/auth/confirm"` against `+ "…,https://*.vaa.staging.example.org/auth/confirm,https://*.vaa.staging.example.org/*/auth/confirm"`; the `redirect_allow_list` assertion failed the same way | pass |
| Five refusal runs (wildcard, scheme, upper case, trailing dot, single label) before the validation | each `Error: Missing expected failure`; `Failure! 1 passed, 6 failed.` (`run "defaults"` passed, its literal and its output assertion included) | `Success! 22 passed, 0 failed.` |
| Mutation of both literals: every emitted entry given a trailing `x` | `run "defaults"... fail` (lines 114, 119) and `run "tenant_zone"... fail` (lines 132, 137) | reverted; 22 passed |
| Example root run `example_supabase_plans_a_tenant_zone` before the pass-through line | the list holds the two origin entries only; `Failure! 1 passed, 1 failed.` | `Success! 2 passed, 0 failed.` |
| Probe: three new cases before the change | `Tests 3 failed \| 119 passed (122)`: `expected undefined to be null`; `expected [] to deeply equal [ 'auth.redirects' ]`; `expected [ 'auth.redirects' ] to deeply equal []` | `Tests 122 passed (122)` |
| Parity gate: thirteen new red fixture cases before the gate change | each `AssertionError: expected [] to deeply equal [ 'auth/tenant_zone' ]`; `Tests 14 failed \| 115 passed (129)` | `Tests 130 passed (130)` |

The fourteenth failure of that fixture run was mine, not the gate's: the fixture module's `settings.tf` was rewritten to the module's new expression, and the existing case "a JSON-owned key written in a .tf text" replaced a line whose alignment changed. Its `from` text was updated; the case asserts what it did.

The module's test file went from 16 to 22 runs. The parity test file went from 114 to 130 tests: 15 fixture cases (two of them green cases: a correct zone, and a wildcard in `public_origin` beside a correct zone, which still reports `auth/site_url` and `auth/additional_redirect_urls` and no tenant-zone finding) and one test on a copy of the real roots (a correct zone in staging's root passes; a wildcard fails naming `staging/supabase/terraform.tfvars: auth/tenant_zone`).

## The gate's rule

Finding id `auth/tenant_zone`. The zone is read from the root's call of the module the way the origin is: `var.tenant_zone` is the `terraform.tfvars` assignment, a plain string is the zone itself, an omitted argument or `null` sends none. Findings: a zone that is not a bare lower-case DNS name of at least two labels; a loopback name (the gate's existing loopback test, extracted as `isLoopbackHost` and used by both rules); an address; a `terraform.tfvars` assignment the call does not pass on, or passes a literal beside; an argument that cannot be read; a `terraform.tfvars` line the line reader cannot read (`tenant_zone = null`). No existing rule was weakened, and the path-suffix matching of local entries is unchanged.

## Unset means no diff

- Baseline `supabase-before.plan.json`: `infra/envs/example/supabase` on the untouched tree, taken twice; 3 resource changes in `tests/plan.tftest.hcl::example_supabase_plans`.
- **Noise set `supabase.noise.json` (1 path):** `module.supabase.supabase_project.this | after | instance_size`.
- After, same noise set, restricted to the baseline's run: `diff supabase-before.plan.json supabase-after.plan.json` is **empty**; 3 resource changes.
- Control (`supabase-after.all.plan.json`): the new run's `uri_allow_list` is the four-entry string, the baseline run's the two-entry string; both runs plan 3 resources.

## Gates on `b33ee2570`

| Gate | Result |
| ---- | ------ |
| `terraform fmt -check -recursive infra` | exit 0 |
| `terraform-checks.sh validate` | 8 roots |
| `terraform-checks.sh test-modules` | 55 / 18 / 22 passed |
| `terraform-checks.sh plan-examples` | aws 2, dns-mail 1, supabase 2 passed |
| `terraform-checks.sh test-bootstrap` | 10 passed |
| `yarn test:unit:infra` | 975 passed |
| `yarn test:unit:tests` | 536 passed |
| `yarn lint:check`, `yarn format:check` | exit 0 |
| `yarn assert:hosted-settings-parity`; its test file | exit 0; 130 passed |
| `config-audit-check.mjs` | OK |
| the Supabase module's lock file | unchanged |
| `yarn test:unit` as a whole | exit 1 on the same two tests as in 264-01 (dev-seed's wiring guard against the shared stack; `labelWrap.test.ts` on the base branch); `@openvaa/repo-gates` 339 passed, 1 skipped; everything else green |

## Deviations from the plan

1. **The test driver gained an optional `says` field** on a fixture case, words the findings must hold, so that the loopback and address cases are told apart from the name-form cases by more than their shared finding id.
2. **The fixture module's `settings.tf` and variables were brought to the module's present form** (the `redirect_origins` expression, the `tenant_zone` variable, the pass-through in the fixture root), so the correct inputs stay a picture of the tree.
3. **A literal zone in a module call is read**, as a literal origin is, rather than refused outright; it is a finding when `terraform.tfvars` also assigns a zone.
4. The docs page's `uri_allow_list` table row and its "differs by design" bullet were updated in place (one cell, one sentence), besides the new section of its own.

## Not observed; the operator's first apply settles each

- A8: that the hosted Management API accepts a redirect entry with a `*` in its host.
- The glob semantics on the hosted project's auth version: documented and read in source, not observed.
- The hosted probe was not run (no credential); its expectation is tested against stubbed served settings only.
