---
phase: 270-edge-functions-per-project
plan: 07
subsystem: deployment wiring (Supabase Terraform module, function templates)
tags: [terraform, edge-functions, multi-tenant, host-mode, mail]
requires: [270-06]
provides:
  - the Supabase module sends PROJECT_RESOLUTION=host and ADMIN_ORIGIN=https://<central_host_label>.<tenant_zone> exactly when tenant_zone is set, and MAIL_REPLY_TO exactly when mail_reply_to is set
  - new module inputs central_host_label (default admin, frontend-service's validation) and mail_reply_to (optional bare address)
  - infra/modules/supabase/tests/function_secrets.tftest.hcl (8 runs)
  - functions/.env.example documents PROJECT_RESOLUTION, ADMIN_ORIGIN and MAIL_REPLY_TO
affects: [270-08, 270-09, 270-10]
tech-stack:
  added: []
  patterns:
    - "a conditional function secret built as `cond ? [] : [{ name, value }]` in the resource and the same condition in the `function_secret_names` local, in the same order"
key-files:
  created:
    - infra/modules/supabase/tests/function_secrets.tftest.hcl
    - .planning/workstreams/multi-tenant/phases/270-edge-functions-per-project/deferred-items.md
  modified:
    - infra/modules/supabase/function-secrets.tf
    - infra/modules/supabase/variables.tf
    - apps/docs/src/routes/(content)/developers-guide/deployment/hosted-settings/+page.md
    - apps/supabase/supabase/functions/.env.example
    - apps/supabase/supabase/config.toml
decisions:
  - "Operator round at its stars: Q4 ★ (MAIL_REPLY_TO, module-only), Q8 ★ (a) confirmed (ADMIN_ORIGIN from central_host_label), Q9 ★ (the mode follows tenant_zone; nothing applied). No stop item."
  - "mail_reply_to validation: null or one bare address (no display name, no angle brackets, no whitespace), checked by a regex."
  - "Root .env.example unchanged: assert-env-pair-registry derives neither PROJECT_RESOLUTION nor ADMIN_ORIGIN as a same-name pair (7 pairs, 0 violations)."
metrics:
  duration: ~40 min
  completed: 2026-12-17
---

# Phase 270 Plan 07: deployment wiring Summary

The Supabase Terraform module, the one writer of the Edge Function secrets, now sends `PROJECT_RESOLUTION=host` and `ADMIN_ORIGIN=https://<central_host_label>.<tenant_zone>` exactly when `tenant_zone` is set. That is the rule the frontend-service module applies to the task, with the same `central_host_label` default (`admin`) and validation. The module sends `MAIL_REPLY_TO` exactly when the new optional `mail_reply_to` is set. The local function template documents all three. **Nothing was applied, and no root changed.**

## Operator round

No box changed; Q8 (a) is confirmed. This plan applies Q4 ★, Q8 ★ (a) and Q9 ★. No stop item applies. The stop item Q9 "apply to staging" was not ticked, and no `terraform plan` or `apply` ran against any backend.

## Tasks

| Task | Name | Commit | Files |
| ---- | ---- | ------ | ----- |
| 1 | The module sends the mode and the default contact | `0b185ec2d` | `function-secrets.tf`, `variables.tf`, `tests/function_secrets.tftest.hcl` (new), hosted-settings page |
| 2 | The local templates | `545fab1c8` | `functions/.env.example`, `config.toml` |

Both commits were pushed fast-forward to `origin/feat/multi-tenant-foundations`.

## What changed

- **`variables.tf`**
  - `central_host_label`: string, default `"admin"`, validated by the regex `^[a-z0-9]([a-z0-9-]*[a-z0-9])?$` (as frontend-service). It is read only when `tenant_zone` is set.
  - `mail_reply_to`: string, default null, not sensitive. The validation accepts null or one bare address. Its description says to set it to the deployment's static `admin.email`.
- **`function-secrets.tf`**
  - After the identity-provider entries: `var.tenant_zone == null ? [] : [PROJECT_RESOLUTION=host, ADMIN_ORIGIN=https://${var.central_host_label}.${var.tenant_zone}]`, then `var.mail_reply_to == null ? [] : [MAIL_REPLY_TO]`.
  - `function_secret_names` uses the same conditions in the same order.
  - The header paragraph says when each is sent. It also says the mode and the central host follow `tenant_zone` and `central_host_label` as the frontend task's do, and that the `https://*.<tenant_zone>` redirect entries in `settings.tf` admit the Admin App link.
  - `grep -c "PROJECT_RESOLUTION\|ADMIN_ORIGIN\|MAIL_REPLY_TO" function-secrets.tf` prints 6.
- **Hosted-settings page**
  - Three rows were added to the reference table, one sentence each: `PROJECT_RESOLUTION`, `ADMIN_ORIGIN` and `MAIL_REPLY_TO`. Prettier realigned the whole table, hence the large diff.
  - The `tenant_zone` paragraph now says the same zone puts the functions in host mode, that the root's `central_host_label` must match the AWS root's, and that a project needs a verified primary host before such a root is applied.
- **`functions/.env.example`**, "Project + site" block:
  - `PROJECT_RESOLUTION=` (empty = single).
  - `ADMIN_ORIGIN=`: read in host mode only and required there; locally `http://admin.localhost:5173`.
  - `PUBLIC_PROJECT_ID`: single mode only.
  - `SITE_URL`: needed by every operation in both modes; in host mode it gives the scheme and port.
  - The SMTP block gains `MAIL_REPLY_TO=first.last@openvaa.org`, which is the upstream static `admin.email`.
- **`config.toml`**: the `[edge_runtime.secrets]` comment names the three functions that read `PUBLIC_PROJECT_ID` in single mode. No setting changed.

## Terraform test: pinned 1.17.2, red then green

- **The binary.** `terraform_1.17.2_linux_amd64.zip` and `terraform_1.17.2_SHA256SUMS` came from `releases.hashicorp.com/terraform/1.17.2/` into the session scratchpad.
  - `sha256sum -c` printed OK. The sum is `e6f16b2f0b137ee5729caa8c4e79a3bae4ee261acd198a1fcfa8584a6296605b`.
  - `terraform version` printed `Terraform v1.17.2 on linux_amd64`.
  - Every command ran with `CHECKPOINT_DISABLE=1` and the binary first on `PATH`.
- **`test-modules` is blocked by a failure that predates this plan.** It stops at the first module, `infra/modules/frontend-service`, whose test is red: 12 passed, 4 failed, 43 skipped, "Missing: BODY_SIZE_LIMIT". The cause is v2.21's `1323db71e` (247-01); details are in `deferred-items.md`. This plan does not touch that module.
  - The supabase module was therefore run directly with `terraform -chdir=infra/modules/supabase init -backend=false -lockfile=readonly` + `terraform test`. The tracked lock file did not change.
- **Red.** The new test file was added before the module change: 28 passed, 5 failed, 1 skipped.
  - Failed: `tenant_zone`, `tenant_zone_with_a_central_host_label`, `mail_reply_to`, `both`, and `mail_reply_to_refuses_a_non_address` (missing expected failure).
  - Skipped: `central_host_label_refuses_a_dotted_or_upper_case_label`.
- **Green.** After the module change: `Success! 34 passed, 0 failed`. That is the existing 26 runs of `settings.tftest.hcl` and `legacy_keys.tftest.hcl` plus the 8 new ones.
- `terraform fmt -check -recursive infra`: exit 0.

## Infra unit tests

- **Red.** `yarn test:unit:infra` failed once the module named the three secrets but the page did not list them: `hosted-settings-reference.test.ts` "lists every hosted setting the Supabase module writes…", 1 failed, 1078 passed.
- **Green.** After the page listed them: 1079/1079.
- **Root copies.** `infra/scripts/rootCopies.test.ts` is part of that run and green. `git diff --name-only 2facd787c..HEAD -- infra/envs` prints nothing, so no root changed.

## Template guards and gates

- `yarn assert:edge-function-env`: 11 required names, 0 violations. `PROJECT_RESOLUTION`, `ADMIN_ORIGIN` and `MAIL_REPLY_TO` are not `requireEnv` reads.
- **`yarn assert:env-pair-registry`: 7 pairs derived, 0 violations.** Neither `PROJECT_RESOLUTION` nor `ADMIN_ORIGIN` is derived as a pair, so the root `.env.example`'s `# PROJECT_RESOLUTION=single` line was left as it is. That is the guard outcome the plan asks to record.
- `yarn assert:edge-env-defaults`: 2 of 2 checks live, 0 violations.
- On the Task 2 tree:
  - `DENO_CERT=/root/.ccr/ca-bundle.crt yarn test:unit` (which includes `test:unit:tests` and `test:unit:infra`): exit 0, 27/27.
  - `yarn typecheck`: 25/25.
  - `yarn lint:check`: exit 0.
  - `yarn format:check`: exit 0.

## SITE_URL and ADMIN_ORIGIN reach every hosted and local function

The orchestrator asked for this check because 270-05 made `send-email` answer 500 when `SITE_URL` is unset.

- **Hosted (the Terraform module).** `SITE_URL = var.public_origin` is in the fixed, unconditional block of `supabase_edge_function_secrets.this`. `public_origin` has no default and must match `^https://…`, so every root that plans sends `SITE_URL` to every function. `PUBLIC_PROJECT_ID` is in the same block (non-nullable). `ADMIN_ORIGIN` is sent with `PROJECT_RESOLUTION=host` under the same condition, so a host-mode deployment always gets both.
  - **No hosted deployment regresses on `SITE_URL`.**
  - One caution: the hosted-settings row for `SITE_URL` says "sent only when the root sets `public_project_id`". Since `public_project_id` is non-nullable this is always true; the wording is a leftover from the resource's old `count`. Left for 270-09.
- **Local template.** `functions/.env.example` sets `SITE_URL=http://localhost:5173` and now carries `ADMIN_ORIGIN=` (empty, unread in single mode).
- **The E2E Edge file.** The wrapper writes `SITE_URL=http://127.0.0.1:$FRONTEND_PORT` into `edge.env` (`tests/scripts/e2e-run.sh` ~918), so the default single-mode run is unaffected.
- **A bare local stack with no `functions/.env`.** The docs tell developers to copy the template. Without the copy, `send-email` now 500s on `SITE_URL`, but it already needed the required `SMTP_HOST`/`SMTP_PORT`/`SMTP_FROM` from that file, so this is not a new failure mode. `scripts/stack-slot.sh` also already tells a slotted checkout to set `SITE_URL` in that file.
- **Downstream deployment (`deploy-nuortenvaalikone`).** It has no `tenant_zone`, so it stays in single mode and is sent neither `PROJECT_RESOLUTION` nor `ADMIN_ORIGIN`. Its root already passes `public_origin`, so it keeps getting `SITE_URL`. `central_host_label` and `mail_reply_to` have defaults, and no upstream root changed, so its root copy stays equal to staging's.

## Recorded for 270-09 and 270-10

- **The hosted Reply-To fallback is inert until a root passes `mail_reply_to`.** No Supabase root passes it in this phase. On a hosted deployment, a project with no explicit contact therefore sends no Reply-To.
  - Wiring it through staging's, example's and scratch's roots would keep this repository's `rootCopies.test.ts` green. But the downstream deployment's root-copy test compares its copy with staging's as text and would fail its deploy checks until its copy followed, which this phase does not ask of it.
  - 270-09 documents it and 270-10 hands it to the operator.
- **No root passes `central_host_label` either.** A deployment whose AWS root sets a label other than `admin` must pass the same value to its Supabase root before it sets `tenant_zone`. The hosted-settings page says so; 270-09 should repeat it in the deployment guide.
- **Applying is an operator touchpoint (Q9).** A deployment that sets `tenant_zone` and applies this module puts its functions in host mode, which refuses its projects until each has a verified primary host. The order is primary host first, then apply.
- **For 270-10's `test-modules` gate.** It will hit the frontend-service failure in `deferred-items.md` before it reaches the supabase module. Fix that test or run each module directly.

## E2E

**None, per operator ruling 2026-12-17; the plan also names none.** No served code changed. The E2E wrapper copies only named variables from the template, so the default run's Edge file is unchanged; 270-08 adds `MAIL_REPLY_TO` and `ADMIN_ORIGIN` to the opt-in run's file only. Expected delta: 0.

## Deviations from Plan

### Pending operator review

1. **`test-modules` was not used for the red/green; the supabase module was run directly.** The plan's command stops at the frontend-service module's test, which fails for a reason that predates this plan (`deferred-items.md`). The direct run is the same `init -backend=false` + `terraform test` that `test-modules` performs for that module, with the lock file read-only.
2. **Two runs beyond the plan's list in `function_secrets.tftest.hcl`.**
   - `central_host_label_without_tenant_zone`: the label alone sends neither secret.
   - A `managed_function_secret_names` agreement assertion in four runs.
3. **New file `deferred-items.md`** for the frontend-service module failure: logged, not fixed, per the scope rule.
4. **The `tenant_zone` paragraph of the hosted-settings page gained two sentences** (the host-mode switch and the primary-host-first order). The plan asked only for the three rows; the paragraph's sentence "`SITE_URL` stays the public origin" would otherwise have read as the whole effect of `tenant_zone` on the functions.
5. **The orchestrator's instructions overrode the plan's execution constraints.** Each commit was pushed, STATE and ROADMAP were updated by hand, and E2E runs were skipped per the 2026-12-17 ruling.

## Known Stubs

None.

## Threat Flags

None beyond the register.

- **T-270-21:** nothing applied; the docs state the order.
- **T-270-22:** the same `tenant_zone` rule as frontend-service, and the same `central_host_label` default and validation.
- **T-270-SC:** no provider, module or package version changed. The lock file was read-only.

## Self-Check: PASSED

- `infra/modules/supabase/tests/function_secrets.tftest.hcl` and `deferred-items.md` exist.
- The commits `0b185ec2d` and `545fab1c8` are on `origin/feat/multi-tenant-foundations`.
