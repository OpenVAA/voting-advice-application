# Phase 274: plan check

**Checked:** 2026-12-21, at `f9e295349`. Read-only: CLI help, git, and `playwright --list`. A trial listing of `776c54572` was made in the session scratchpad and removed afterwards.
**Plans:** 274-01 to 274-07. **Verdict: REVISE.** There are 3 blockers, 11 warnings and some info items. All 3 blockers are small, local edits to 274-04 and 274-05. The structure, the dependencies, requirement coverage, the operator's locked answers (S1, S2, S5, S6) and the canonical move all hold.

## Checked and sound

- **Supabase CLI.** The version is 3.3.0. `db reset` has `--no-seed` and `--version`, `migration up` exists, and `--workdir` is "the directory containing your supabase/ folder", so `--workdir apps/supabase` is correct.
- **Migrations.** `00001`–`00037` at `1fe3f8ec2` are byte-identical to the tip's. `git diff --name-status origin/akita-ship-wip HEAD -- migrations` shows only `A 00038`–`00046`. `[db.migrations] schema_paths = []`.
- **config.toml.** Between the base and the tip, only comments changed, plus the `*.localhost` redirect pair and the `[functions.support-notify]` block.
- **The shared stack.** There is no `.stack-slot`, and `project_id = "openvaa-local"` in both trees. `db:stop` is `supabase stop` without `--no-backup`, so the volume is kept.
- **The full run uses the upgraded database.**
  - With `--no-db-reset`, the wrapper only runs `yarn db:start` (`e2e-run.sh:1493`).
  - Its closing restore is `yarn db:stop` and then `yarn db:start` (`:1157`, `:1163`), which keeps the volume.
  - It replaces the edge runtime with `functions serve … --env-file edge.env`, whose `PUBLIC_PROJECT_ID` is the E2E project (`:52-53`, `:1709`). So the id 274-05 exports does not leak into 274-06.
  - The order 04 (reset, gates) → 05 (37 → 46) → 06 (no reset) → 07 (reset) is consistent.
- **Frontend environment.** It is read at run time (`apps/frontend/src/env.ts` `defineEnvVars`, "read at run time rather than inlined"). One tip build therefore serves the fresh `PUBLIC_PROJECT_ID`.
- **The overlay build is not a cache replay.** Turbo hashes `instance/staticSettings.json` for `app-shared` and `instance/messages|static|admin/**` for the frontend.
- **Plants.** P1–P4 each patch one file under `apps/frontend/src` and never touch the spec. All 8 patches pass `git apply --check` today. The two-project titles, `answers crossed` (spec `:445`) and `bare 404` (`:764`) are as the verdicts assume.
- **Plant verdicts.** `e2e-spec-verdict.mjs` accepts `--passed <basename>`, `--passed-test`, `--failed-test` and `--failure-contains`, and a bare call checks that every test passed.
- **Run artefacts.** `wrapper-exit`, `exit`, `preflight-failures` and `env-posture.txt` (`frontend_mode`, `edge_mode`, `instance`, `no_deps`, `observed_*`) exist as the verify commands read them. Earlier opt-in runs show `observed_skipped=0`.
- **Canonical move.**
  - My grep of the tree (outside `.planning/`) for scratch names and paths finds exactly the files 274-02 lists, plus `CLAUDE.md:52`, which is handed back.
  - No existing `testMatch` would collect the new file names: every regex names its file, and `fileMatch` is anchored.
  - The spec imports (`../../fixtures/…`) stay valid at the same depth.
  - The title-normalising `sed` works on real `--list` output in both a UTF-8 and the C locale.
  - `INVITATION_ADDRESS_PREFIXES` exists and is frozen, and the three new prefixes clash with no member.
- **SC4.** Re-measured today: `origin/akita-ship-wip` is `1fe3f8ec2`, and XC-4, SRV-1 and XC-56 are ancestors of both the base and HEAD.
- **Docs.** Every research gap (F9, F10) has a task: the resolution-modes lead, the subdomain procedure, the contract link, the upgrade passage, five functions, `support-notify` in the `verify_jwt` sentence and at `edge-functions :19`, the `components` lines, the `database` counts, and the STATE and PROJECT.md corrections.
- **Who edits the records.** No executor plan (01–05) touches CLAUDE.md, STATE, ROADMAP or REQUIREMENTS. 06 and 07 are the orchestrator's.

## Blockers

