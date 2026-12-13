---
phase: 264-wildcard-tenant-zone-infrastructure
plan: 01
requirements: [INFRA-01, INFRA-02]
status: complete
completed: 2026-12-13
subsystem: infra
tags: [terraform, cloudfront, acm, route53, tenant-zone]
key-files:
  created:
    - infra/modules/frontend-service/viewer-host.js
    - infra/scripts/viewer-host-function.test.ts
  modified:
    - infra/modules/frontend-service/variables.tf
    - infra/modules/frontend-service/edge.tf
    - infra/modules/frontend-service/outputs.tf
    - infra/modules/frontend-service/tests/frontend_service.tftest.hcl
    - infra/envs/staging/aws/variables.tf
    - infra/envs/staging/aws/main.tf
    - infra/envs/example/aws/variables.tf
    - infra/envs/example/aws/main.tf
    - infra/envs/example/aws/tests/plan.tftest.hcl
    - infra/envs/staging/aws/README.md
    - infra/README.md
---

# 264-01 Summary: `tenant_zone` on the frontend-service module and the viewer-host function

The frontend-service module takes one optional input, `tenant_zone`. Set, it adds `*.<tenant_zone>` to the one viewer certificate, to the distribution's aliases and as `A`/`AAAA` records at the distribution, and associates a CloudFront Function at viewer-request on the default behaviour that overwrites `x-forwarded-host` with the viewer's `Host`. Unset, the example root's mock plan is address-for-address what it was.

## Commits

| Task | Commit | Message |
| ---- | ------ | ------- |
| 1 | `8e95a2634` | feat: add the viewer-host CloudFront Function code and its test |
| 2 | `b13ba3d0c` | feat: serve a wildcard tenant zone from the frontend-service module |
| 3 | `0000fb753` | feat: pass tenant_zone through the AWS roots and document the tenant zone |

## Toolchain

`TF_SCRATCH=/tmp/claude-0/s/153270912476/scratchpad/tf264`. The ready Terraform 1.17.2 and provider mirror at `/tmp/claude-0/s/153270912476/scratchpad/tf` were used, not rebuilt: `tf264/bin` and `tf264/mirror` are symlinks to them and `tf264/terraformrc` is a copy of that toolchain's file. Every capture, log and helper script of this phase is in `tf264`. `terraform version` printed `Terraform v1.17.2`. Nothing of it is in the tree; `git status --short` showed no `.terraform` directory and no lock-file change after any run.

Capture procedure: `tf264/capture.sh <root> <label>` (init, then `terraform test -json -verbose`), `tf264/cap.mjs` (extract, noise, mask). The filter is the `test_plan` events' `resource_changes` (for `command = apply` runs the `test_state` events' resources), keyed `<test file>::<run name>`.

## Orchestrator assumptions carried by this plan

1. Redirect entries are one wildcard host with the two pinned paths, not `/**`; INFRA-03's "one wildcard redirect entry" is read as "one wildcard host, a list that does not grow per project".
2. The tenant zone is a strict subdomain of the deployment's `domain`, in the same hosted zone.
3. The `pipeline-roles` and bootstrap change is in scope (264-03).
4. `HOST_HEADER`/`PROTOCOL_HEADER` task-environment entries belong to Phase 265.
5. The AWS behaviours the research marks [ASSUMED] stay marked unobserved in plans, docs and SUMMARY.

## Red first, then green

