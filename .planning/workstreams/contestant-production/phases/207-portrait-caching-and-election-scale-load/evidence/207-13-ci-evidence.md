# 207-13: the phase's CI evidence run

## Task 1: the source-only commit of the closing tree, scanned and tied to the full run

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

CI_SOURCE_HEAD=fc19818f57f07de7ebba4cfb2ff8e752c88888dd
E2E_FULL_HEAD=c07971dfe543a922981ad97c1918d371ada0cf51
TREE_CHANGE_SINCE_FULL_RUN=infra/envs/staging/supabase/README.md | 1 +
TREE_CHANGE_SINCE_FULL_RUN=1 file changed, 1 insertion(+)
TREE_CHANGE_UNDER_SERVED_DIRS=0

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

PUSH_PARENT=340a200708c28fb7ed078d452138712f3400c789
PUSH_TREE=ab9047507f3bf28e1e3bb2d2d68e6309f10e6752
PUSH_COMMIT=ae0c5fff67cce1030cfd4519099ca22b74ae88c2
PUSH_PLANNING_PATHS=0
PUSH_TREE_MATCHES_HEAD=yes
PUSH_NON_MD_PATHS=4852
PUSH_TOUCHES_NON_MD=yes
PUSH_TARGET_REF=refs/heads/ci-evidence/207-final
BRANCH_ABSENT=yes
MAIN_YAML_TRIGGERS_ON_CI_EVIDENCE=yes
MAIN_YAML_JOB_COUNT=13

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

SCAN_VERSION=3.97.9
SCAN_EXIT=0
SCAN_RESULTS=0

### Readiness

READY_TO_PUSH=yes

Task 2 is the orchestrator's: push `PUSH_COMMIT` to `refs/heads/ci-evidence/207-final` at top level and find
the `main.yaml` run whose `headSha` is `PUSH_COMMIT`.