**B1 [upgrade recipe] The Edge Functions' environment is not part of the proof (274-05 Tasks 2–3).**
- The local functions read the gitignored `apps/supabase/supabase/functions/.env`, not the root `.env` (`backend/edge-functions/+page.md:42-49`).
- The worktree `tmp/274-v221` will have no such file. v2.21's `account-access` and `send-email` then run without `SMTP_*` and `SITE_URL`.
- The main checkout's file is a copy of `.env.example`, with `PUBLIC_PROJECT_ID=00000000-…-0001`. On the upgraded database that project does not exist until the 274-06 bridge. It competes with the exported fresh id through `[edge_runtime.secrets]`.
- As a result, the `before` and `after` recovery mail (`mail.json`) and `edge-log.txt` reflect the harness, not the upgrade. "No setting change" is shown for the frontend environment only, never for the function secrets.
- **Fix:**
  - In Task 2, write one `tmp/274-upgrade/functions.env`: the key set of `git show 1fe3f8ec2:apps/supabase/supabase/functions/.env.example`, the values from the main checkout's file (never printed), and `PUBLIC_PROJECT_ID` set to the fresh id.
  - Install it as `functions/.env` in the worktree before its `yarn db:start`. In Task 3, back up the main checkout's file, install the same file, and restore the backup at the end of 274-05.
  - Record its `sha256` before and after and assert they are equal.
  - Assert that the recovery's `call` log line carries `project` equal to the fresh id in `after`.

**B2 [verify contradicts the migrations] 274-05 Task 3 `cmp -s before/deployment-settings.json after/deployment-settings.json` fails on a correct upgrade.**
- `00038:34-40` adds `tenant_zone`, `reserved_subdomains` and `default_served_entity_types` to `private.deployment_settings`, and `00041:58-59` adds `default_features`.
- A dump of the full row differs by design. The must-have's "`deployment_settings` … unchanged" and allowlist A9 ("columns with their defaults") contradict each other, and Task 1 does not say which columns the snapshot writes.
- **Fix:** specify in Task 1 that the snapshot writes:
  - `deployment-settings.json` with v2.21's column set only, enumerated from the schema at `1fe3f8ec2`;
  - `deployment-settings-added.json` with the four new columns, matched by `compare.sh` to A9 with their expected defaults (`NULL`, `{}`, the 00038 default, `{llm}`);
  - `project.json` the same way (`status` `active`, `locales` NULL, `features` NULL under A9).

**B3 [verify cannot pass] 274-04 Task 2 step 4: `git archive 776c54572 tests | tar -x -C tmp/274-base` produces no listing.**
- I reproduced it: 0 tests. At `776c54572` the tests import `../../../../apps/frontend/src/lib/cookies/index` (58 such imports into `apps/frontend`, 3 into `packages`). They also read `apps/frontend/messages/**` and `functions/.env.example`, and use the frontend's `#lib` imports.
- A full-tree extraction (`git archive 776c54572 | tar -x`) lists **1199**, and its title set (line and column dropped) is **equal** to the tip's. So A2 holds, but only with the whole tree.
- **Fix:** `git archive 776c54572 | tar -x -C tmp/274-base` (the whole tree, inside the repository so the root `node_modules` resolve), then `cd tmp/274-base/tests && npx playwright test --list --grep-invert @probe`. Alternatively use `git worktree add tmp/274-base 776c54572`.

## Warnings

**W1 [snapshot observes nothing for A1] Wrong routes in D-13 and 274-05 Task 1.**
- `/help` and `/candidate/login` exist at neither the base nor the tip. Both answer 404 in `before` and in `after`, so they show nothing.
- The support change is visible on:
  - `/contestant/login` (`ContactSupport` at the tip);
  - `/contestant/help` (`ContactSupport` at the base);
  - `/admin/login` (tip).
- **Fix:** snapshot `/contestant/login`, `/contestant/help` and `/admin/login`, plus `/about` or `/info` for the voter side, and name these paths in allowlist A1.

