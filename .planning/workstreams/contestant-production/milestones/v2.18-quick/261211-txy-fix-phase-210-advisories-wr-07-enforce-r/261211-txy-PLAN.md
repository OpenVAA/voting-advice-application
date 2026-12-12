---
phase: quick-261211-txy
plan: 01
type: execute
wave: 1
depends_on: []
quick_id: 261211-txy
files_modified:
  - apps/docs/src/routes/(content)/developers-guide/deployment/contestant-app-launch/+page.md
  - apps/docs/src/routes/(content)/developers-guide/backend/authentication/+page.md
  - .planning/workstreams/contestant-production/quick/261211-txy-fix-phase-210-advisories-wr-07-enforce-r/rollback-blocks-check.sh
  - .planning/workstreams/contestant-production/quick/261211-txy-fix-phase-210-advisories-wr-07-enforce-r/261211-txy-command-changes.md
autonomous: true
requirements: [QUICK-261211-txy]
user_setup: []

estimate:
  tokens: 40000
  raw_tokens: 80000
  tasks: 3
  confidence: high

must_haves:
  truths:
    - "WR-07: when the whole of the launch runbook's § Incident: rolling back is pasted into one shell (every fenced bash block, in page order) and the running-image digest read fails, no `terraform plan` and no `terraform apply` runs, and a line beginning `STOP:` is printed. This holds under bash and under zsh, proven by `rollback-blocks-check.sh` with stubbed `terraform`, `aws`, `gh`, `curl` and digest script."
    - "WR-07: when the earlier image's digest (`P`) cannot be read, the same whole paste makes no plan and no apply and prints `STOP:`. When both digests are read, the blocks plan with `image_digest=<P>` and apply only after a saved plan exists. Plan and apply sit in different fenced blocks, and the page says the operator reads the plan between them."
    - "WR-07: the rollback section has exactly three fenced bash blocks (read, plan, apply). No block can close an interactive terminal (no exit-on-error option, no `exit`, no `return`), and no block assigns a variable named `status` (read-only in zsh, the macOS default shell)."
    - "WR-09: the runbook's budget bullet under § Checks made off production records the email sign-in's half as measured on staging on 2026-12-09 (one budget per frontend task address) and the code sign-in's half as not measured. It says the authentication page's two-client check was not run on staging on 2026-12-11, and it sizes `rate_limit_token_refresh` by the rule of Hosted Supabase settings § The settings. The § What this procedure does not cover entry is narrowed to the code sign-in. No sentence claims a measurement that the recorded evidence lacks."
    - "WR-09: in the authentication page's Known residuals item on the sign-in budget, the closing status sentence agrees with the item's own earlier sentence that records the staging measurement, and that earlier sentence carries its date, 2026-12-09."
    - "The WR-09 commit leaves the runbook's command-extract hash at `3d0936b3b6945f6638066b6883739fc64bf10364ef600b577355190953fc7420` (CMD_HASH_SHOWN, the hash the operator re-approved at `98ff102ae`). The WR-07 commits change it. The new hash is recorded with `REAPPROVAL=required` in `261211-txy-command-changes.md` and in the SUMMARY, together with the plain statement that the changed rollback commands must be re-approved by the operator before launch. No re-approval is recorded, implied or assumed."
    - "The docs site builds (`yarn workspace @openvaa/docs build` exit 0), the link check reports `Total findings: 0`, and the docs workspace's Prettier passes on both edited pages."
  artifacts:
    - path: "apps/docs/src/routes/(content)/developers-guide/deployment/contestant-app-launch/+page.md"
      provides: "The rollback in three tested blocks (WR-07), and the budget bullet and does-not-cover entry stating the measured and open halves (WR-09)"
      contains: "STOP:"
    - path: "apps/docs/src/routes/(content)/developers-guide/backend/authentication/+page.md"
      provides: "The Known residuals sign-in budget item, internally consistent: the staging measurement dated, the closing sentence naming only the code sign-in as open"
      contains: "on 2026-12-09"
    - path: ".planning/workstreams/contestant-production/quick/261211-txy-fix-phase-210-advisories-wr-07-enforce-r/rollback-blocks-check.sh"
      provides: "Stubbed whole-paste check of the rollback section's blocks under bash and zsh, printing cases=7 failed=<n>"
      contains: "cases="
    - path: ".planning/workstreams/contestant-production/quick/261211-txy-fix-phase-210-advisories-wr-07-enforce-r/261211-txy-command-changes.md"
      provides: "The operator's re-approval sheet: old and new command-extract hashes, the extract diff, REAPPROVAL=required"
      contains: "REAPPROVAL=required"
  key_links:
    - from: ".planning/workstreams/contestant-production/quick/261211-txy-fix-phase-210-advisories-wr-07-enforce-r/rollback-blocks-check.sh"
      to: "apps/docs/src/routes/(content)/developers-guide/deployment/contestant-app-launch/+page.md"
      via: "extracts every fenced bash block between the heading `## Incident: rolling back` and the next `## ` heading and runs them as one paste"
    - from: "apps/docs/src/routes/(content)/developers-guide/deployment/contestant-app-launch/+page.md"
      to: "apps/docs/src/routes/(content)/developers-guide/backend/authentication/+page.md"
      via: "link `/developers-guide/backend/authentication#known-residuals` from the budget bullet; the two pages must state the same halves"
    - from: "apps/docs/src/routes/(content)/developers-guide/deployment/contestant-app-launch/+page.md"
      to: "apps/docs/src/routes/(content)/developers-guide/deployment/hosted-settings/+page.md"
      via: "link `/developers-guide/deployment/hosted-settings#the-settings` (the sizing rule of `rate_limit_token_refresh`)"
    - from: ".planning/workstreams/contestant-production/quick/261211-txy-fix-phase-210-advisories-wr-07-enforce-r/261211-txy-command-changes.md"
      to: "apps/docs/src/routes/(content)/developers-guide/deployment/contestant-app-launch/+page.md"
      via: "CMD_HASH_WR07 = sha256 of the page's command extract (the awk of phase 210's 210-08-command-changes.md)"
