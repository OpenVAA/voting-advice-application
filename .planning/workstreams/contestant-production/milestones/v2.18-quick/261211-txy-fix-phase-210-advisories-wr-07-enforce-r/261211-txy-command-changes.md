# 261211-txy: the runbook's rollback commands changed since the re-approval

The launch runbook, `apps/docs/src/routes/(content)/developers-guide/deployment/contestant-app-launch/+page.md`, was re-approved by the operator at `REAPPROVED_HEAD` with the command-extract hash `CMD_HASH_SHOWN` (phase 210, `evidence/210-10-reapproval.md`). Phase 210's advisory WR-09 changes prose only, and its commit (`WR09_HEAD`) leaves that hash unchanged. Advisory WR-07 changes commands: the single rollback block of § Incident: rolling back becomes three blocks (read, plan, apply) that test their own preconditions, at `WR07_HEAD`. This sheet lists every changed command line before and after, for the operator's re-approval.

The command extract is every line that opens or closes a fenced block, whatever its indent, the lines inside the blocks, and every line beginning `**When:**`, taken with the awk of `evidence/210-08-command-changes.md`:

```sh
awk 'BEGIN { t = sprintf("%c%c%c", 96, 96, 96) } { s = $0; sub(/^[[:space:]]+/, "", s) } index(s, t) == 1 { f = !f; print; next } f || /^\*\*When:\*\*/'
```

and hashed with `shasum -a 256`, each page read with `git show <sha>:<page>` into a file whose exit status was checked first. `REMOVED_COMMAND_LINES` and `ADDED_COMMAND_LINES` count the `-` and `+` lines of the unified diff below, its two header lines excluded.

REAPPROVED_HEAD=98ff102ae8bf8681dff989d5a3f468707646729b
CMD_HASH_SHOWN=3d0936b3b6945f6638066b6883739fc64bf10364ef600b577355190953fc7420
WR09_HEAD=ec9ccb4ee7a63900f9705f4351ae4d92798d1425
CMD_HASH_WR09=3d0936b3b6945f6638066b6883739fc64bf10364ef600b577355190953fc7420
WR07_HEAD=acacdd0d7e9eae490e403862a83bed7a375e5faa
CMD_HASH_WR07=3b31bc93a95e1de8cf9c926313d6776cee8bee13361f2e922391d80991b101cb
WHEN_LINES_CHANGED=0
REMOVED_COMMAND_LINES=9
ADDED_COMMAND_LINES=51
REAPPROVAL=required

## The command diff, WR09_HEAD to WR07_HEAD

Every change is inside § Incident: rolling back. No `**When:**` line and no block of any other section changed.

````diff
--- wr09
+++ wr07
@@ -112,23 +112,65 @@
 CLUSTER=$(terraform -chdir="$T" output -raw cluster_name)    # openvaa-nuorten-2027
 SERVICE=$(terraform -chdir="$T" output -raw service_name)    # openvaa-nuorten-2027-frontend
 
-# Record the digest that runs now, for the restore. The status is read on the
-# next line, never through a pipe; any status but 0 stops the rollback here
+# Record the digest that runs now, for the restore. The block tests the status
+# of the read itself, taken on the next line, never through a pipe. Without a
+# recorded digest R stays empty, and blocks 2 and 3 refuse
+R=
 infra/scripts/running-image-digest.sh --cluster "$CLUSTER" \
   --service "$SERVICE" > ~/running-image.txt
-echo "status=$?"
-R=$(sed -n 's/^running_image_digest=//p' ~/running-image.txt)
+s=$?
+echo "status=$s"
+if [ "$s" -eq 0 ]; then
+  R=$(sed -n 's/^running_image_digest=//p' ~/running-image.txt)
+  echo "R=$R"
+else
+  echo "STOP: no running digest was recorded; blocks 2 and 3 will refuse"
+  cat ~/running-image.txt
+fi
 
 # The earlier image's digest, by its tag, the full commit id
 P=$(aws ecr describe-images --repository-name <repository> \
   --image-ids imageTag=<last good commit> \
   --query 'imageDetails[0].imageDigest' --output text)
-
-terraform -chdir="$T" plan -input=false -var "image_digest=$P" -out=tfplan
-terraform -chdir="$T" apply -input=false tfplan
-aws ecs wait services-stable --cluster "$CLUSTER" --services "$SERVICE"
-curl -sS https://nuortenvaalikone.openvaa.org/api/health
+echo "P=$P"
 ```
+```bash
+# Plan only: this block changes nothing. Read the plan before pasting block 3
+rm -f "$T/tfplan"
+case "$R" in
+  sha256:*)
+    case "$P" in
+      sha256:*)
+        terraform -chdir="$T" plan -input=false -var "image_digest=$P" -out=tfplan
+        ;;
+      *)
+        echo "STOP: no digest of the earlier image (P); no plan was made"
+        ;;
+    esac
+    ;;
+  *)
+    echo "STOP: no recorded running digest (R); no plan was made"
+    ;;
+esac
+```
+```bash
+# Paste only after the plan of block 2 showed exactly the two changes named below.
+# The block itself tests only that R is recorded and that a saved plan exists
+case "$R" in
+  sha256:*)
+    if [ -s "$T/tfplan" ]; then
+      terraform -chdir="$T" apply -input=false tfplan
+      aws ecs wait services-stable --cluster "$CLUSTER" --services "$SERVICE"
+      curl -sS https://nuortenvaalikone.openvaa.org/api/health
+    else
+      echo "STOP: no saved plan from block 2; nothing was applied"
+    fi
+    ;;
+  *)
+    echo "STOP: no recorded running digest (R); nothing was applied"
+    ;;
+esac
+```
 **When:** candidates report problems, or errors appear in the logs.
   ```bash
   POSTHOG_PERSONAL_API_KEY=... infra/scripts/posthog-read.sh --project <digits> \