**W2 [recipe gap] `grant-project-admin.sql` needs an existing, confirmed user.** At `1fe3f8ec2` (`:5`, `:81-90`) it exits 3 with "no user has the address", and 274-05 Task 2 creates no user. **Fix:** create the admin first through the Auth admin API (`POST /auth/v1/admin/users`, `email_confirm: true`, with the stack's secret key read without printing it). Then run the script with `ADMIN_EMAIL` and `PUBLIC_PROJECT_ID` in the environment, as its rule 2 requires (never `-v`).

**W3 [cross-plan contract] `snapshot.sh` takes no project id.**
- 274-06 calls `snapshot.sh after-bridge <DB_URL> --db-only`.
- 274-05 deletes `tmp/274-upgrade/deployment.env` at its end, and after the bridge the database holds the fresh project and `…0001`.
- **Fix:** give the script the interface `snapshot.sh <label> --db-url … --project-id … [--origin …] [--db-only]`, scope every database file to that id, and have 274-06 pass the id recorded in `274-UPGRADE-PROOF.md`.

**W4 [bridge claim inaccurate] D-17 / 274-06 Task 1 say "every INSERT is ON CONFLICT; the deployment's rows are unchanged". This is incomplete:**
- (a) `storage_config` and `deployment_settings` use `DO UPDATE` (`seed.sql:20`, `:35`). They overwrite the deployment's values, which stay equal only because 274-05 chose seed.sql's values.
- (b) `seed.sql:224-231` is an unconditional `UPDATE auth.users` over every user, the deployment's admin and the dev-seed users included. No `after-bridge` file covers it, and on GoTrue it hides NULL-column scan errors.
- (c) Inserting the `…0001` project fires `record_audit` (`00042:334`) and adds an audit row.
- **Fix:** before the bridge, count the deployment's users with NULL in those six columns and record it (expect 0). Reword D-17 to say exactly which statements write.

**W5 [A6 too narrow] 274-06 Task 1 step 4.**
- It greps `tests/tests/teardown` and `tests/global-teardown.ts`, which do not exist (the hooks live in `tests/tests/setup/**`, `tests/global-setup.ts` and `tests/tests/utils/supabaseAdminClient.ts`).
- It only looks for `seed_` sweeps. A third project in account `…0001` also bears on account and global admins, whose Admin App picks "the first project … by stored name and then id" (`namedProjectHandle.ts:97`). v2.21's bootstrap names the project `Default Project`, the same name as the seed's.
- **Fix:** grep the real paths, set `BOOTSTRAP_PROJECT_NAME` to a distinct name, and list the admin-landing specs read.

**W6 [wave 2 shares one working tree] 274-02 and 274-03 run in parallel in the same checkout.**
- Both run `yarn workspace @openvaa/docs build` into the same `.svelte-kit` and `build` directories.
- Both run `yarn lint:check` and `yarn format:check` over the whole tree (`prettier --check .`), so each sees the other's uncommitted edits.
- 274-02 makes four E2E runs on a 4-CPU host while 274-03 builds.
- **Fix:** add `depends_on: ["274-02"]` to 274-03, or run wave 2 sequentially.

**W7 [A4 half-checked] Nothing confirms that v2.21's functions are the ones served.** `migration list` = 46 from the worktree proves the shared volume, not the edge runtime's source tree. **Fix:** record the status of `/functions/v1/support-notify` in `before` (absent at v2.21) and in `after`, and the edge-log form (A6).

**W8 [plant verify] 274-07 Task 2's verify reads neither `wrapper-exit` nor `exit`.** A status 9 means the stack was not restored before the next plant. 273's red runs read `wrapper-exit=1` and `exit=1`. Separately, the rule that turns a predicted-green test (6) or (7) into `--failed-test` "after reading" names no acceptable failure text in advance. **Fix:**
- Assert `wrapper-exit` = 1 and `exit` = 1 for each plant run.
- Pre-state which texts count as the plant's own reach, for example (7) under P1: a data-load error or a ticket in the wrong project. A timeout never counts.

**W9 [scope] Two plans carry a lot.**
- 274-02 touches about 15 distinct files (counting each `git mv` once) and makes 4 E2E runs.
- 274-05 Task 3 bundles the upgrade, the `after` snapshot, the comparison, a Terraform download and test, the overlay build, the clean-up and the HUMAN-UAT item: nine steps.
- **Fix:** split 274-05 Task 3 into one task for the upgrade and comparison and one for the Terraform check, the overlay build and the UAT item.

**W10 [research resolution, dimension 11] `274-RESEARCH.md:729` "## Open Questions (★ = recommended)" carries no `(RESOLVED)` marker.** The questions are settled in CONTEXT (D-01–D-22) and in the round at ★. **Fix:** add the marker with a pointer to CONTEXT, or accept this explicitly.

**W11 [path after a finding] 274-05 Task 3 step 3: when the operator calls an UNLISTED difference a defect, the fix leaves the gates head behind.** A defect fixed in code means 274-04's gates run on an older head, and 274-06's precondition (no code commit since the gates head) then fails with no plan step to recover. **Fix:** "re-run 274-04 Task 2's gates and record the new gates head before making the proof again."

## Info

- **Paths cited wrongly:**
  - 274-05 Task 2 reads `packages/dev-seed/src/cliEnv.ts`; the file is `src/cli/cliEnv.ts`.
  - 274-02 cites `INVITATION_ADDRESS_PREFIXES` at `:63-80`; the frozen list is at about `:111-128`.
- **The env-name check proves little.** `scripts/assert-env-names-current.mjs` is unchanged since `1fe3f8ec2`, so its passing on `deployment.env` says little.
- **Database skill.** Its `:3` has further counts (the "23-member permission enum"), and `:20` says "measured on 2026-11-20". Re-measure or reword both with the headline counts.
- **_scratch README.** Its run-command blocks name the `scratch-` projects. Task 2's grep requires `<project>` placeholders there; say so.
- **Docs file not listed.** 274-07 Task 3 step 2 may edit the deployment page, which is not in its `files_modified`.
- **Load threshold.** "Load below 4" may not be reachable with the stack idle on this host (`273-close-two-project-isolation` started at 4.06).
- **Title check not automated.** 274-06's title comparison is in its action only, not in its automated verify.
- **Mail throttle.** The two recovery mails go to one address, so `before` and `after` must be spaced at least the throttle window apart.
- **husky.** The worktree's `yarn install` runs `prepare` (husky), which writes `core.hooksPath` into the shared repository config (unset today). Use `HUSKY=0`.
- **Deno cache.** The functions at the base import no `npm:`/`jsr:` module the tip lacks, so the edge-runtime cache that `openvaa-stack-up` warms serves both trees.

## Structured issues

```yaml
issues:
  - {plan: "274-05", dimension: key_links_planned, severity: blocker, task: 2, description: "functions/.env (gitignored) not handled: worktree has none; main pins PUBLIC_PROJECT_ID=…0001; mail/edge-log observables confounded; function secrets 'no setting change' unproven", fix_hint: "one functions.env (v2.21 keys, fresh id) installed in both trees, sha256 equal, project in call line asserted"}
  - {plan: "274-05", dimension: task_completeness, severity: blocker, task: 3, description: "cmp of deployment-settings.json before/after fails by design (00038/00041 add four columns)", fix_hint: "snapshot v2.21 columns only + separate added-columns file matched to A9"}
  - {plan: "274-04", dimension: task_completeness, severity: blocker, task: 2, description: "git archive of tests/ only lists 0 tests at 776c54572 (imports apps/frontend/src, messages, #lib)", fix_hint: "extract the whole tree (git archive 776c54572 | tar -x -C tmp/274-base); measured 1199, equal to tip"}
  - {plan: "274-05", dimension: verification_derivation, severity: warning, description: "/help and /candidate/login do not exist; A1 unobserved", fix_hint: "/contestant/login, /contestant/help, /admin/login"}
  - {plan: "274-05", dimension: task_completeness, severity: warning, description: "grant-project-admin.sql needs an existing confirmed user; no creation step", fix_hint: "Auth admin API create with email_confirm"}
  - {plan: "274-05/274-06", dimension: cross_plan_data_contracts, severity: warning, description: "snapshot.sh has no project-id argument; 06 passes none", fix_hint: "--project-id required, files scoped to it"}
  - {plan: "274-06", dimension: verification_derivation, severity: warning, description: "bridge claim omits DO UPDATEs, unconditional UPDATE auth.users, audit trigger", fix_hint: "count NULL auth columns before; reword D-17"}
  - {plan: "274-06", dimension: task_completeness, severity: warning, description: "A6 grep paths do not exist; ignores account/global admin landing by name", fix_hint: "grep real paths; distinct BOOTSTRAP_PROJECT_NAME"}
  - {plan: "274-02/274-03", dimension: dependency_correctness, severity: warning, description: "parallel plans share one tree: concurrent docs builds, prettier over uncommitted edits, E2E under CPU load", fix_hint: "274-03 depends_on 274-02"}
  - {plan: "274-05", dimension: verification_derivation, severity: warning, description: "nothing shows v2.21's functions were served", fix_hint: "support-notify absent before, present after"}
  - {plan: "274-07", dimension: task_completeness, severity: warning, task: 2, description: "plant verify reads no wrapper-exit/exit; post-hoc failed-test rule unspecified", fix_hint: "wrapper-exit=1 exit=1; pre-state acceptable texts"}
  - {plan: "274-02/274-05", dimension: scope_sanity, severity: warning, description: "~15 files + 4 runs; 05 Task 3 nine steps", fix_hint: "split 05 Task 3"}
  - {plan: null, dimension: research_resolution, severity: warning, description: "Open Questions header lacks (RESOLVED)", fix_hint: "mark resolved, point at CONTEXT"}
  - {plan: "274-05", dimension: task_completeness, severity: warning, task: 3, description: "defect-fix path does not re-run gates / reset gates head", fix_hint: "re-run 274-04 Task 2"}
```

## Recommendation

Make 3 small revisions:
- **274-04 Task 2 step 4:** extract the whole tree at `776c54572`.
- **274-05 Tasks 1–3:**
  - function env file;
  - column-scoped settings and project files;
  - real routes;
  - create the admin user;
  - `--project-id`;
  - a functions-served check;
  - the gates-head path after a fix.
- **274-06 Task 1 and wave 2:** the bridge wording and NULL count, the A6 paths, and 274-03 depending on 274-02.

After that the plans deliver CLOSE-01..03 and SC1–SC4 as written.
