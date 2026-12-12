# 210-08: the runbook's commands changed since the approval

The launch runbook, `apps/docs/src/routes/(content)/developers-guide/deployment/contestant-app-launch/+page.md`, was approved by the operator at `APPROVAL_HEAD`. Review findings WR-04 and WR-03 change commands on it; WR-05 changes prose only. This record lists every changed command line before and after, for the operator's re-approval in plan 210-10.

The command extract is every line that opens or closes a fenced block, whatever its indent, the lines inside the blocks, and every line beginning `**When:**`, taken with:

```sh
awk 'BEGIN { t = sprintf("%c%c%c", 96, 96, 96) } { s = $0; sub(/^[[:space:]]+/, "", s) } index(s, t) == 1 { f = !f; print; next } f || /^\*\*When:\*\*/'
```

and hashed with `shasum -a 256`. `REMOVED_COMMAND_LINES` and `ADDED_COMMAND_LINES` count the `-` and `+` lines of the unified diff below, its two header lines excluded.

APPROVAL_HEAD=4c6ec4f64778858efbb685ccddd2dc4c8b4055a5
FIX_HEAD=e6eb53c61951f5a8f492f3b288488ac50b06ab9c
CMD_HASH_APPROVAL=68f99610d0782ac12d75def50a3e424b334d73661030e58827fd416b5c0a8191
CMD_HASH_FIX=3d0936b3b6945f6638066b6883739fc64bf10364ef600b577355190953fc7420
WHEN_LINES_CHANGED=0
REMOVED_COMMAND_LINES=5
ADDED_COMMAND_LINES=23

## The command diff, approval to fix

````diff
--- approval
+++ fix
@@ -26,6 +26,9 @@
   psql -X -f infra/scripts/contestant-access.sql
 ```
 **When:** before launch day, after the closing step. Each check below reads and writes nothing; the settings command is used here in its read form only.
+```bash
+export PUBLIC_PROJECT_ID=<project id>
+```
    ```bash
    node infra/scripts/probe-hosted.mjs \
      --root <downstream clone>/infra/envs/nuorten-2027/supabase
@@ -40,10 +43,22 @@
    psql -X -f infra/scripts/check-deployment-settings.sql
    ```
    ```bash
-   psql -X -At -c "select default_locale from public.projects where id = '$PUBLIC_PROJECT_ID'"
+   psql -X -At <<'SQL'
+   \set ON_ERROR_STOP on
+   \getenv project_id PUBLIC_PROJECT_ID
+   SELECT default_locale FROM public.projects
+   WHERE id = $1::uuid \bind :project_id \g
+   SQL
    ```
    ```bash
-   psql -X -At -c "select customization #> array['translationOverrides','dynamic.appName'] is not null from public.app_settings where project_id = '$PUBLIC_PROJECT_ID'"
+   psql -X -At <<'SQL'
+   \set ON_ERROR_STOP on
+   \getenv project_id PUBLIC_PROJECT_ID
+   SELECT customization #> array['translationOverrides', 'dynamic.appName']
+     IS NOT NULL
+   FROM public.app_settings
+   WHERE project_id = $1::uuid \bind :project_id \g
+   SQL
    ```
    ```
    filter @message like "but this build's base locale is"
@@ -97,9 +112,12 @@
 CLUSTER=$(terraform -chdir="$T" output -raw cluster_name)    # openvaa-nuorten-2027
 SERVICE=$(terraform -chdir="$T" output -raw service_name)    # openvaa-nuorten-2027-frontend
 
-# Record the digest that runs now, for the restore
-R=$(infra/scripts/running-image-digest.sh --cluster "$CLUSTER" --service "$SERVICE" \
-  | sed -n 's/^running_image_digest=//p')
+# Record the digest that runs now, for the restore. The status is read on the
+# next line, never through a pipe; any status but 0 stops the rollback here
+infra/scripts/running-image-digest.sh --cluster "$CLUSTER" \
+  --service "$SERVICE" > ~/running-image.txt
+echo "status=$?"
+R=$(sed -n 's/^running_image_digest=//p' ~/running-image.txt)
 
 # The earlier image's digest, by its tag, the full commit id
 P=$(aws ecr describe-images --repository-name <repository> \
````

## The budget bullet (§ Checks made off production), before and after

Before (at `APPROVAL_HEAD`):

> - **The shared per-address sign-in budget.** Measured on staging, because it writes test accounts and drives the auth service into its rate limit. The result is recorded under [Known residuals](/developers-guide/backend/authentication#known-residuals) of the authentication page.

After (at `FIX_HEAD`):

> - **The shared per-address sign-in budget.** Not yet measured: on staging, on 2026-12-11, neither half of the check was run. It is made on staging, not on production, because it writes test accounts and drives the auth service into its rate limit. Until it is measured, the budget is treated as shared, and `rate_limit_token_refresh` is sized for a shared budget. The check and its two remedies are under [Known residuals](/developers-guide/backend/authentication#known-residuals) of the authentication page.

## The new entry of § What this procedure does not cover

> - A measured answer to whether the auth service counts the Contestant App's sign-ins per client or once for the whole deployment. Until the check under [Checks made off production](#checks-made-off-production) is made, the budget is treated as shared.

## The changes, by section and finding

- **WR-04**, § Checks on the production project: a new block after the section's When paragraph exports `PUBLIC_PROJECT_ID=<project id>` once for the section (the When line itself is unchanged).
- **WR-04**, § Checks on the production project, check 4 (the default locale): a `psql -X -At` here-document with `\set ON_ERROR_STOP on`, `\getenv project_id PUBLIC_PROJECT_ID` and the query bound with `\bind :project_id \g`, replacing the `-c` form that spliced the shell variable into the SQL text. Its Expected line gains one sentence on the exit 3 `invalid input syntax for type uuid` an unexported id gives (prose).
- **WR-04**, § Checks on the production project, check 5 (the app name's translation override): the same here-document form, replacing the spliced `-c` form. Expected unchanged.
- **WR-03**, § Incident: rolling back, the second layer's block: the digest read writes `running-image-digest.sh`'s output to `~/running-image.txt`, prints `status=$?` on the next line and reads `R` from the file with `sed`, replacing the pipe into `sed`, which hid the script's status. The comment above it says the status is read directly and any status but 0 stops the rollback. The paragraph after the block gains the expected `status=0`, the two lines of the file, the stop on any other status and the file kept as the record of `R` (prose).
- **WR-05**, § Checks made off production and § What this procedure does not cover: the two bullets above, prose only, no command line.

No other command line and no When line differs between the two extracts.

## Read-only check of checks 4 and 5 on the local stack

Run on 2026-12-11 from the committed page's blocks, extracted and run with bash against the local stack (`127.0.0.1:54322`, project `00000000-0000-0000-0000-000000000001`), read-only:

- id exported: check 4 printed `en`, exit 0; check 5 printed `f`, exit 0 (the local seed's locale and no app-name override; production's expected answers are `fi` and `t`).
- id exported empty: check 4 printed `ERROR:  invalid input syntax for type uuid: ""`, exit 3.
- id not set at all: checks 4 and 5 each printed `ERROR:  invalid input syntax for type uuid: ":project_id"`, exit 3.
