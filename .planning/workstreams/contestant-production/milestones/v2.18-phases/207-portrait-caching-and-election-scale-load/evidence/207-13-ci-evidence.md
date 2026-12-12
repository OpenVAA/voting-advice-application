# 207-13: the phase's CI evidence run

## Task 1, attempt 1: the source-only commit of the closing tree, scanned and tied to the full run

Recorded 2026-12-09T20:40Z (UTC). No push was made and no hosted system was called. The root `.env` was not
read.

### The precondition

`evidence/207-12-session-2.md` holds `LOAD06_NEEDED=no BOUND=unnamed`, so the phase does not route to another
`--gaps` round and the task runs.

### The tree

`CI_SOURCE_HEAD` is HEAD at the build, the metadata commit of plan 12. `E2E_FULL_HEAD` and `GATES_HEAD` of
`evidence/207-12-full-run.md` are both `c07971dfe543a922981ad97c1918d371ada0cf51` (the full run
`207-final-full-3`, 1018/1018). `git diff --stat E2E_FULL_HEAD HEAD -- . ':!.planning'` lists one path, the
Observations row plan 12 added to the staging Supabase README; no path under `apps/frontend`, `apps/supabase`,
`packages` or `tests` changed (`git diff --name-only` over those four printed nothing), so the full run still
covers every file a Playwright project serves. Six commits lie between the two heads.

ATTEMPT1_CI_SOURCE_HEAD=fc19818f57f07de7ebba4cfb2ff8e752c88888dd
ATTEMPT1_E2E_FULL_HEAD=c07971dfe543a922981ad97c1918d371ada0cf51
ATTEMPT1_TREE_CHANGE_SINCE_FULL_RUN=infra/envs/staging/supabase/README.md | 1 +
ATTEMPT1_TREE_CHANGE_SINCE_FULL_RUN=1 file changed, 1 insertion(+)
ATTEMPT1_TREE_CHANGE_UNDER_SERVED_DIRS=0

The working tree carries uncommitted workstation residue outside `.planning/`: 42 modified files under
`apps/docs` and the untracked `frontend/`, `docs/.svelte-kit/` and one generated `apps/docs` directory (the
residue 207-12-A names). None of it is in the commit: the commit is built from HEAD's tree, never from the
working tree, and untracked paths are absent from `read-tree HEAD` by construction. The real index was not
touched (`git status --porcelain` hashed the same before and after the build).

### The source-only commit

Built by the 190.1.1-27 recipe: `git fetch origin main` (`refs/remotes/origin/main` equals `FETCH_HEAD`), a
temporary index in the session scratch directory (`GIT_INDEX_FILE`), `git read-tree HEAD`,
`git rm -r -f --cached --quiet --ignore-unmatch .planning`, `git write-tree`, `git commit-tree` on the fetched
`origin/main`, and `git update-ref refs/evidence/207/ci`. The recipe removes `.planning` alone; the tracked
`.bg-shell/manifest.json` (content `[]`) stays, as in the published `ci-evidence/189.1.2-final` and
`ci-evidence/190.1.1-final` commits. The message is `ci: phase 207 closing tree at fc19818f5` with the session's
Co-Authored-By and Claude-Session trailers.

ATTEMPT1_PUSH_PARENT=340a200708c28fb7ed078d452138712f3400c789
ATTEMPT1_PUSH_TREE=ab9047507f3bf28e1e3bb2d2d68e6309f10e6752
ATTEMPT1_PUSH_COMMIT=ae0c5fff67cce1030cfd4519099ca22b74ae88c2
ATTEMPT1_PUSH_PLANNING_PATHS=0
ATTEMPT1_PUSH_TREE_MATCHES_HEAD=yes
ATTEMPT1_PUSH_NON_MD_PATHS=4852
ATTEMPT1_PUSH_TOUCHES_NON_MD=yes
ATTEMPT1_PUSH_TARGET_REF=refs/heads/ci-evidence/207-final
ATTEMPT1_BRANCH_ABSENT=yes
ATTEMPT1_MAIN_YAML_TRIGGERS_ON_CI_EVIDENCE=yes
ATTEMPT1_MAIN_YAML_JOB_COUNT=13