---

<objective>
Close two advisories of the phase 210 verification report (`.planning/workstreams/contestant-production/phases/210-launch-runbook/210-VERIFICATION.md`, frontmatter `advisory:`) on the launch runbook. WR-08 is out of scope (the pre-launch todo tracks it).

- **WR-09 (prose only).** The runbook says that no part of the shared sign-in budget check was measured. The authentication page's Known residuals item that it links to records the email sign-in's half as measured on staging on 2026-12-09, and that item's own closing sentence contradicts its earlier one. Both pages are to state the measured half and the open half, and claim nothing the evidence does not back.
- **WR-07 (commands).** The rollback's "any status but 0 stops the rollback" is printed, not enforced: a whole-block paste runs on into plan and apply. The verification's fix is "a split block with an explicit test". The rollback is to become three blocks (read, plan, apply), each testing what it needs before acting.

Purpose: the incident path must stop by itself when the restore digest is missing, and the runbook must not contradict the page it links to.

Output: the two edited docs pages, a stubbed check of the rollback blocks, and a re-approval sheet with the new command-extract hash.

**Approval constraint (read before starting).** Phase 210 bound the operator's approval to the sha256 of the runbook's command extract: `CMD_HASH_SHOWN=3d0936b3b6945f6638066b6883739fc64bf10364ef600b577355190953fc7420` at `98ff102ae` (`evidence/210-10-reapproval.md`; the awk is in `evidence/210-08-command-changes.md`). WR-09 must leave that hash unchanged, and Task 1 proves it before WR-07 is touched. WR-07 changes it on purpose. This plan records the new hash and states plainly that the operator must re-approve the changed commands before launch. It must not record, imply or assume a re-approval: approval is bound at top level, from the operator's own words, never relayed through an executor.
</objective>

<execution_context>
@~/.claude/gsd-core/workflows/execute-plan.md
@~/.claude/gsd-core/templates/summary.md
</execution_context>

<context>
@CLAUDE.md
@.planning/workstreams/contestant-production/STATE.md
@.planning/workstreams/contestant-production/phases/210-launch-runbook/210-VERIFICATION.md
@.planning/workstreams/contestant-production/phases/210-launch-runbook/evidence/210-08-command-changes.md
@.planning/workstreams/contestant-production/phases/210-launch-runbook/evidence/210-10-reapproval.md

