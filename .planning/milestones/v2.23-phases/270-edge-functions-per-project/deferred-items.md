# Phase 270: deferred items (out of scope for the plan that found them)

## Found by 270-07 (2026-12-17)

### `infra/modules/frontend-service` Terraform module test is red on this branch

- **Found:** pinned Terraform 1.17.2 (checksum-verified), `infra/scripts/terraform-checks.sh test-modules`, on `2facd787c` with only a new file under `infra/modules/supabase/tests/` added. The frontend-service module was untouched.
- **Result:** `tests/frontend_service.tftest.hcl`: 12 passed, 4 failed, 43 skipped.
  - `environment_split`: `length(output.task_environment_names) == 17`, actual 18.
  - `identity_provider_idura` and `omit_removes_an_entry`: also fail on counts.
  - `host_mode_from_the_tenant_zone`: the `aws_ecs_task_definition.app` precondition reports "Missing: BODY_SIZE_LIMIT", and the 43 runs after it are skipped.
- **Cause (read, not fixed):** `1323db71e feat(247-01): raise the server request-body limit for question imports` (v2.21, brought in by the 2026-12-17 rebase) added `BODY_SIZE_LIMIT` to `task-environment.json` as a `value` entry. The module test's counts and `environment_values` were not updated.
- **Effect:** `test-modules` stops at this module. It never reaches `infra/modules/supabase`, so 270-07 ran that module directly (`init -backend=false -lockfile=readonly` + `terraform test`, 34/34). CI's `infra-validate` job, if it runs `test-modules`, is red for the same reason.
- **Owner:** v2.21 (`feat/admin-content-editing`) or 270-10's gate run. Fix the counts and add `BODY_SIZE_LIMIT` to the test's `environment_values` (or upstream's fix, if it exists, arrives with the next rebase).
- **Resolved (270-10, 2026-12-18):** v2.21's `8fcc40a50` fixed the three count assertions; `ae522e69b` gave this branch's `host_mode_from_the_tenant_zone` run its `BODY_SIZE_LIMIT`, its 18-entry count and its own `state_key`, which also cured `cdn` (the host-mode apply had left the wildcard SAN in the shared state). `test-modules`: 59/59, 23/23, 34/34.
  status: acknowledged