Reading: `PUSH_PLANNING_PATHS` is `git ls-tree -r --name-only PUSH_COMMIT -- .planning | wc -l`.
`PUSH_TREE_MATCHES_HEAD` is from `git diff --quiet HEAD PUSH_COMMIT -- . ':!.planning'` (status 0).
`PUSH_NON_MD_PATHS` counts the paths not ending in `.md` of `git diff --no-renames --name-only PUSH_PARENT
PUSH_COMMIT` (5383 paths in all), so `paths-ignore` cannot drop the run. `BRANCH_ABSENT` is from
`git ls-remote origin refs/heads/ci-evidence/207-final`: status 0, no output. The trigger and the job count are
from parsing the commit's own `.github/workflows/main.yaml` with the repository's `yaml` package:
`on.push.branches` is `main` and `ci-evidence/**`, and the 13 jobs are `skill-drift-check`, `secret-scan`,
`frontend-and-shared-module-validation`, `docker-image-build`, `supabase-tests`, `sql-lint`, `dependency-audit`,
`dev-seed-integration`, `supabase-types-drift`, `e2e-tests`, `e2e-visual`,
`node-engine-range-negative-control` and `infra-validate`. No job carries a job-level `if:`. The
`GATE_RED_FROM_RESIDUE=` gates of 207-12, `lint:check` and `format:check`, both run in
`frontend-and-shared-module-validation`.

### The secret scan

The scan ran the job's own image, `ghcr.io/trufflesecurity/trufflehog:3.97.9` (`--version` printed
`trufflehog 3.97.9`), against a fresh plain repository in the session scratch directory: fetched from this
checkout with `PUSH_COMMIT` as `refs/heads/ci-evidence/207-final` and `PUSH_PARENT` as
`refs/remotes/origin/main`, checked out at the commit so the job's relative config paths resolve from the
commit's own tree. The arguments are the action's with `main.yaml`'s `extra_args`:
`git file:///tmp/ --since-commit PUSH_PARENT --branch PUSH_COMMIT --fail --no-update --config=.github/trufflehog-openvaa.yml --exclude-paths=.github/trufflehog-exclude-paths.txt`,
once with `--github-actions` and once with `--json`. The base is the one the job takes on a branch's first
push, the merge-base with `origin/main`, which is `PUSH_PARENT` (`git merge-base` printed it). Both runs exited
0; the summary line reads 5104 chunks, `verified_secrets` 0 and `unverified_secrets` 0, and the JSON output was
empty (it was kept in a mode-700 directory and deleted). Window 2026-12-09T20:36:38Z..20:36:58Z.

ATTEMPT1_SCAN_VERSION=3.97.9
ATTEMPT1_SCAN_EXIT=0
ATTEMPT1_SCAN_RESULTS=0

### Readiness

ATTEMPT1_READY_TO_PUSH=yes

Task 2 is the orchestrator's: push `PUSH_COMMIT` to `refs/heads/ci-evidence/207-final` at top level and find
the `main.yaml` run whose `headSha` is `PUSH_COMMIT`.

## Task 3, attempt 1: the run of `ci-evidence/207-final`, failed