````

The prose after the blocks was rewritten to match them: block 1 prints `status=0`, `R=sha256:…` and `P=sha256:…`, and any other status prints `STOP:` and leaves `R` empty; block 2's plan must show exactly the replacement of `module.frontend.aws_ecs_task_definition.app` and the update of `module.frontend.aws_ecs_service.app`, and the page says that this stop is the operator's reading, not a test; the restore sets `P=$R` in the same shell and pastes blocks 2 and 3 again, without block 1.

## The prose changes of WR-09, for information

These change no command line (the hash at `WR09_HEAD` equals `CMD_HASH_SHOWN`).

1. Runbook, § Checks made off production, the budget bullet.
   - Before: "Not yet measured: on staging, on 2026-12-11, neither half of the check was run. … Until it is measured, the budget is treated as shared, and `rate_limit_token_refresh` is sized for a shared budget."
   - After: "Measured on staging on 2026-12-09 for the email sign-in, which the frontend server makes: in the candidate load test, every candidate's password sign-in counted against the address of the one frontend task, and the refusals were the auth service's `Request rate limit reached`, so the email sign-in spends one budget per frontend task address. Not measured for the code sign-in, which reaches the auth service from the address of the `account-access` function, the edge runtime's. On staging, on 2026-12-11, the authentication page's two-client check was not run for either sign-in. … `rate_limit_token_refresh` is sized by the rule of Hosted Supabase settings § The settings, which assumes one budget per server address, and the code sign-in's budget is treated as shared until it is measured."
2. Runbook, § What this procedure does not cover.
   - Before: "A measured answer to whether the auth service counts the Contestant App's sign-ins per client or once for the whole deployment. Until the check under Checks made off production is made, the budget is treated as shared."
   - After: "A measured answer to whether the auth service counts the code sign-in, which the `account-access` function makes, per client or once for the whole deployment. The email sign-in's recorded answer is under Checks made off production. Until the code sign-in is measured, its budget is treated as shared."
3. Authentication page, § Known residuals, the code sign-in budget item.
   - "That was measured on the staging project:" now reads "That was measured on the staging project on 2026-12-09:".
   - Before: "On staging, on 2026-12-11, neither half of that check was run, so whether the budget is shared stays open and the item stays a pre-launch risk: until it is measured, a deployment treats the budget as shared."
   - After: "On staging, on 2026-12-11, that two-client check was run for neither sign-in. The email sign-in's budget is known from the staging measurement above, one per frontend task address; the code sign-in's half is not measured, so the item stays a pre-launch risk, and a deployment treats the code sign-in's budget as shared until it is measured."

## The stubbed whole-paste check

`rollback-blocks-check.sh` (this directory) extracts every fenced bash block of § Incident: rolling back, joins them in page order as one paste, and runs it under `bash --norc --noprofile` and `zsh -f` with stubbed `terraform`, `aws`, `gh`, `curl` and `running-image-digest.sh`, a stub-only `PATH` and a temporary `HOME`.

RED_RUN_AGAINST=ec9ccb4ee7a63900f9705f4351ae4d92798d1425
RED_LAST_LINE=cases=7 failed=5
GREEN_RUN_AGAINST=acacdd0d7e9eae490e403862a83bed7a375e5faa
GREEN_LAST_LINE=cases=7 failed=0

The red run failed the structure case (one block) and the four failure-mode cases (a failed digest read or an unreadable earlier digest still planned and applied); the two `ok` cases passed on the old block as well, as expected.

Not covered by the check: an interactive zsh without the `INTERACTIVE_COMMENTS` option (zsh's default, so a plain macOS terminal unless the user's configuration sets it). There `#` does not start a comment. A probe with the same stubs, pasting into `zsh -f -i`, showed that the lines the page carries unchanged from the approved block break the paste there: the trailing comments of the `CLUSTER=` and `SERVICE=` lines make those assignments run as a command named `#`, and the apostrophe in the comment "The earlier image's digest" opens a quote that swallows the following lines. In that shell no plan and no apply ran in any case, but the success path does not work either, and the failure cases end without a `STOP:` line. With `setopt interactivecomments`, and under interactive bash, the same probe passed all seven cases. Whether the runbook should drop its in-block comments, or tell the operator to run `setopt interactivecomments` first, is a decision for the operator with the re-approval.

## Re-approval

The changed rollback commands have not been re-approved. The operator must re-approve them in their own words, at top level, before launch. Until then the page's command-extract hash, `CMD_HASH_WR07`, is not the hash the operator approved, `CMD_HASH_SHOWN`.

The commands that re-run the gate, from the repository root:

```sh
bash .planning/workstreams/contestant-production/quick/261211-txy-fix-phase-210-advisories-wr-07-enforce-r/rollback-blocks-check.sh
```

```sh
awk 'BEGIN { t = sprintf("%c%c%c", 96, 96, 96) } { s = $0; sub(/^[[:space:]]+/, "", s) } index(s, t) == 1 { f = !f; print; next } f || /^\*\*When:\*\*/' \
  'apps/docs/src/routes/(content)/developers-guide/deployment/contestant-app-launch/+page.md' | shasum -a 256
```