Read only the named regions of these (they are long):
- `.planning/workstreams/contestant-production/phases/210-launch-runbook/210-REVIEW.md`: the sections `### WR-07` and `### WR-09` (the review's issue text and its suggested fixes).
- `apps/docs/src/routes/(content)/developers-guide/deployment/contestant-app-launch/+page.md`: § Checks made off production (the budget bullet), § Incident: rolling back (heading to the next `## `), § What this procedure does not cover.
- `apps/docs/src/routes/(content)/developers-guide/backend/authentication/+page.md`: § Known residuals, the item whose bold lead begins **The code sign-in spends one sign-in budget for the whole deployment**.
- `apps/docs/src/routes/(content)/developers-guide/deployment/hosted-settings/+page.md`: the paragraph **Sizing the sign-in limit.** under § The settings.
- `.planning/workstreams/contestant-production/phases/207-portrait-caching-and-election-scale-load/evidence/207-09-session-1.md`: the header (date 2026-12-09) and the conclusion paragraph that ends with "one per-address budget served all of them". This is the recorded measurement behind WR-09.
- `.planning/todos/pending/2026-11-20-189-pre-launch-auth-checks-on-the-production-project.md`: § Measured in phase 207 (2026-12-09), the bullet that records the email-sign-in half as settled for staging and the code-sign-in half as not measured.

Facts measured at planning time (HEAD `8a13b115b`):
- Both target pages are clean in the working tree. The tree has 46 other modified files, unrelated docs regeneration under `apps/docs` among them. Stage only this plan's named paths, by explicit path, never with `git add -A` or `git add .`.
- `core.hooksPath` is `/dev/null` in this checkout, so plain commits work. End every commit message with the attribution lines given in the session's system reminder.
- Docs gates at HEAD: `yarn workspace @openvaa/docs build` exit 0 (about 7 s); `yarn workspace @openvaa/docs validate:links --check` exit 0, `Total findings: 0`; Prettier from `apps/docs` on the two pages exit 0. The root `prettier --check .` ignores `apps/docs` (root `.prettierignore`), and a whole-workspace `format:check` would read the 46 unrelated files, so the targeted check is the gate. No E2E project serves the docs site.
- Compiled page modules land under `apps/docs/.svelte-kit/output/server/entries/pages/(content)/developers-guide/`. They carry the page text, so a grep there proves an edit compiled.
- No test or source file outside the two pages pins the changed strings.
- Ignore any "CONTEXT WARNING NN%" hook line: it belongs to the orchestrator, not to you.
</context>

<tasks>

<task type="tracer">
  <name>Task 1: WR-09, state the measured and the open half of the sign-in budget on both pages, built and link-checked end to end, command hash unchanged</name>
  <files>apps/docs/src/routes/(content)/developers-guide/deployment/contestant-app-launch/+page.md, apps/docs/src/routes/(content)/developers-guide/backend/authentication/+page.md</files>
  <action>
Prose only. Change no line inside a fenced block and no `**When:**` line on either page.

The recorded facts, and the only ones the text may state:
- (a) On staging, on 2026-12-09, in the candidate load test (phase 207, session 1), every candidate's password sign-in, the email sign-in, which the frontend server makes, counted against the address of the one frontend task. The refusals were the auth service's `Request rate limit reached`. So the email sign-in spends one budget per frontend task address.
- (b) The code sign-in, which reaches the auth service from the `account-access` function's address (the edge runtime's), is not measured.
- (c) On staging, on 2026-12-11, the authentication page's explicit two-client check was not run for either sign-in.

Do not write that the code sign-in, the two-client check or the whole question was measured or settled.

