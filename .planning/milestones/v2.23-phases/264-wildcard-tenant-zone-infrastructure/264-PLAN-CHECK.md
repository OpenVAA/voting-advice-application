# Phase 264 plan check: issues to fix in the plans

Result: 4 blockers, 4 warnings. Design, coverage and contracts hold; the blockers are verify or proof steps that cannot go green or prove nothing.

## Blockers

**B1. The before/after plan capture is not deterministic** (plans 01 `<toolchain>` and Task 3 verify; 02 Task 2 verify). A mock provider gives an unpinned computed attribute a fresh random string each run. Observed on an untouched tree: `prefix_list_id` in `infra/envs/example/aws`, `instance_size` in `infra/envs/example/supabase`; `infra/bootstrap` and `infra/modules/pipeline-roles` are stable.

Fix: in 264-01 `<toolchain>` "Plan capture", add: take every baseline twice on the untouched tree; the leaf paths at which the two differ are that root's noise set, saved as `$TF_SCRATCH/<label>.noise.json`; replace the value at each of those paths with `"<mock>"` in every capture of that root, baseline and after alike; the noise set is fixed from the untouched tree, never extended after a change, and listed in the SUMMARY. Control of the capture: with Task 2's unset-pin mutation in place (the alias list always holding a wildcard literal), capture once more and see the `diff` non-empty, then revert. In 264-02 Task 1, the capture is "taken twice, with its noise set".

**B2. The example-root tenant-zone runs assert on resources a root test cannot reach** (01 Task 3, 02 Task 2). Root tests read module outputs only (`infra/envs/example/aws/tests/plan.tftest.hcl` says so).

Fix in 264-01: Task 2 adds two module outputs in `outputs.tf`, `viewer_aliases` (`local.viewer_names`) and `viewer_host_function_name` (`one(aws_cloudfront_function.viewer_host[*].name)`, null when unset); the roots' `outputs.tf` stay untouched; add `infra/modules/frontend-service/outputs.tf` to `files_modified` and Task 2 `<files>`. Task 3 asserts `module.frontend.viewer_aliases == ["vaa.example.org", "*.<zone>"]` and that `module.frontend.viewer_host_function_name` is the `-viewer-host` name.

Fix in 264-02: Task 1 adds a module output `redirect_allow_list` (`split(",", local.auth_origin.uri_allow_list)`, not secret) and `infra/modules/supabase/outputs.tf` to the files; confirm the parity gate's "one owner per key" rule stays green with it. Task 2 asserts `module.supabase.redirect_allow_list` equals the four-entry list.

**B3. The bootstrap root's policy proofs are vacuous** (03 Task 2 and must_haves truth 2). `infra/bootstrap/tests/deployments.tftest.hcl` mocks `aws_iam_policy_document` with a constant `json`, so every policy there is an empty statement list, and its assertions can read module outputs only. The real JSON is rendered only in `infra/modules/pipeline-roles`, whose capture is deterministic.

Fix in 264-03 Task 1: capture the baseline plan of `infra/modules/pipeline-roles` as `$TF_SCRATCH/roles-before.plan.json` (real rendered policy JSON) and of `infra/bootstrap` as `bootstrap-before.plan.json`. After green: capture `roles-after.plan.json` restricted to the baseline's run names; `diff` is empty; control: the new tenant-zone run's `deploy_edge` and `deploy_dns` policy differ from `policy_sizes`'s. Add an output `tenant_zone` (the zone the deploy role is granted, null when none) in `outputs.tf` and add that file to the files. Append `&& diff "$TF_SCRATCH/roles-before.plan.json" "$TF_SCRATCH/roles-after.plan.json"` to Task 1 verify.

Fix in 264-03 Task 2: behaviour 1 becomes "`module.pipeline_roles["<entry>"].tenant_zone` equals the entry's value and `module.pipeline_roles["staging"].tenant_zone == null`; this proves the wiring, the policy content is proven by the module's own tests". Behaviour 2 becomes "a root validation on `var.deployments`, `expect_failures = [var.deployments]`". Delete the sentences claiming the rendered policy JSON in the bootstrap root is byte-identical or differs. Reword truth 2 to: "the plan of the pipeline-roles module's existing test runs, which render the real policy JSON, is identical to the capture taken before this plan's first change".

**B4. `yarn -s` is not a Yarn 4 flag** (04 Task 1 verify). It exits 1, and with `2>/dev/null` the count is 0.

Fix: use `yarn playwright test -c ./tests/playwright.config.ts ./tests --list --project auth-service-contract`.

## Warnings

**W1. Verify commands assume state the plans never set up.** Add to 264-01 `<toolchain>`: first, in the worktree, `yarn install --immutable && yarn build`. `TF_SCRATCH` is one absolute path under the session scratchpad, written out in the SUMMARY. Every `<automated>` command of plans 264-01 to 264-04 is run as `export TF_SCRATCH=<that path> TF_CLI_CONFIG_FILE=$TF_SCRATCH/terraformrc PATH=$TF_SCRATCH/bin:$PATH; <command>`. If a baseline capture is missing, retake it from a detached checkout of the plan's starting commit outside the worktree and say so in the SUMMARY. (A ready Terraform 1.17.2 and provider mirror already exist at `/tmp/claude-0/s/153270912476/scratchpad/tf` with `bin/`, `mirror/`, `terraformrc`; the executor may use it if present, else build its own.)

**W2. Two weak reds in 01 Task 2.** After the set run's first red (a reference error), add one mutation of the set pins: drop the wildcard from `aliases` with the zone set, see the tenant-zone run fail on its alias assertion, revert. Reword the unset pin on `subject_alternative_names` to "holds no wildcard name" (null versus `[]` is settled by the plan capture).

**W3. Two always-true verify clauses.** 04 Task 1: replace the `--numstat | wc -l` clause with `test "$(git diff HEAD~1 -U0 -- apps/supabase/supabase/config.toml | grep -E '^[+-][^+-]' | grep -v -E '^[+-][[:space:]]*#' | grep -c -v additional_redirect_urls)" -eq 0`. 04 Task 3: replace `grep -c 'probe-hosted.mjs'` with `grep -q '^### Applying a tenant zone' infra/README.md`.

**W4. Plan 02 lists 19 files.** Move its Task 3 (the parity gate, fixtures and docs) into its own plan between 02 and 03, renumbering nothing else (call it `264-02b` or renumber consistently), or accept and note it.