| Assertion | Red | Green |
| --------- | --- | ----- |
| Function test, module file missing | `Error: ENOENT: no such file or directory, open '…/infra/modules/frontend-service/viewer-host.js'` (Test Files 1 failed, no tests) | `Tests 9 passed (9)` |
| Function test's main assertions pointed at the planted set-only-if-absent variant (control) | `Tests 5 failed \| 4 passed (9)`; first: `AssertionError: expected { value: 'evil.example' } to strictly equal { value: 'tenant.example' }` | restored: `Tests 9 passed (9)` |
| Module run `tenant_zone` before the implementation (run alone) | three `Error: Test assertion failed` (aliases, alternative names, validation keys) and ten `Reference to undeclared resource/output` | `Success! 55 passed, 0 failed.` |
| Six refusal runs before the validations (each run alone) | each `Error: Missing expected failure` (`Failure! 0 passed, 7 failed.` with the set run) | pass |
| Extended `run "cdn"` before the implementation | `run "cdn"... fail` on `Reference to undeclared resource` / `output value` (`Failure! 34 passed, 1 failed, 20 skipped.`) | pass |
| Set-pin mutation: `aliases = [var.domain]` with the zone set | `run "tenant_zone"... fail`, line 930 `aliases == toset(["test.example.org", "*.vaa.test.example.org"])`; `Failure! 54 passed, 1 failed.` | reverted |
| Unset-pin mutation: aliases always hold `*.planted.example.org` | `run "cdn"... fail` on both assertions that read `aliases == toset(["test.example.org"])` (lines 879 and 900) | reverted |
| Example root run `example_root_plans_a_tenant_zone` before the pass-through line | `viewer_aliases` is `["vaa.example.org"]`, `viewer_host_function_name` is `null`; `Failure! 1 passed, 1 failed.` | `Success! 2 passed, 0 failed.` |

The module's file went from 48 to 55 runs: `tenant_zone` and six `tenant_zone_refuses_*` runs; `run "cdn"` gained two assertions.

## Unset means no diff (the offline form)