The orchestrator pushed `ae0c5fff6` to `refs/heads/ci-evidence/207-final` and bound its reply in attempt `207-13-2`
(id `20261209T205343Z.be5cb1103`; `attempt.sh bound 207-13-2 OPERATOR_REPLY plan=207-13 task=2` exited 0). The
run was read with `gh run view 48402901655 --json jobs,conclusion,headSha,url`. Event `push`, created
2026-12-09T20:53:53Z, last updated 21:33:56Z. Every line of attempt 1, Task 1's above and this run's, carries the
prefix `ATTEMPT1_` (Task 1's were renamed so, their values unchanged), so that the readiness lines of attempt 2 are
the file's only unprefixed ones.

ATTEMPT1_CI_PUSHED=yes
ATTEMPT1_CI_RUN_ID=48402901655
ATTEMPT1_CI_RUN_URL=https://github.com/OpenVAA/voting-advice-application/actions/runs/48402901655
ATTEMPT1_CI_HEAD_SHA=ae0c5fff67cce1030cfd4519099ca22b74ae88c2
ATTEMPT1_CI_CONCLUSION=failure
ATTEMPT1_CI_JOB_COUNT=13
ATTEMPT1_JOB=frontend-and-shared-module-validation conclusion=success
ATTEMPT1_JOB=e2e-visual conclusion=success
ATTEMPT1_JOB=e2e-tests conclusion=success
ATTEMPT1_JOB=supabase-tests conclusion=success
ATTEMPT1_JOB=sql-lint conclusion=success
ATTEMPT1_JOB=supabase-types-drift conclusion=failure
ATTEMPT1_JOB=secret-scan conclusion=success
ATTEMPT1_JOB=node-engine-range-negative-control conclusion=success
ATTEMPT1_JOB=dependency-audit conclusion=failure
ATTEMPT1_JOB=infra-validate conclusion=success
ATTEMPT1_JOB=dev-seed-integration conclusion=success
ATTEMPT1_JOB=docker-image-build conclusion=success
ATTEMPT1_JOB=skill-drift-check conclusion=success
ATTEMPT1_RESIDUE_GATE_lint:check_CI=frontend-and-shared-module-validation success
ATTEMPT1_RESIDUE_GATE_format:check_CI=frontend-and-shared-module-validation success

The two residue-only reds of 207-12 (`lint:check`, `format:check`) ran green on the clean tree in
`frontend-and-shared-module-validation`. The two failed jobs were read with `gh run view --job <id> --log-failed`
and diagnosed below; neither was rerun.

### Failure 1: `supabase-types-drift` (job 148657179891)

The job runs `supabase start` (CLI 3.3.0) on a fresh checkout, `yarn db:types`, and
`git diff --exit-code -- packages/supabase-types/src/database.ts`. The diff removed 27 lines, all of them 15
functions of the committed file: `create_test_data`, `invitation_link_witness`, `invitation_link_witness_open`,
`reset_role`, `set_test_grants`, `set_test_retired_claim`, `set_test_user`, `test_grants_claim`, `test_id`,
`test_identity_registrations`, `test_rls_digest`, `test_seed_fixture_grants`, `test_seed_identity_grants`,
`test_user_grants` and `test_user_id`. Nothing was added.

Root cause, measured: every one of the 15 is defined only by the pgTAP setup,
`apps/supabase/supabase/tests/database/00-helpers.test.sql` and `apps/supabase/supabase/tests/fixtures/invitation-link-witness.psql`,
never by a migration or `seed.sql`. `git log -S` on `database.ts` names one commit for all of them,
`937809f27` (`chore(208-01): regenerate Supabase types for the admin audit log and admin RPCs`, 2026-12-02), whose
parent's `database.ts` holds none of them: its types were generated against a database the pgTAP suite had set up.
The later regenerations of phase 209 (`5b2a6ee3d`, `f4942273a`, `061a7b709`) kept them. Phase 207's brief asks for
types regenerated "after the suite has installed the pgTAP helpers", which produces exactly this file. The job's
last green runs, `ci-evidence/190.1.1-final` and `189.1.2-final`, were of the deployment workstream's trees, which
do not hold `937809f27`; this is the first CI run of a tree that does.

Reproduced locally: after `yarn db:reset` (migrations and `seed.sql`; `pg_proc` held none of the helpers, count 0)
and `yarn db:types` with the workspace's supabase CLI 3.3.0, the diff of `database.ts` was 27 lines, identical
line by line to the job's diff (both extracted as `^[-+]` lines and compared with `diff`: no difference).
`database.overrides.ts` names none of the 15. Their TypeScript callers (`tests/tests/utils/supabaseAdminClient.ts`,
`contestant-bank-auth.spec.ts`, the `account-access` function's `invitation_link_witness`) use clients created
without the `Database` type parameter, so they do not read these declarations.

DIAG1_JOB=supabase-types-drift
DIAG1_CAUSE=pgtap-helpers-in-generated-types
DIAG1_INTRODUCED_BY=937809f27
DIAG1_HELPER_FUNCTIONS=15
DIAG1_LOCAL_DIFF_EQUALS_CI_DIFF=yes
DIAG1_FIX_COMMIT=0886c8984
DIAG1_OPERATOR_DECISION=207-13-A

### Failure 2: `dependency-audit` (job 148657180014)

`yarn audit:deps` reported one new finding at high: `dompurify` advisory 1251537, GHSA-hrxw-jjj6-2g2j
("DOMPurify SAFE_FOR_TEMPLATES bypass: nested <form> makes a template expression reassemble when sanitized output
is reparsed"), published 2026-12-03T23:56:52Z, vulnerable below 3.5.0, first patched 3.5.0 (from
`gh api /advisories/GHSA-hrxw-jjj6-2g2j`). The tree resolves `dompurify@npm:^3.4.12` to 3.4.16, through
`isomorphic-dompurify` ^4.4.0 of `apps/frontend`. The baseline (`security/audit-baseline.json`, recorded
2026-12-01) accepts nothing; the advisory postdates it and the 207-12 gates, which ran no audit. Not a tree change of
this phase: a new advisory against an unchanged lockfile.

Fix: `yarn up -R dompurify` within the existing range moved only the lockfile entry, 3.4.16 to 3.5.1 (published
2026-12-02T11:06:40Z, past the repository's 7-day `npmMinimalAgeGate`; same repository `cure53/DOMPurify` and the
same sole maintainer as before; no new package). The one caller, `apps/frontend/src/lib/utils/sanitize.ts`, passes
string input with `USE_PROFILES: { html: true }` and no `SAFE_FOR_TEMPLATES`, `IN_PLACE` or `RETURN_DOM`, so none of
the behaviour changes of the 3.5.0 and 3.5.1 release notes reach it. `sanitize.test.ts`, `InfoAnswer.svelte.test.ts`
and `escapeHtml.test.ts`: 18 passed. `yarn audit:deps` locally: exit 0, `[NEW] 0 finding(s)`.

DIAG2_JOB=dependency-audit
DIAG2_CAUSE=new-advisory-GHSA-hrxw-jjj6-2g2j
DIAG2_PACKAGE=dompurify 3.4.16 -> 3.5.1
DIAG2_BASELINE_CHANGED=no
DIAG2_FIX_COMMIT=216988577
DIAG2_LOCAL_AUDIT_EXIT=0

### The fixes and the gates on the fixed tree

Two deviation commits (Rule 1), each with the hooks:

FIX_COMMIT=216988577 fix(207-13): resolve dompurify to 3.5.1 for GHSA-hrxw-jjj6-2g2j
FIX_COMMIT=0886c8984 fix(207-13): drop the pgTAP helpers from the generated Supabase types [package]

Since the full run `207-final-full-3` (`c07971dfe`), the tree outside `.planning/` changed in
`infra/envs/staging/supabase/README.md` (207-12's observation row), `yarn.lock` (the `dompurify` entry) and
`packages/supabase-types/src/database.ts` (27 lines removed). The last two reach the frontend's dependency tree, so
the full run no longer covers the tree and the phase's E2E evidence was made again (below). No file under `tests/`
changed (`git diff --stat c07971dfe HEAD -- tests`: empty).

Gates on `0886c8984`, each run in the background with its log and exit status in files, with no E2E run beside
them. The shared local stack was reset first (`yarn db:reset`, standing authorisation) for the types check.

```
GATES_HEAD=0886c89845542044c291241d3186f469099813ab
GATE_TYPES_REGEN_EXIT=0
GATE_BUILD_EXIT=0
GATE_AUDIT_EXIT=0
GATE_EDGE_TYPECHECK_EXIT=0
GATE_TEST_UNIT_EXIT=1
GATE_TEST_UNIT_RED_FROM_ENVIRONMENT=@openvaa/dev-seed default-template.integration.test.ts (SUPABASE_URL unset)
GATE_DEVSEED_UNIT_WITH_STACK_ENV_EXIT=0
GATE_LINT_CHECK_EXIT=1
GATE_RED_FROM_RESIDUE=lint:check file=apps/docs/src/lib/navigation.config.ts
GATE_LINT_CHECK_WITHOUT_RESIDUE_EXIT=0
GATE_FORMAT_CHECK_EXIT=1
GATE_RED_FROM_RESIDUE=format:check file=frontend/.svelte-kit
GATE_RED_FROM_RESIDUE=format:check file=apps/docs/src/routes/(content)/developers-guide/frontend/components/generated
GATE_FORMAT_CHECK_WITHOUT_RESIDUE_EXIT=0
```

| Gate | Result |
|---|---|
| types drift, as the CI job does it | `yarn db:types` on the reset database, then `git diff --exit-code -- packages/supabase-types/src/database.ts`: exit 0 |
| `yarn build` | exit 0 |
| `yarn audit:deps` | exit 0, `[NEW] 0 finding(s)`, `[ACCEPTED] 0 finding(s)`; the baseline is unchanged |
| `yarn workspace @openvaa/supabase typecheck` | exit 0 (the Edge Functions, `account-access` among them) |
| `yarn test:unit` | exit 1, one red only, from this workstation's environment: with the local stack up and no root `.env`, dev-seed's integration-tier wiring test fails on purpose (`A local Supabase is answering on port 54321, but SUPABASE_URL is unset`). `turbo run test:unit --continue`: 26 of 27 tasks green, the one failure that test (frontend, app-shared and every other workspace green). `@openvaa/dev-seed` again in the `.env.example` environment with the local stack's two keys (`TURBO_ENV_MODE=loose`, the 207-12-B approach, no value printed): 79 files, 1282 passed of 1282, exit 0. In 207-12 the stack was down at that moment, so the test skipped legitimately |
| `yarn lint:check` | exit 1 at `@openvaa/docs#lint` (208 `quotes` errors, all in the residue `navigation.config.ts`). `turbo run lint --continue`: 11 of 12 tasks green, the one failure that. The rest of the chain (`eslint tests`, `typecheck:tests`, `typecheck` and all 22 `assert:*` of the chain, `assert:rpc-nullability` among them) with `tests/node_modules/` moved aside for the run and put back (207-12-A): exit 0 |
| `yarn format:check` | exit 1, 1639 warnings all under the untracked `frontend/.svelte-kit/`. `prettier --check .` with `.gitignore`, `.prettierignore` and an ignore of `frontend/` and `docs/.svelte-kit/`: exit 0. `@openvaa/docs format:check`: 38 warnings, every one a path of `git status --porcelain -- apps/docs` (residue) |

The CI run of attempt 1 already answered both residue reds on a clean tree (`frontend-and-shared-module-validation`
green); attempt 2's run answers them again.

### Targeted E2E runs

`dompurify` is called from one module, `apps/frontend/src/lib/utils/sanitize.ts`, whose `sanitizeHtml` renders
server and translation HTML across both apps (question info, entity details, notifications, the contestant app's
terms of use, among others). The targeted runs take one voter and one contestant project that render it; the full
run below covers every project. The runner is the 207-12-B one with `--project` passed through, under
`FRONTEND_PORT=5273`: port 5173 is held on `[::1]` by another checkout's dev server (`voting-advice-application-gsd`,
started 19:51 local time), which this plan does not own and left running; 5273 is the wrapper's own default.

| Run dir | Project | Wrapper exit | Totals (`e2e-evidence.mjs`) | Project count |
|---|---|---|---|---|
| `tests/e2e-runs/207-13-voter-journey` | `voter-journey` | 0, restore ok, no void marker | 4 passed of 4 | `voter-journey` 2 of 2 |
| `tests/e2e-runs/207-13-contestant-journey` | `contestant-journey` | 0, restore ok, no void marker | 7 passed of 7 | `contestant-journey` 3 of 3 |

Both at HEAD `0886c8984` (`head` file). Deltas +0: no test was added, renamed or changed.

### The phase's full run, again: `207-final-full-4`

After the last code commit (`0886c8984`) and the targeted runs, with no other E2E run, Playwright process or build
running at its start (two other checkouts' dev servers idle at 0 % CPU), through the same runner and environment as
`207-final-full-3` (207-12-B), under `FRONTEND_PORT=5273` for the reason given above.

```bash
FRONTEND_PORT=5273 node <scratchpad>/run-e2e.mjs tests/e2e-runs/207-final-full-4
#   = the .env.example environment + the local stack's two keys, then:
#     tests/scripts/e2e-run.sh --run-dir tests/e2e-runs/207-final-full-4 --no-db-reset --no-watch
node tests/scripts/e2e-evidence.mjs tests/e2e-runs/207-final-full-4
```

run-dir green: tests/e2e-runs/207-final-full-4

- **HEAD of the run:** `0886c89845542044c291241d3186f469099813ab` (`head`). Started 2026-12-09T21:51:21Z, ended
  22:23:17Z (32 min, 6 workers). Wrapper exit 0 (`exit`, `wrapper-exit`), no `VOID-host-suspend.txt`, preflight 1
  success and 0 failures, `restore: ok`. Dev server on port 5273.
- **Totals (`e2e-evidence.mjs`):** total 1018, passed 1018, failed 0, flaky 0, skipped 0, didNotRun 0.
- `npx playwright test -c tests/playwright.config.ts --list` at HEAD: 1021 tests, 3 of them `_probes`, which the
  default run excludes: 1018 expected.
- **Against `207-final-full-3` (1018 at `c07971dfe`):** `summary.json` `byProject` compared project by project: 138
  projects in both, 0 count deltas, every project `passed` equal to `total`. The title sets of the two
  `results.json` files (project, file and full title) are equal: 1018 and 1018, none only in one of them. Summed
  deltas of this plan: +0 (no file under `tests/` changed).
- `worktree-status.txt` holds 48 lines: the `apps/docs` residue, the untracked `frontend/`, `docs/.svelte-kit/`, the
  workstream `state.json`, and this plan's two uncommitted `.planning/` files; nothing under `apps/frontend`,
  `apps/supabase`, `packages`, `tests` or `infra`.

```
E2E_FULL_RUN=tests/e2e-runs/207-final-full-4
E2E_FULL_HEAD=0886c89845542044c291241d3186f469099813ab
E2E_FULL_TOTAL=1018
E2E_FULL_PASSED=1018
E2E_FULL_DELTAS_VS_207_FINAL_FULL_3=+0
E2E_FULL_TITLES_EQUAL=yes
```

## Task 1, attempt 2: the source-only commit of the fixed tree, for `ci-evidence/207-final-2`

Recorded 2026-12-09T22:26Z (UTC). No push was made and no hosted system was called. The root `.env` was not read
(there is none).

### The tree

`CI_SOURCE_HEAD` is HEAD at the build, the second fix commit. The full run of the fixed tree, `207-final-full-4`,
ran at that same HEAD, so the tree CI judges is the tree of the phase's full run: the diff outside `.planning/` is
empty.

CI_SOURCE_HEAD=0886c89845542044c291241d3186f469099813ab
E2E_FULL_HEAD=0886c89845542044c291241d3186f469099813ab
TREE_CHANGE_SINCE_FULL_RUN=none
TREE_CHANGE_UNDER_SERVED_DIRS=0

Against attempt 1's commit `ae0c5fff6`, the new commit differs in exactly the two fixed files
(`git diff --stat ae0c5fff6 PUSH_COMMIT`: `packages/supabase-types/src/database.ts` 27 deletions, `yarn.lock` 3
lines changed). The working tree's residue (the `apps/docs` files and the untracked `frontend/`,
`docs/.svelte-kit/`, the workstream `state.json`) is not in it, as in attempt 1.

### The source-only commit

The same 190.1.1-27 recipe as attempt 1 (a script in the session scratch directory): `git fetch origin main`
(`refs/remotes/origin/main` equal to `FETCH_HEAD`, unchanged since attempt 1), a temporary index via
`GIT_INDEX_FILE` in the scratch directory, `read-tree HEAD`, `rm -r -f --cached --quiet --ignore-unmatch .planning`,
`write-tree`, `commit-tree` on the fetched `origin/main`, `update-ref refs/evidence/207/ci` (moved from attempt 1's
`ae0c5fff6`). Message `ci: phase 207 closing tree at 0886c8984` with the Co-Authored-By and Claude-Session trailers.
The real index was untouched (`git status --porcelain` hashed equal before and after).

PUSH_PARENT=340a200708c28fb7ed078d452138712f3400c789
PUSH_TREE=3e727f1d9a4c237c304f7ffdeeba8b28a61d96d3
PUSH_COMMIT=984cf30cc7528278c6d4187c1f45f12fab4aa4ca
PUSH_PLANNING_PATHS=0
PUSH_TREE_MATCHES_HEAD=yes
PUSH_NON_MD_PATHS=4852
PUSH_TOUCHES_NON_MD=yes
PUSH_TARGET_REF=refs/heads/ci-evidence/207-final-2
BRANCH_ABSENT=yes
MAIN_YAML_TRIGGERS_ON_CI_EVIDENCE=yes
MAIN_YAML_JOB_COUNT=13

Reading as in attempt 1. `PUSH_NON_MD_PATHS` counts the non-`.md` paths among the 5383 of
`git diff --no-renames --name-only PUSH_PARENT PUSH_COMMIT`. `BRANCH_ABSENT` is from
`git ls-remote origin refs/heads/ci-evidence/207-final-2`: no output. The commit's own `main.yaml`, parsed with the
`yaml` package: `on.push.branches` `main` and `ci-evidence/**`, 13 jobs, none with a job-level `if:`.

### The secret scan

As attempt 1: the job's image `ghcr.io/trufflesecurity/trufflehog:3.97.9` (`--version` printed `trufflehog 3.97.9`)
against a fresh plain repository in the scratch directory, fetched from this checkout with `PUSH_COMMIT` as
`refs/heads/ci-evidence/207-final-2` and `PUSH_PARENT` as `refs/remotes/origin/main`, checked out at the commit;
`git file:///tmp/ --since-commit PUSH_PARENT --branch PUSH_COMMIT --fail --no-update --config=.github/trufflehog-openvaa.yml --exclude-paths=.github/trufflehog-exclude-paths.txt`,
once with `--github-actions` and once with `--json`. The base is the merge-base with `origin/main`, `PUSH_PARENT`.
Both exited 0; 5104 chunks, `verified_secrets` 0, `unverified_secrets` 0, the JSON output empty (kept in a mode-700
directory, then deleted with the clone). Window 2026-12-09T22:25:59Z..22:26:14Z.

SCAN_VERSION=3.97.9
SCAN_EXIT=0
SCAN_RESULTS=0

### Readiness

READY_TO_PUSH=yes

Task 2 is the orchestrator's: push `PUSH_COMMIT` to `refs/heads/ci-evidence/207-final-2` at top level and find the
`main.yaml` run whose `headSha` is `PUSH_COMMIT`.

## Task 3, attempt 2: the run of `ci-evidence/207-final-2`, green

Recorded 2026-12-10T07:00Z (UTC), read-only: nothing was pushed and no workflow was started, rerun or cancelled. The
orchestrator pushed `984cf30cc` to `refs/heads/ci-evidence/207-final-2` at top level after the operator's "push" and
bound its reply in attempt `207-13-2b` (id `20261210T060625Z.75275cfec`; the file holds `answer_pushed_commit` equal to
`PUSH_COMMIT`, `answer_run_id=48484705573`, `answer_run_conclusion=success`).
`attempt.sh bound 207-13-2b OPERATOR_REPLY plan=207-13 task=2` exited 0. `git ls-remote origin
refs/heads/ci-evidence/207-final-2` names `984cf30cc7528278c6d4187c1f45f12fab4aa4ca`, equal to
`git rev-parse refs/evidence/207/ci`.

The run was read with `gh run view 48484705573 --json jobs,conclusion,headSha,url,status,event,headBranch`: workflow
`Main tests & validation` (`main.yaml`), event `push`, branch `ci-evidence/207-final-2`, status `completed`, created
2026-12-10T06:06:42Z, last updated 06:58:19Z. 13 jobs, the 13 of the commit's own `main.yaml`; none carries a
job-level `if:`, so none could be skipped by its own condition, and none was.

CI_PUSHED=yes
CI_ATTEMPT_KEY=207-13-2b
CI_RUN_ID=48484705573
CI_RUN_URL=https://github.com/OpenVAA/voting-advice-application/actions/runs/48484705573
CI_HEAD_SHA=984cf30cc7528278c6d4187c1f45f12fab4aa4ca
CI_HEAD_SHA_EQUALS_PUSH_COMMIT=yes
CI_CONCLUSION=success
CI_JOB_COUNT=13
JOB=docker-image-build conclusion=success
JOB=dependency-audit conclusion=success
JOB=supabase-tests conclusion=success
JOB=frontend-and-shared-module-validation conclusion=success
JOB=e2e-tests conclusion=success
JOB=skill-drift-check conclusion=success
JOB=secret-scan conclusion=success
JOB=infra-validate conclusion=success
JOB=e2e-visual conclusion=success
JOB=sql-lint conclusion=success
JOB=dev-seed-integration conclusion=success
JOB=node-engine-range-negative-control conclusion=success
JOB=supabase-types-drift conclusion=success
CI_SKIPPED_STEPS=1 job=e2e-tests step="Print the edge runtime's log" if=failure()
RESIDUE_GATE_lint:check_CI=frontend-and-shared-module-validation success
RESIDUE_GATE_format:check_CI=frontend-and-shared-module-validation success
ATTEMPT1_FAILURE_supabase-types-drift_CI=supabase-types-drift success
ATTEMPT1_FAILURE_dependency-audit_CI=dependency-audit success

Reading, step by step from the run's `jobs[].steps`:

- The two jobs that failed in attempt 1 ran every step green: `supabase-types-drift` started Supabase, regenerated the
  types and asserted the committed `database.ts` equal to them (fix `0886c8984`, decision 207-13-A);
  `dependency-audit` ran `yarn audit:deps` green (fix `216988577`, `dompurify` 3.5.1).
- `supabase-tests`: the steps under `steps.changes.outputs.supabase == 'true'` (start, seed check, pgTAP, stop) all
  ran and concluded `success`; none was skipped by the paths filter.
- `frontend-and-shared-module-validation` ran `yarn format:check` ("Run Prettier check globally") and
  `yarn lint:check` ("Run ESlint check on frontend") green on the clean tree. These are the gates every
  `GATE_RED_FROM_RESIDUE=` line of `evidence/207-12-full-run.md` names (`lint:check` for `apps/docs/.../navigation.config.ts`
  and `tests/node_modules/...`, `format:check` for `frontend/.svelte-kit` and the generated `apps/docs` directory),
  and the attempt-2 gate reds above, which named the same residue.
- The one skipped step in the whole run is `e2e-tests`' "Print the edge runtime's log", whose `if: failure()` holds
  only when an earlier step failed.

The tree CI judged is `PUSH_TREE` `3e727f1d9`, equal outside `.planning/` to `0886c8984`, the HEAD of the phase's full
run `207-final-full-4` (1018/1018): `TREE_CHANGE_SINCE_FULL_RUN=none` above, so no file a Playwright project serves
differs between the two.