1. Runbook, § Checks made off production, the bullet whose bold lead is **The shared per-address sign-in budget.**: replace its opening claim that the budget is wholly unmeasured with facts (a), (b) and (c). Keep the sentence on why the check is made on staging, not production: it writes test accounts and drives the auth service into its rate limit. Replace the clause saying `rate_limit_token_refresh` "is sized for a shared budget", which gives no rule, with sizing by the rule of [Hosted Supabase settings § The settings](/developers-guide/deployment/hosted-settings#the-settings), which assumes one budget per server address. Say that the code sign-in's budget is treated as shared until it is measured. Keep the closing link to the check and its two remedies under [Known residuals](/developers-guide/backend/authentication#known-residuals). The review's suggested wording under `### WR-09` in `210-REVIEW.md` is a fair model. Add fact (c) to it.
2. Runbook, § What this procedure does not cover, the entry that begins "A measured answer to whether the auth service counts": narrow it to the code sign-in, which the `account-access` function makes. Point to [Checks made off production](#checks-made-off-production) for the email sign-in's recorded answer, and keep "treated as shared" for the code sign-in until it is measured.
3. Authentication page, § Known residuals, the item whose bold lead begins **The code sign-in spends one sign-in budget for the whole deployment**:
   - Add the date to the sentence "That was measured on the staging project", so it reads as measured on the staging project on 2026-12-09.
   - Rewrite only the closing status sentence, the one beginning "On staging, on 2026-12-11,". It must agree with the earlier sentence: on that date the two-client check was run for neither sign-in. The email sign-in's budget is known from the staging measurement above, one per frontend task address. The code sign-in's half is not measured, so the item stays a pre-launch risk and a deployment treats the code sign-in's budget as shared until it is measured. Keep the clause on the two remedies.
   - Leave every other sentence of the item unchanged, including the one on `GOTRUE_RATE_LIMIT_HEADER`. Its `Sb-Forwarded-For` update is tracked by the pre-launch todo and is not this task.
4. Wording rules for the docs pages: no `.planning` paths, plan numbers, review ids (WR-nn) or decision ids. No historical narrative ("previously", "was changed"). Plain prose, in the pages' existing voice. No curly braces in prose (mdsvex compiles them as Svelte).
5. Run the docs workspace's Prettier on the two files from `apps/docs`. Prettier reflows prose only, but run the hash check after it.
6. Commit only the two pages: `docs(quick-261211-txy): state the measured and open halves of the sign-in budget`. Record this commit's sha as `WR09_HEAD` for Task 3.
  </action>
  <verify>
    <automated>L='apps/docs/src/routes/(content)/developers-guide/deployment/contestant-app-launch/+page.md'; O='apps/docs/.svelte-kit/output/server/entries/pages/(content)/developers-guide'; W=$(mktemp -d); yarn workspace @openvaa/docs build > "$W/build.txt" 2>&1 && grep -q 'code sign-in' "$O/deployment/contestant-app-launch/_page.md.js" && grep -q 'on 2026-12-09' "$O/backend/authentication/_page.md.js" && yarn workspace @openvaa/docs validate:links --check > "$W/links.txt" 2>&1 && grep -q 'Total findings: 0' "$W/links.txt" && (cd apps/docs && yarn prettier --check 'src/routes/(content)/developers-guide/deployment/contestant-app-launch/+page.md' 'src/routes/(content)/developers-guide/backend/authentication/+page.md') && test "$(awk 'BEGIN { t = sprintf("%c%c%c", 96, 96, 96) } { s = $0; sub(/^[[:space:]]+/, "", s) } index(s, t) == 1 { f = !f; print; next } f || /^\*\*When:\*\*/' "$L" | shasum -a 256 | cut -d' ' -f1)" = 3d0936b3b6945f6638066b6883739fc64bf10364ef600b577355190953fc7420 && echo TRACER_OK  # [HEAD=absent EXPECT==present @8a13b115b] prints TRACER_OK</automated>
  </verify>
  <acceptance_criteria>
    - Paths used below: `L='apps/docs/src/routes/(content)/developers-guide/deployment/contestant-app-launch/+page.md'`, `A='apps/docs/src/routes/(content)/developers-guide/backend/authentication/+page.md'`
    - Runbook: `grep -c 'Not yet measured' "$L"` [HEAD=1 EXPECT==0 @8a13b115b]
    - Runbook: `grep -c 'neither half' "$L"` [HEAD=1 EXPECT==0 @8a13b115b]
    - Authentication page: `grep -c 'neither half' "$A"` [HEAD=1 EXPECT==0 @8a13b115b]
    - Runbook: `grep -c 'code sign-in' "$L"` [HEAD=0 EXPECT>=2 @8a13b115b] (the bullet and the does-not-cover entry)
    - Runbook, does-not-cover only: `awk '/^## What this procedure does not cover/{f=1;next} /^## /{f=0} f' "$L" | grep -c 'code sign-in'` [HEAD=0 EXPECT==1 @8a13b115b]
    - Runbook: `grep -c '2026-12-09' "$L"` [HEAD=1 EXPECT>=2 @8a13b115b] (Capacity already holds one)
    - Runbook: `grep -c 'hosted-settings#the-settings' "$L"` [HEAD=1 EXPECT>=2 @8a13b115b]
    - Authentication page: `grep -c 'on 2026-12-09' "$A"` [HEAD=0 EXPECT>=1 @8a13b115b]
    - Command-extract hash equals CMD_HASH_SHOWN (awk of `210-08-command-changes.md`, `shasum -a 256`), as `present`/`absent` [HEAD=present EXPECT==present @8a13b115b GUARD MUTATION: change any line inside a fenced block or any `**When:**` line of the runbook]
    - `git show --name-only --format= HEAD` lists exactly the two pages.
  </acceptance_criteria>
  <done>Both pages state the email sign-in's half as measured on staging on 2026-12-09 and the code sign-in's half and the two-client check as open. Neither page contradicts the other or itself. The docs site builds with both edits compiled, links are clean, Prettier passes, the command-extract hash is still CMD_HASH_SHOWN, and one commit holds exactly the two pages.</done>
</task>

<task type="auto" tdd="true">
  <name>Task 2: WR-07, a stubbed whole-paste check first (red on the current page), then the rollback split into read, plan and apply blocks that test what they need (green)</name>
  <files>.planning/workstreams/contestant-production/quick/261211-txy-fix-phase-210-advisories-wr-07-enforce-r/rollback-blocks-check.sh, apps/docs/src/routes/(content)/developers-guide/deployment/contestant-app-launch/+page.md</files>
  <behavior>
    - structure: § Incident: rolling back has exactly 3 fenced bash blocks. The digest read (`running-image-digest.sh`) is in block 1, `terraform` `plan` is in block 2, and `terraform` `apply` is in block 3. No block holds both plan and apply.
    - bash/ok and zsh/ok: the digest script succeeds and `aws ecr describe-images` prints a `sha256:` digest P. The stub log shows a `plan` carrying `image_digest=<P>`, then an `apply`. The output carries `status=0`.
    - bash/digest-fail and zsh/digest-fail: the digest script writes `failed=describe-services` and exits 1. The stub log shows no `plan` and no `apply`. The output carries a line beginning `STOP:`. `$HOME/running-image.txt` holds the `failed=` line.
    - bash/ecr-fail and zsh/ecr-fail: the digest script succeeds, and `aws ecr describe-images` prints nothing on stdout and exits 254. The stub log shows no `plan` and no `apply`. The output carries `STOP:`.
    - The harness prints one `case=<name> result=pass|fail` line per case and a final `cases=7 failed=<n>`, and exits 0 only when n is 0.
    - Red, against the page as Task 1 left it: the 4 failure-mode cases and the structure case fail, so expect `cases=7 failed=5`. If a different count comes out, explain it before editing the page. A failure case that passes against the old single block means the harness does not test what it claims.
  </behavior>
  <action>
**A. The harness (RED first).** Create `rollback-blocks-check.sh` in this quick task's directory. Write it in bash with `set -u`, make it executable, and write nothing into the repository when it runs.
- It takes the page path from its first argument and defaults to the runbook's repo-root-relative path, resolved from the repo root (`git rev-parse --show-toplevel`).
- It extracts every fenced block that opens with a bare "bash" fence line and closes with a bare fence line, between the line `## Incident: rolling back` and the next line beginning `## `. The structure case checks the blocks one by one. The run cases join them in page order: the worst case, every block pasted at once into one shell.
- It substitutes the placeholders `<repository>` and `<last good commit>` with a fake repository name and a fake 40-hex commit. It then fails if any `<word>` placeholder is left, since the shell would read one as a redirection.
- For each run case it makes a fresh `mktemp -d` work directory, removed by a `trap` on exit. The directory holds:
  - `infra/envs/nuorten-2027/aws/`;
  - an executable stub at `infra/scripts/running-image-digest.sh`. In `ok` it prints `running_task_definition=` and `running_image_digest=sha256:<64 hex R>` lines and exits 0. In `fail` it prints `failed=describe-services` and exits 1;
  - a stub `bin/` with `terraform`, `aws`, `gh` and `curl`:
    - `terraform` skips its `-chdir=` argument and logs the subcommand and its remaining arguments to a log file. It answers `output -raw cluster_name` and `output -raw service_name` with fake names. For `plan` it writes a non-empty `tfplan` into the `-chdir` directory.
    - `aws` answers `ecr describe-images` with `sha256:<64 hex P>` (P different from R), or, in the ecr-fail mode, with nothing on stdout, an error on stderr and exit 254. It answers `ecs wait` with exit 0.
    - `gh` prints a header line. `curl` prints a health JSON line.
- It runs the joined text with `HOME` set to the work directory, `PATH` set to the stub `bin` plus `/usr/bin:/bin` only (so no real `terraform`, `aws` or `gh` is ever reached), and cwd the work directory, as `bash --norc --noprofile <file>` and as `zsh -f <file>`. It captures stdout and stderr, then checks the behaviour above.
- Run it against the page as Task 1 left it, keep the red output for Task 3, and commit the harness alone: `test(quick-261211-txy): add a stubbed whole-paste check of the rollback blocks`.

**B. The page (GREEN).** In § Incident: rolling back, replace the single block under "The second layer, step by step:" with three fenced bash blocks. Put a one-line prose lead-in before each, saying what it does and that block 1 changes nothing.
- **Block 1, read both digests.** Keep the deploy-run comment and the `gh run list` line unchanged, and the `T=`, `CLUSTER=` and `SERVICE=` lines with their trailing comments unchanged.
  - Replace the comment that claims "any status but 0 stops the rollback here" with one saying that the block records the running digest for the restore and tests the read's status itself.
  - Empty `R` before the read, so a value left from an earlier paste cannot pass for a fresh record.
  - Keep the digest read exactly as it is now, writing to `~/running-image.txt`. On the very next line, capture its exit status in a variable named `s`. Never use `status`: it is a read-only special parameter in zsh, the macOS default shell.
  - Print `status=` with that value.
  - In an `if` on that value being 0: read `R` from the file with the existing `sed` line and print `R=` with its value. Otherwise, print a line beginning `STOP:` that says no digest was recorded and blocks 2 and 3 will refuse, then show the file with `cat`.
  - Keep the `P` comment and the `aws ecr describe-images` lines unchanged, followed by printing `P=` with its value.
- **Block 2, plan only.**
  - A comment saying it changes nothing and that the operator reads the plan before block 3.
  - Remove any earlier saved plan at `"$T/tfplan"`. The plan file lives in `$T`, because `-chdir` resolves `-out=tfplan` there.
  - Then, only when both `R` and `P` begin with `sha256:` (a `case` test works in bash and zsh), run the existing `terraform -chdir="$T" plan` line unchanged. Otherwise, print a `STOP:` line that names the missing digest and says no plan was made.
- **Block 3, apply.**
  - A comment saying the operator pastes it only after block 2's plan showed exactly the two changes named below, and that the block itself tests only that `R` is recorded and a saved plan exists.
  - Only when `R` begins with `sha256:` and `"$T/tfplan"` is non-empty, run the existing apply, `aws ecs wait` and `curl` health lines unchanged. Otherwise, print a `STOP:` line saying nothing was applied.
- Every guard is an `if`/`case` that falls through. Never turn on the shell's exit-on-error option, and never leave a block by exiting or returning: an interactive terminal would close mid-incident.

**C. The paragraph after the blocks** (it begins "`<repository>` is the last part of"). Rewrite its expectations per block.
- Block 1 prints `status=0`, `R=sha256:…` and `P=sha256:…`, and `~/running-image.txt` holds the `running_task_definition=` and `running_image_digest=` lines. `R` and `P` differ. Any other status prints `STOP:`, leaves `R` empty, and blocks 2 and 3 then refuse.
- Block 2's plan changes exactly the replacement of `module.frontend.aws_ecs_task_definition.app` and the update of `module.frontend.aws_ecs_service.app`. Any other plan ends the rollback there, and block 3 is not pasted. Say plainly that this stop is the operator's reading, not a test.
- After block 3 the service is stable and `/api/health` answers as now.
- The restore: in the same shell, set `P=$R` and paste blocks 2 and 3 again, reading the plan between them. Block 1 is not pasted again before the restore, because it would write the rolled-back digest over the record in `~/running-image.txt`.
- Keep the `<repository>` sentence, the sentences on the Terraform state naming `P` until the next deploy, and the two infrastructure README links unchanged.
- Leave the staging rehearsal paragraph after it unchanged. Add no claim that the new blocks ran on staging: they are checked only with stubs.
- No historical narrative, planning references or review ids in the page or its block comments (CLAUDE.md § Comment Hygiene).
- Leave the section's `**When:**` line and the three-layer list unchanged.

**D.** Run Prettier on the page from `apps/docs`, run the harness until it prints `cases=7 failed=0`, and commit the page alone: `docs(quick-261211-txy): split the rollback into blocks that test their own preconditions`. Record this commit's sha as `WR07_HEAD`.
  </action>
  <verify>
    <automated>bash .planning/workstreams/contestant-production/quick/261211-txy-fix-phase-210-advisories-wr-07-enforce-r/rollback-blocks-check.sh  # [HEAD=error:127 EXPECT==0 @8a13b115b] exit status; last line cases=7 failed=0</automated>
  </verify>
  <acceptance_criteria>
    - Path used below: `L='apps/docs/src/routes/(content)/developers-guide/deployment/contestant-app-launch/+page.md'`
    - Harness, red run against the page at `WR09_HEAD`: last line `cases=7 failed=5` (recorded in Task 3; any other count explained there)
    - Harness, green run: exit 0, last line `cases=7 failed=0` [HEAD=error:127 EXPECT==0 @8a13b115b]
    - Bash blocks in the rollback section: `awk '/^## Incident: rolling back/{f=1;next} /^## /{f=0} f' "$L" | grep -c '^```bash'` [HEAD=1 EXPECT==3 @8a13b115b]
    - `STOP:` lines in the rollback section: same awk, `grep -c 'STOP:'` [HEAD=0 EXPECT>=3 @8a13b115b]
    - No block can close the terminal: same awk, `grep -cE '^[[:space:]]*(set -e|exit|return)([[:space:]]|$)'` [HEAD=0 EXPECT==0 @8a13b115b GUARD MUTATION: add a line `exit 1` to any rollback block]
    - No `status` assignment: same awk, `grep -cE '(^|[;[:space:]])status=\$'` [HEAD=0 EXPECT==0 @8a13b115b GUARD MUTATION: put `status=$?` on its own line after the digest read]
    - Command-extract hash equals CMD_HASH_SHOWN, as `present`/`absent` [HEAD=present EXPECT==absent @8a13b115b] (the commands change on purpose; Task 3 records the new hash)
    - `**When:**` lines unchanged: `grep -c '^\*\*When:\*\*' "$L"` equals its value at `WR09_HEAD`. Write `git diff WR09_HEAD WR07_HEAD -- "$L"` to a temp file first and check its exit status is 0; then `grep -c '^[-+]\*\*When:\*\*'` on that file is 0
    - The harness commit holds only the harness, and the page commit holds only the page.
  </acceptance_criteria>
  <reversibility rating="reversible">The page change is a docs edit, reverted with one commit. It moves the page off the approved command hash, which the operator's re-approval (not this plan) settles.</reversibility>
  <done>The stubbed check was red on the old single block (5 of 7 cases) and is green on the new three blocks (7 of 7) under bash and zsh. A failed digest read or a missing earlier digest makes no plan and no apply, plan and apply are in different blocks, and the page's prose matches the blocks. The harness and the page are in two separate commits.</done>
</task>

<task type="auto">
  <name>Task 3: the re-approval sheet: old and new command-extract hashes, the extract diff, REAPPROVAL=required, and the final docs gates</name>
  <files>.planning/workstreams/contestant-production/quick/261211-txy-fix-phase-210-advisories-wr-07-enforce-r/261211-txy-command-changes.md</files>
  <action>
1. Compute the command extract with the awk of `evidence/210-08-command-changes.md` and hash it with `shasum -a 256` at three commits. For each, write `git show <sha>:<runbook path>` to a temp file first and check its exit status is 0, then run the awk on that file: a `git show` feeding a pipe would hide a bad sha behind the hash of empty input. The three commits are `98ff102ae` (the re-approved head), `WR09_HEAD` and `WR07_HEAD`. The first two must both equal `3d0936b3b6945f6638066b6883739fc64bf10364ef600b577355190953fc7420`. If either differs, stop and report: Task 1 broke the WR-09-is-prose-only proof.
2. Write `261211-txy-command-changes.md` in this quick task's directory, in the shape of `evidence/210-08-command-changes.md`:
   - A one-paragraph lead naming the page, the advisory (WR-07 changes commands, WR-09 prose only) and the extract method, with the awk line in a fenced block.
   - Then the `KEY=value` lines: `REAPPROVED_HEAD=98ff102ae8bf8681dff989d5a3f468707646729b`, `CMD_HASH_SHOWN=3d0936b3b6945f6638066b6883739fc64bf10364ef600b577355190953fc7420`, `WR09_HEAD=<full sha>`, `CMD_HASH_WR09=<hash>`, `WR07_HEAD=<full sha>`, `CMD_HASH_WR07=<hash>`, `WHEN_LINES_CHANGED=0`, `REMOVED_COMMAND_LINES=<n>`, `ADDED_COMMAND_LINES=<n>` (the `-` and `+` lines of the extract diff, its two header lines excluded), `REAPPROVAL=required`.
   - A section with the unified diff of the extract at `WR09_HEAD` against `WR07_HEAD`, in a four-backtick diff fence.
   - A section with the two prose changes of WR-09 (each before and after), for the operator's information.
   - The harness's red and green last lines with the commit each ran against.
   - A closing paragraph, stated plainly: the changed rollback commands have not been re-approved. The operator must re-approve them in their own words, at top level, before launch. Until then the page's command-extract hash (`CMD_HASH_WR07`) is not the hash the operator approved (`CMD_HASH_SHOWN`). Write no line that reads as an approval, and no `REAPPROVAL_DATE`.
   - Then the commands that re-run the gate, for whoever shows the sheet to the operator: the harness, and the hash recomputation.
3. Run the final docs gates on the tree as committed: the docs build with the compiled runbook module containing `STOP:`, the link check at `Total findings: 0`, and Prettier on both pages from `apps/docs`.
4. Commit the sheet alone: `docs(quick-261211-txy): record the rollback command change for the operator's re-approval`.
5. The SUMMARY must repeat `CMD_HASH_SHOWN`, `CMD_HASH_WR09`, `CMD_HASH_WR07` and `REAPPROVAL=required`, and the plain sentence that the changed rollback commands need the operator's re-approval before launch. It must also say that the pre-launch todo still carries WR-08 open.
  </action>
  <verify>
    <automated>L='apps/docs/src/routes/(content)/developers-guide/deployment/contestant-app-launch/+page.md'; E='.planning/workstreams/contestant-production/quick/261211-txy-fix-phase-210-advisories-wr-07-enforce-r/261211-txy-command-changes.md'; O='apps/docs/.svelte-kit/output/server/entries/pages/(content)/developers-guide'; W=$(mktemp -d); H=$(awk 'BEGIN { t = sprintf("%c%c%c", 96, 96, 96) } { s = $0; sub(/^[[:space:]]+/, "", s) } index(s, t) == 1 { f = !f; print; next } f || /^\*\*When:\*\*/' "$L" | shasum -a 256 | cut -d' ' -f1); test "$H" != 3d0936b3b6945f6638066b6883739fc64bf10364ef600b577355190953fc7420 && grep -qx "CMD_HASH_WR07=$H" "$E" && grep -qx 'CMD_HASH_WR09=3d0936b3b6945f6638066b6883739fc64bf10364ef600b577355190953fc7420' "$E" && grep -qx 'REAPPROVAL=required' "$E" && yarn workspace @openvaa/docs build > "$W/build.txt" 2>&1 && grep -q 'STOP:' "$O/deployment/contestant-app-launch/_page.md.js" && yarn workspace @openvaa/docs validate:links --check > "$W/links.txt" 2>&1 && grep -q 'Total findings: 0' "$W/links.txt" && (cd apps/docs && yarn prettier --check 'src/routes/(content)/developers-guide/deployment/contestant-app-launch/+page.md' 'src/routes/(content)/developers-guide/backend/authentication/+page.md') && echo SHEET_OK  # [HEAD=absent EXPECT==present @8a13b115b] prints SHEET_OK</automated>
  </verify>
  <acceptance_criteria>
    - Path used below: `E='.planning/workstreams/contestant-production/quick/261211-txy-fix-phase-210-advisories-wr-07-enforce-r/261211-txy-command-changes.md'`
    - `grep -c '^REAPPROVAL=required$' "$E"` [HEAD=error:2 EXPECT==1 @8a13b115b]
    - `grep -c '^REAPPROVAL_DATE=' "$E"` [HEAD=error:2 EXPECT==0 @8a13b115b] (no approval is recorded)
    - `grep -c '^CMD_HASH_WR09=3d0936b3b6945f6638066b6883739fc64bf10364ef600b577355190953fc7420$' "$E"` [HEAD=error:2 EXPECT==1 @8a13b115b]
    - `CMD_HASH_WR07` in the sheet equals the hash recomputed from the committed page at `WR07_HEAD`, and differs from `CMD_HASH_SHOWN`
    - `WHEN_LINES_CHANGED=0` in the sheet, and the extract diff shows changes only inside § Incident: rolling back's blocks
    - The final commit holds only the sheet. `git log --format=%s 8a13b115b..HEAD` shows exactly the four `quick-261211-txy` commits of Tasks 1 to 3 (the pages, the harness, the rollback page change, the sheet).
  </acceptance_criteria>
  <done>The re-approval sheet records the old hash (unchanged by WR-09), the new hash (changed by WR-07), the extract diff and `REAPPROVAL=required`, and says plainly that the operator must re-approve before launch. The final docs gates are green on the committed tree.</done>
</task>

</tasks>

<threat_model>
## Trust Boundaries

| Boundary | Description |
|----------|-------------|
| public docs page → operator's production shell | The operator pastes the rollback blocks into a shell signed in to the production AWS account; what the blocks do unattended is what reaches production |
| approved procedure → launch | Phase 210 bound the operator's approval to the command-extract hash; a command change crosses that boundary |
| docs prose → operator's sizing decision | A claim on the pages about what was measured sets how the auth limits are sized |

## STRIDE Threat Register

| Threat ID | Category | Component | Severity | Disposition | Mitigation Plan |
|-----------|----------|-----------|----------|-------------|-----------------|
| T-txy-01 | Tampering | § Incident: rolling back blocks | high | mitigate | Block 1 tests the digest read's own status and leaves `R` empty on failure; block 2 plans only with two `sha256:` digests; block 3 applies only with `R` and a saved plan. `rollback-blocks-check.sh` proves a whole paste with a failed read or a missing `P` makes no plan and no apply, under bash and zsh |
| T-txy-02 | Repudiation | the operator's approval of the runbook | high | mitigate | The new command-extract hash is recorded beside `CMD_HASH_SHOWN` with `REAPPROVAL=required` and the extract diff; no approval line or date is written; approval is obtained at top level from the operator's own words, outside this plan |
| T-txy-03 | Denial of service | the operator's terminal during an incident | medium | mitigate | No exit-on-error option, `exit` or `return` in any block (guard gate in Task 2); every guard falls through with a `STOP:` line |
| T-txy-04 | Tampering | budget bullet and Known residuals item (WR-09) | medium | mitigate | Only the recorded facts are stated: the email half measured 2026-12-09 (207-09 session 1 evidence), the code half and the two-client check open; the code sign-in's budget stays treated as shared |
| T-txy-05 | Information disclosure | docs page and harness | low | mitigate | Placeholders only on the page (`<repository>`, `<last good commit>`); the harness uses fake digests in a temp directory, a stub-only `PATH` (no real `terraform`, `aws`, `gh`), and writes nothing into the repository |
| T-txy-SC | Tampering | npm/pip/cargo installs | high | accept | No package is installed by this plan; nothing to gate |
</threat_model>

<verification>
- Task 1's tracer command prints `TRACER_OK`: both pages compiled with their edits, links clean, Prettier clean, command-extract hash still `3d0936b3…7420`.
- `rollback-blocks-check.sh` red on the old block (`cases=7 failed=5`), green on the new blocks (`cases=7 failed=0`).
- Task 3's command prints `SHEET_OK`: new hash recorded and different from `CMD_HASH_SHOWN`, `CMD_HASH_WR09` equal to it, `REAPPROVAL=required`, final docs gates green.
- `git log --format=%s 8a13b115b..HEAD` shows the four commits of this plan, and `git show --name-only` of each lists only that commit's named paths. None of the 46 unrelated dirty files is committed.
- No E2E run: no E2E project serves the docs site, and no file under `apps/frontend`, `packages`, `tests`, `apps/supabase` or `infra` changes (`git diff --name-only 8a13b115b..HEAD -- apps/frontend packages tests apps/supabase infra` is empty).
</verification>

<success_criteria>
- WR-07: the rollback stops by itself without a restore digest. A whole paste cannot run on into plan and apply, and the stop between plan and apply is stated on the page as the operator's.
- WR-09: the runbook and the authentication page state the same measured half (email sign-in, staging, 2026-12-09) and open half (code sign-in, two-client check), with no measurement claimed that the evidence lacks.
- WR-09 left the command-extract hash unchanged (proven at `WR09_HEAD`). WR-07's new hash is recorded with `REAPPROVAL=required`, and the SUMMARY says plainly that the operator must re-approve the changed commands before launch.
- Docs build, link check and Prettier are green.
</success_criteria>

<output>
Create `.planning/workstreams/contestant-production/quick/261211-txy-fix-phase-210-advisories-wr-07-enforce-r/261211-txy-SUMMARY.md` when done. It must carry these lines verbatim in form:
- `CMD_HASH_SHOWN=3d0936b3b6945f6638066b6883739fc64bf10364ef600b577355190953fc7420`
- `CMD_HASH_WR09=<hash>`
- `CMD_HASH_WR07=<hash>`
- `REAPPROVAL=required`
- The plain sentence: "The rollback commands changed by WR-07 have not been re-approved; the operator must re-approve them before launch."

It must also carry the harness's red and green lines, and the note that WR-08 stays open on the pre-launch todo.
</output>