- Baseline `aws-before.plan.json`: `infra/envs/example/aws` on the untouched tree (`a3e7cdd7f`), taken twice. 40 resource changes in the one run `tests/plan.tftest.hcl::example_root_plans_production_shaped`.
- **Noise set `aws.noise.json` (1 path):** `module.frontend.aws_vpc_security_group_ingress_rule.load_balancer_from_cloudfront | after | prefix_list_id`. The two masked baselines are byte-identical.
- After (`aws-after.plan.json`, same noise set, restricted to the baseline's run): `diff aws-before.plan.json aws-after.plan.json` is **empty**; 40 resource changes, as before.
- Control of the capture (Task 2, with the unset mutation in place): `diff aws-before.plan.json aws-mutated.plan.json` printed `196a197 > "*.planted.example.org",` and `395a397 > false,`, exit 1.
- Control of the control (`aws-after.all.plan.json`): the new tenant-zone run holds 44 resource changes; the four added addresses are `aws_cloudfront_function.viewer_host[0]`, `aws_route53_record.tenant_wildcard["A"]`, `["AAAA"]` and `aws_route53_record.viewer_validation["*.tenants.vaa.example.org"]`; the certificate's alternative names go from absent to `["*.tenants.vaa.example.org"]`, the aliases gain the wildcard, and the default behaviour's `function_association` goes from `[]` to one `viewer-request` entry.

This is a mock-provider comparison. The real "no diff against staging's state" appears only in the pull-request plan workflow (`.github/workflows/infra-plan.yml`), on GitHub.

The baselines of the other three roots were taken in the same sitting, before any change, for plans 264-02 and 264-03: `supabase` (noise: `module.supabase.supabase_project.this | after | instance_size`), `roles` (empty noise set) and `bootstrap` (empty noise set).

## Gates on `0000fb753`

| Gate | Result |
| ---- | ------ |
| `terraform fmt -check -recursive infra` | exit 0 |
| `terraform-checks.sh validate` | 8 roots validated |
| `terraform-checks.sh test-modules` | frontend-service 55 passed; pipeline-roles 18 passed; supabase 16 passed |
| `terraform-checks.sh plan-examples` | 3 roots: aws 2 passed, dns-mail 1, supabase 1 |
| `terraform-checks.sh test-bootstrap` | 10 passed |
| `yarn test:unit:infra` | 29 files, 972 tests passed |
| `yarn test:unit:tests` | 24 files, 536 tests passed |
| `yarn lint:check` | exit 0 |
| `yarn format:check` | exit 0 |
| `yarn assert:hosted-settings-parity`, its test file | exit 0; 114 tests passed |
| `node .planning/research/multi-tenant/config-audit-check.mjs` | `OK: every enumerated input has a row and no row is stale` (86 rows); a Terraform variable is not one of its surfaces |
| `yarn test:unit` (whole chain) | **exit 1, on two tests that this plan does not touch.** See below |

`yarn test:unit` stops at `turbo run test:unit`. Run with `--continue`, 25 of 27 tasks pass and two fail on one test each:

- `@openvaa/dev-seed`, `tests/integration/default-template.integration.test.ts`, "the integration tier either RUNS or is provably unavailable": 1 failed, 1280 passed, 2 skipped. It fails because the shared local Supabase answers on port 54321 while this worktree has no `.env`. Giving the worktree one would make the tier seed and bulk-delete rows on the shared stack while the orchestrator's full E2E run is in flight, so it was not done. Environmental; not a defect of the tree.
- `@openvaa/frontend`, `src/lib/components/labelWrap.test.ts`, "is not copied into any component as a utility beside `label`": 1 failed, 12341 passed, 33 skipped. It names `apps/frontend/src/lib/admin/components/formField/CheckboxGroup.svelte` and `FormField.svelte`. This phase changes no file under `apps/frontend`; the failure is the base branch's (`a3e7cdd7f`) and is logged in `deferred-items.md`.

The other links of the chain were run on their own and are green (`assert:unit-coverage`, `test:unit:tests`, `test:unit:infra`).

## Deviations from the plan

1. **[Rule 3] The validation options of the tenant-zone run come from the file's mock, not from a per-run `override_resource`.** In a file whose runs share state, the tenant-zone run replaces the existing certificate, and the override's `domain_validation_options` were not applied to the replacement (`Invalid index … local.viewer_validation_options is object with 1 attribute "test.example.org"`); run alone on a fresh state the override worked. The us-east-1 mock certificate of `frontend_service.tftest.hcl` therefore carries both options, the domain's and the wildcard's, and only the tenant-zone run reads the second. `run "cdn"` still pins one validation record. The example root's run is `command = plan`, where the options are unknown, so it needs neither.
2. **A mock ARN for `aws_cloudfront_function`** was added to the module test's mock provider: the distribution validates `function_arn`, and a mock's random string is refused (`invalid ARN: arn: invalid prefix`).
3. **`viewer_aliases` is compared through `tolist()`** in both test files: the output is a tuple, and a tuple never equals `tolist([...])`.
4. **ESLint.** `yarn lint:check` does not lint `infra/` (it is not a workspace), and the repository's ESLint config has no entry for non-module scripts under `infra/`. Run by hand, ESLint gives `viewer-host.js` one warning and no error (`'handler' is defined but never used`), which is the shape the CloudFront runtime requires. No inline disable was added.
5. **`yarn test:unit` is not green as a whole**, for the two reasons above; neither is in this plan's reach.

## Contract for 264-03

The function is named `${local.name}-viewer-host`, that is `<name_prefix>-<environment>-viewer-host` (`openvaa-test-viewer-host` in the module test, `openvaa-example-viewer-host` in the example root). The deploy role's statement must name exactly this function.

## Note for Phase 265 (assumption 4)

Derive `HOST_HEADER` and `PROTOCOL_HEADER` inside the frontend-service module from `tenant_zone`, the way `PUBLIC_IDENTITY_PROVIDER_TYPE` is derived in `main.tf`, rather than asking each root for them. Take the protocol from the load balancer's `x-forwarded-proto`: the function cannot set that header. Unset `ORIGIN` in `host` mode, since adapter-node reads `HOST_HEADER` only when `ORIGIN` is unset. Whether the load balancer overwrites a viewer-sent `x-forwarded-proto` is not observed (A9).

## Not observed; the operator's first apply settles each

- A1: that `Managed-AllViewerExceptHostHeader` forwards a header a viewer-request function sets.
- A2: that a CloudFront Function may write `x-forwarded-host` and read `Host`.
- A3: the event shape the function's code and its Node test use (`event.request.headers[name] = { value, multiValue }`, lower-case names).
- A10: the timing of the certificate replacement and of the distribution update, and that the domain is served throughout.
- That the real `terraform plan` of staging shows no change with `tenant_zone` unset (the pull-request plan workflow).

No tracked `terraform.tfvars` assigns `tenant_zone`; `task-environment.json` is unchanged.
