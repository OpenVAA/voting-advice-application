---
phase: 264-wildcard-tenant-zone-infrastructure
plan: 03
requirements: [INFRA-01, INFRA-02]
status: complete
completed: 2026-12-13
subsystem: infra
tags: [terraform, iam, pipeline-roles, bootstrap, tenant-zone]
key-files:
  modified:
    - infra/modules/pipeline-roles/variables.tf
    - infra/modules/pipeline-roles/deploy-policies.tf
    - infra/modules/pipeline-roles/outputs.tf
    - infra/modules/pipeline-roles/tests/pipeline_roles.tftest.hcl
    - infra/bootstrap/variables.tf
    - infra/bootstrap/main.tf
    - infra/bootstrap/tests/deployments.tftest.hcl
    - infra/scripts/bootstrap-tfvars.test.ts
    - infra/bootstrap/README.md
    - infra/README.md
---

# 264-03 Summary: the deploy role may apply a tenant zone

A deployment entry that names `tenant_zone` gives its deploy role exactly three additions: `*.<tenant_zone>` among the certificate names, the normalized wildcard record name among the record names, and one statement for the function `<name_prefix>-<key>-viewer-host`. An entry without the field renders the same policy JSON as before.

## Commits

| Task | Commit | Message |
| ---- | ------ | ------- |
| 1 | `e0cf5fdf5` | feat: let the deploy role apply a tenant zone |
| 2 | `e714da843` | feat: carry tenant_zone in the bootstrap deployment map |

Toolchain: `TF_SCRATCH=/tmp/claude-0/s/153270912476/scratchpad/tf264`, as in 264-01.

## Orchestrator assumptions carried by this plan

1. One wildcard host with two pinned paths for the redirect entries.
2. The tenant zone is a strict subdomain of the deployment's `domain`, in the same hosted zone. This is why the wildcard certificate's validation record, `_….<tenant_zone>`, already matches the existing `_*.<domain>` grant, and why no second zone id is needed.
3. This plan is in scope: without it the pipeline cannot apply a tenant zone.
4. `HOST_HEADER`/`PROTOCOL_HEADER` belong to Phase 265.
5. [ASSUMED] behaviours stay marked unobserved.

## Red first, then green

| Assertion | Red | Green |
| --------- | --- | ----- |
| Module run `tenant_zone` before the implementation (run alone) | four `Error: Test assertion failed` (certificate names, record names, the function statement, its sid) and `Reference to undeclared output value` | pass |
| Four refusal runs (the domain itself, a name outside it, a wildcard, a scheme) before the validations | each `Error: Missing expected failure` | pass |
| Extended `run "edge_tag_scope"` (the unset pins) before the output existed | `Error: Reference to undeclared output value`; `Failure! 0 passed, 6 failed.` over the six runs | `Success! 23 passed, 0 failed.` |
| Unset-pin mutation: the function statement made unconditional | `run "edge_tag_scope"... fail`, line 383: "With tenant_zone unset no deploy policy may name a CloudFront Function action or a function resource."; `Failure! 22 passed, 1 failed.` | reverted; 23 passed |
| Bootstrap run `a_tenant_zone_reaches_its_own_entry_only` before the object type held the field | the entry's output is `null`, expected `"tenants.vaa.example.org"` (the object type drops the attribute it does not declare) | pass |
| Bootstrap run `refuses_a_tenant_zone_outside_its_domain` before the root validation | `Error: Missing expected failure` | `Success! 12 passed, 0 failed.` |

The module's file went from 18 to 23 runs, the bootstrap file from 10 to 12. `infra/scripts/bootstrap-tfvars.test.ts` pins the attribute names of the `deployments` type and was extended with `tenant_zone`.

The tenant-zone run asserts, as literals: the three certificate names; the four record-name values, the last `\052.vaa.staging.openvaa.org`; that exactly one statement of the edge policy reaches a function, with the resource `arn:aws:cloudfront::000000000000:function/openvaa-staging-viewer-host`, exactly the six function calls and no condition; that no other policy names a CloudFront action; and every policy within 6,144 characters. Measured with the zone set: the edge policy is 2,199 characters (1,857 unset), the DNS policy 726 (694).

## Unset means the same policy JSON

- `roles-before.plan.json`: `infra/modules/pipeline-roles` on the untouched tree, taken twice, 18 runs, each holding the rendered `policy` JSON of every policy. **Noise set: empty.**
- After, restricted to those 18 runs: `diff roles-before.plan.json roles-after.plan.json` is **empty**.
- Control (`roles-after.all.plan.json`, 23 runs): the `tenant_zone` run's `deploy_edge` and `deploy_dns` policies differ from the `policy_sizes` run's; its `deploy_ecs` policy does not.
- `bootstrap-before.plan.json`: `infra/bootstrap` on the untouched tree, taken twice, 10 runs. **Noise set: empty.** After, restricted to those 10 runs: the diff is **empty**. This holds the root's addresses and planned attributes; the root's test mocks the policy documents, so policy content is proven by the module's capture above. The new run `a_tenant_zone_reaches_its_own_entry_only` plans 93 resources, as the two-entry baseline runs do.

Both baselines were taken at the start of plan 264-01, before any change of the phase; neither root was touched by 264-01 or 264-02.

## Gates on `e714da843`

| Gate | Result |
| ---- | ------ |
| `terraform fmt -check -recursive infra` | exit 0 |
| `terraform-checks.sh validate` | 8 roots |
| `terraform-checks.sh test-modules` | 55 / 23 / 22 passed |
| `terraform-checks.sh plan-examples` | 2 / 1 / 2 passed |
| `terraform-checks.sh test-bootstrap` | 12 passed |
| `yarn assert:no-inline-iam-policies` | 62 `.tf` files, 0 findings |
| `yarn test:unit:infra`, `yarn test:unit:tests` | 975 passed; 536 passed |
| `yarn lint:check`, `yarn format:check` | exit 0 |
| `yarn assert:hosted-settings-parity`; its test | exit 0; 130 passed |
| `config-audit-check.mjs` | OK |
| `yarn test:unit` as a whole | exit 1 on the same two tests as in 264-01, neither in this plan's reach |

## Tracked deployment files

`infra/bootstrap/deployments.auto.tfvars.json` and `infra/bootstrap/example-deployments.json` are unchanged (`git diff --quiet` against the plan's commits). The first holds the live `staging` entry and the downstream's `nuorten-2027`: a value there would be applied by the next bootstrap apply, and no phase may require the downstream deployment to change a setting. The field is documented, and tested through the test files' own variables.

## Deviations from the plan

1. `infra/README.md` § Adding a deployment gained one bullet naming the optional field, beside the new `### Deploy role` sub-section: the list there names every attribute of an entry.
2. The root validation's and the module validations' `endswith` take `coalesce(<zone>, "-")`, so a null zone never reaches the function whichever way the condition is evaluated.

## Not observed; only an apply through the deploy role settles each

- A5: the exact CloudFront Function actions the provider calls. The statement grants create, update, publish, describe, get and delete, and no tagging action.
- A4: that Route 53's IAM condition key sees `*.zone` as `\052.zone`.
- A6: that the plan role's `ReadOnlyAccess` can describe a function.

A grant that is too narrow shows as `AccessDenied` naming the action; the remedy is to widen the one statement or name, re-apply the bootstrap root and run the pipeline again. A by-hand apply of the AWS root with administrator rights is unaffected.
