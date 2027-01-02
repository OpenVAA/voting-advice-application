# Deployment

A production OpenVAA has three parts:

- **The frontend on AWS.** The SvelteKit app is built into a Node container from [`apps/frontend/Dockerfile`](https://github.com/OpenVAA/voting-advice-application/blob/main/apps/frontend/Dockerfile) and runs as an ECS service behind a load balancer and a CloudFront distribution, in an AWS account of your own. Terraform under [`infra/`](https://github.com/OpenVAA/voting-advice-application/tree/main/infra) writes every resource of it.
- **The backend**, a hosted [Supabase](https://supabase.com/) project: the database, Auth, Storage and the Edge Functions. You create the project by hand; the Supabase Terraform module imports it and writes its auth and API settings and its function secrets.
- **The deploy pipeline**, [`.github/workflows/deploy.yml`](https://github.com/OpenVAA/voting-advice-application/blob/main/.github/workflows/deploy.yml). A run asks a GitHub environment's required reviewer twice. Once the first review is approved it builds one commit and plans the AWS root, printing the plan in the run's summary; once the second is approved, with that plan on screen, it pushes the migrations and the functions, applies the AWS root, refusing a plan that differs from the one shown, and, for a deployment that opts in, runs a smoke test against the deployed site.

One AWS account can host more than one deployment: each is an entry of a deployment map, with its own roles, image repository, roots and branches. [Adding a deployment from a downstream repository](#adding-a-deployment-from-a-downstream-repository) adds one beside an existing deployment.

The frontend reads its configuration at run time (see [Environment variables](/developers-guide/configuration/environmental-variables)), so the same image works in any environment once its variables are set.

## From an empty account to a tested instance

The stages below take an empty AWS account and a new Supabase project to a tested instance, in the order of [`infra/README.md` § Order](https://github.com/OpenVAA/voting-advice-application/blob/main/infra/README.md#order):

1. [Fork and configure](#fork-and-configure)
2. [The account-level root](#the-account-level-root)
3. [The zone and mail root](#the-zone-and-mail-root)
4. [The Supabase project](#the-supabase-project)
5. [The two parameters](#the-two-parameters)
6. [The AWS root and its image](#the-aws-root-and-its-image)
7. [Checking the instance](#checking-the-instance)
8. [The deploy pipeline](#the-deploy-pipeline)

Each stage gives the step, its command against your copy of a root, and the result to expect, and links the runbook step where it was measured. The runbooks under `infra/` are the record of OpenVAA's own staging deployment, the worked instance of this guide: "observed on staging" with a date cites a row of that runbook's Observations table. They hold the full procedure of each step, with its stop rules and the lines to read back; the commands here are the steps' core. The placeholders are `<account-id>` (your AWS account id), `<your-environment>` (the name of your environment, such as `production`), `<your-domain>` (the domain the site serves), `<state-bucket>` (your state bucket) and `<project-ref>` (your Supabase project's ref).

The HCL is kept to what OpenTofu also accepts; the repository runs and tests it with Terraform 1.17, the version `infra/.terraform-version` pins. [§ Prerequisites](https://github.com/OpenVAA/voting-advice-application/blob/main/infra/README.md#prerequisites) lists the tools and the AWS identity an apply needs; the later stages also use `psql` and Docker with buildx. [§ Rules of every apply](https://github.com/OpenVAA/voting-advice-application/blob/main/infra/README.md#rules-of-every-apply) holds for every command below: an exit status is read on the line after its command and never through a pipe, a secret is typed into one shell session and written to no file, and `terraform.tfvars` is tracked and public, so it holds no secret.

### Fork and configure

Fork the repository and make the changes your instance needs. At least edit the [static settings](/developers-guide/configuration/static-settings) in `packages/app-shared/src/settings/staticSettings.ts`: the locales, colours, font and admin email.

Then copy the template roots. `infra/envs/example/` holds the zone-and-mail, Supabase and AWS roots with stand-in values, and `infra/bootstrap/example.tfvars` the account-level root's:

```bash
cp infra/bootstrap/example.tfvars infra/bootstrap/terraform.tfvars
mkdir -p infra/envs/<your-environment>
for r in dns-mail supabase aws; do
  cp -R "infra/envs/example/$r" "infra/envs/<your-environment>/$r"
done
```

In each copy replace every stand-in: the account id `000000000000` with `<account-id>`, the domain `vaa.example.org` with `<your-domain>`, the bucket `REPLACE-ME-tfstate` in the backend block with `<state-bucket>` and `example` in the state key with `<your-environment>`; in `infra/bootstrap` also the bucket of `backend.tf`. Then replace the deployment map `infra/bootstrap/deployments.auto.tfvars.json` with one entry keyed `<your-environment>`, shaped like `infra/bootstrap/example-deployments.json`: your repository's ids, the prefix of the OIDC subjects in the form your repository's tokens carry, the deploy branches, the zone and the domain. An unedited copy cannot be applied: each stand-in account id makes the provider refuse every real shell. [§ Example environment](https://github.com/OpenVAA/voting-advice-application/blob/main/infra/README.md#example-environment) describes each replacement and the two prefix forms.

### The account-level root

`infra/bootstrap` holds what every other root rests on: the state bucket, the GitHub OIDC provider and the monthly budget with its alert, once for the account, and for each entry of the deployment map `infra/bootstrap/deployments.auto.tfvars.json` the image registry, the plan and deploy roles and the frontend's execution role. The entry's key names the deployment's roots `infra/envs/<key>/`, its pipeline state key and its roles, and the workflows act only on the entries whose repository id is their repository's own ([Step 11](https://github.com/OpenVAA/voting-advice-application/blob/main/infra/bootstrap/README.md#step-11-the-deployment-map)). Its first apply runs on local state through an untracked backend override, because the bucket its backend names does not exist yet; the state then moves into that bucket.

The execution role's policy names the parameter store's AWS-managed key `alias/aws/ssm`, which AWS creates only when a SecureString parameter first uses it, and the plan of this root fails on reading that key until then ([Step 8](https://github.com/OpenVAA/voting-advice-application/blob/main/infra/bootstrap/README.md#step-8-the-frontend-execution-role), its precondition). On a new account, run `put ANALYTICS_POSTHOG_KEY` of [The two parameters](#the-two-parameters) before this root's first plan; a stand-in value serves, and the publishable key follows once the Supabase project exists.

```bash
cd infra/bootstrap
export TF_VAR_alert_email='<your-address>'
printf 'terraform {\n  backend "local" {}\n}\n' > backend_override.tf
terraform init -input=false
terraform plan -input=false -out=tfplan
terraform apply -input=false tfplan; echo "apply_exit=$?"
rm tfplan backend_override.tf
terraform init -migrate-state
terraform plan -input=false -detailed-exitcode; echo "plan_exit=$?"
```

The second plan exits 0, no change, with the state in `<state-bucket>`; remove the local `terraform.tfstate` files only after reading the remote copy back. Observed on staging, 2026-10-21: the first apply on local state created 23 resources, and after the migration the second plan showed no change ([Step 2](https://github.com/OpenVAA/voting-advice-application/blob/main/infra/bootstrap/README.md#step-2-first-apply-with-local-state), [Step 3](https://github.com/OpenVAA/voting-advice-application/blob/main/infra/bootstrap/README.md#step-3-migrate-the-state-and-plan-again), [Observations](https://github.com/OpenVAA/voting-advice-application/blob/main/infra/bootstrap/README.md#observations)). The runbook's Step 7 tests the budget alert at a low amount before raising it, and Step 9 proves the deploy role's policies before they are applied.

### The zone and mail root

`infra/envs/<your-environment>/dns-mail` holds the public hosted zone of `<your-domain>`, the SES mail identity with its DKIM, MAIL FROM and DMARC records, and the SMTP user whose credentials the Supabase project sends mail with.

```bash
cd infra/envs/<your-environment>/dns-mail
terraform init -input=false
terraform plan -input=false -out=tfplan
terraform apply -input=false tfplan; echo "apply_exit=$?"
rm tfplan
terraform output name_servers
```

Add the four name servers it prints as `NS` records at the DNS host of the parent zone, by hand: the parent zone is outside every root. Once the delegation resolves, the identity verifies. Observed on staging, 2026-10-22: the root added 14 resources; the parent zone's name servers then returned a referral naming exactly the zone's four name servers, and the identity read as verified for sending with DKIM and the MAIL FROM domain both `SUCCESS` ([Step 1](https://github.com/OpenVAA/voting-advice-application/blob/main/infra/envs/staging/dns-mail/README.md#step-1-first-apply), [Step 5](https://github.com/OpenVAA/voting-advice-application/blob/main/infra/envs/staging/dns-mail/README.md#step-5-the-delegation-at-the-parent-zones-dns-host), [Step 7](https://github.com/OpenVAA/voting-advice-application/blob/main/infra/envs/staging/dns-mail/README.md#step-7-the-wait-for-the-identity-to-verify), [Observations](https://github.com/OpenVAA/voting-advice-application/blob/main/infra/envs/staging/dns-mail/README.md#observations)).

AWS documents that a new account sends from the SES sandbox, which delivers only to verified addresses, until its production-access request is granted ([Step 8](https://github.com/OpenVAA/voting-advice-application/blob/main/infra/envs/staging/dns-mail/README.md#step-8-the-production-access-request)). Staging's account already had production access when it was read, on 2026-10-22, so no request was filed there; [SES: sandbox and production access](/developers-guide/deployment/operations#ses-sandbox-and-production-access) describes the request.

### The Supabase project

Create the project by hand in the Supabase dashboard, and choose its region first: a project's region cannot be changed later ([Step 8](https://github.com/OpenVAA/voting-advice-application/blob/main/infra/envs/staging/supabase/README.md#step-8-choose-the-region-and-create-the-project)). Write its ref, organisation slug, name and region into `infra/envs/<your-environment>/supabase/terraform.tfvars`, with `public_origin` set to `https://<your-domain>`. The root's `import` block imports the project, so no plan of it ever creates one.

**The root's settings.** One plan and one apply import the project and write its auth and API settings, its two hooks, the function secrets of `infra/modules/supabase/function-secrets.tf` (the SMTP ones among them) and, only while the send-email hook is off, the auth service's SMTP settings. The SMTP credentials come from the zone-and-mail root's outputs.

The root also needs the server's secret, `IDENTITY_CALLBACK_SERVER_SECRET`: the frontend server proves with it that a call to `password-sign-in`, `voter-session` or `identity-callback` is its own, so the functions and the task must hold the same value. Every deployment has one, with or without bank authentication. Make it once, as a parameter of the task, so that it reaches no command line and no file:

```bash
P=/openvaa/<your-environment>/frontend
openssl rand -hex 32 | tr -d '\n' | aws ssm put-parameter \
  --name "$P/IDENTITY_CALLBACK_SERVER_SECRET" \
  --type SecureString --value file:///dev/stdin \
  --tags Key=Project,Value=openvaa Key=Environment,Value=<your-environment> \
  > /dev/null; echo "put_exit=$?"
```

It prints `put_exit=0`. A parameter that already exists is refused with `ParameterAlreadyExists` and keeps its value. The plan reads it back:

```bash
cd "$(git rev-parse --show-toplevel)"
T=infra/envs/<your-environment>/supabase
D=infra/envs/<your-environment>/dns-mail
printf 'access token: '; read -rs SUPABASE_ACCESS_TOKEN; echo
printf 'database password: '; read -rs TF_VAR_database_password; echo
TF_VAR_smtp_user=$(terraform -chdir="$D" output -raw smtp_username)
TF_VAR_smtp_password=$(terraform -chdir="$D" output -raw smtp_password)
TF_VAR_identity_callback_server_secret=$(aws ssm get-parameter \
  --name "/openvaa/<your-environment>/frontend/IDENTITY_CALLBACK_SERVER_SECRET" \
  --with-decryption --query Parameter.Value --output text)
export SUPABASE_ACCESS_TOKEN TF_VAR_database_password \
  TF_VAR_smtp_user TF_VAR_smtp_password \
  TF_VAR_identity_callback_server_secret
terraform -chdir="$T" init -input=false
terraform -chdir="$T" plan -input=false -out=tfplan
terraform -chdir="$T" apply -input=false tfplan; echo "apply_exit=$?"
rm -f "$T/tfplan"
```

Read the plan before the apply. It imports the project with no change to it, and a plan that shows a destroy or a replacement is never applied, because the project holds the only copy of its data. The plan file holds the settings and the passwords in clear text, so it is removed after the apply and never shared. Observed on staging, 2026-11-09/10, on the throwaway project: the first apply imported the project and set the function secrets, then stopped on the API settings with a status 500 after they had been written; a new plan of the two resources not yet created applied with status 0. Observed on staging, 2026-11-11: the settings plan with `smtp` set applied whole, the next plan showed no change, and the project served every managed setting as declared ([Step 9](https://github.com/OpenVAA/voting-advice-application/blob/main/infra/envs/staging/supabase/README.md#step-9-import-the-project-and-make-the-first-plan), [Step 18](https://github.com/OpenVAA/voting-advice-application/blob/main/infra/envs/staging/supabase/README.md#step-18-the-settings-and-the-function-secrets), [Observations](https://github.com/OpenVAA/voting-advice-application/blob/main/infra/envs/staging/supabase/README.md#observations)). [Auth settings of a hosted project](#auth-settings-of-a-hosted-project) explains the auth settings, and [Hosted Supabase settings](/developers-guide/deployment/hosted-settings) lists each.

**Migrations and functions.** The Supabase CLI comes with `yarn install`. It runs from a work directory of its own, linked to the project, whose `supabase/` links to the repository's `config.toml`, `migrations` and `functions`, so that `apps/supabase` is never linked to a hosted project. `push-migrations.sh` shows the pending migrations, asks you to type the ref, pushes them and then checks the database for drift:

```bash
REF=<project-ref>
W=tmp/supabase-linked/$REF
mkdir -p "$W/supabase"
for p in config.toml migrations functions; do
  ln -sfn "$PWD/apps/supabase/supabase/$p" "$W/supabase/$p"
done
node_modules/.bin/supabase link --project-ref "$REF" --workdir "$W"
printf 'database password: '; read -rs SUPABASE_DB_PASSWORD; echo
export SUPABASE_DB_PASSWORD PGPASSWORD="$SUPABASE_DB_PASSWORD"
export PGHOST="db.$REF.supabase.co" PGPORT=5432 PGUSER=postgres PGDATABASE=postgres
infra/scripts/push-migrations.sh --ref "$REF" --workdir "$W"; echo "push_exit=$?"
node_modules/.bin/supabase functions deploy --project-ref "$REF" --workdir "$W"
echo "deploy_exit=$?"
```

When the direct host does not resolve from your workstation, use the session pooler on port 5432 with the user `postgres.<project-ref>`, never port 6543 ([Step 15](https://github.com/OpenVAA/voting-advice-application/blob/main/infra/envs/staging/supabase/README.md#step-15-the-connection-psql-uses)). The migrations create both storage buckets, `public-assets` (public) and `private-assets` (private), with their policies, so no bucket is created by hand; observed on staging, 2026-11-11, after the push. The CLI deploys each function with the `verify_jwt` its block of `config.toml` sets: `identity-callback`, `account-access`, `support-notify` and `mass-mail` run without JWT verification, `contestant-admin` with it; the database alone calls `support-notify` and `mass-mail`, with a service-role key the function checks itself. Observed on staging, 2026-11-11: the Management API listed the three functions `ACTIVE`, `verify_jwt` false for the first two; and with `account-access` so deployed, a `check-code` call carrying the anon key in `apikey` alone, with no `Authorization` header and no user token, reached the function and was answered 200 ([Step 16](https://github.com/OpenVAA/voting-advice-application/blob/main/infra/envs/staging/supabase/README.md#step-16-the-migrations), [Step 17](https://github.com/OpenVAA/voting-advice-application/blob/main/infra/envs/staging/supabase/README.md#step-17-the-functions), [Observations](https://github.com/OpenVAA/voting-advice-application/blob/main/infra/envs/staging/supabase/README.md#observations)). [Edge Functions](/developers-guide/backend/edge-functions) describes each function.

**The bootstrap.** The script `infra/scripts/bootstrap.sql`, not the account-level root `infra/bootstrap`, writes the rows a deployment needs that no migration can write: the account, the project named by `PUBLIC_PROJECT_ID` and its settings row, the two `storage_config` rows the storage cleanup reads, `behind_cloudflare` and, when `BOOTSTRAP_ACCESS_CALLER_MAX` is set, the per-caller limit of `account-access`. It takes its values from the shell, and [Bootstrap](/developers-guide/configuration/environmental-variables#bootstrap) lists each `BOOTSTRAP_*` variable with its default. `BOOTSTRAP_CANDIDATE_REGISTRATION_MODES` names the modes by which a candidate may claim an invitation, any of `identity_provider`, `email` and `code`; without it no candidate invitation can be claimed, and it sets the deployment's default, which a project takes into its settings row when it is created, so set it on the first run. An invitation mailed to a candidate needs `email`. `BOOTSTRAP_DEFAULT_LOCALE` is the project's default locale, the one the frontend serves without a URL prefix: the script writes it as the project's `default_locale`, `en` when it is not set. It can be any locale of `supportedLocales` that the project offers, and it can be changed later while the app runs, without a rebuild (see [Supported locales](/developers-guide/localization/supported-locales#changing-a-projects-locales)). Like the registration modes, it is written only into a project the script creates, so set it on the first run. `BOOTSTRAP_SUPPORTED_LOCALES` gives the database its copy of the deployment's `supportedLocales`, with which it refuses any other locale; set it again whenever that list changes. Read the server's seven logging settings first, because a server that logs the parameters of a statement would log the secret key ([Step 19](https://github.com/OpenVAA/voting-advice-application/blob/main/infra/envs/staging/supabase/README.md#step-19-the-servers-logging-settings)). In the same shell:

```bash
export PUBLIC_PROJECT_ID=<public_project_id of the root's terraform.tfvars>
export BOOTSTRAP_STORAGE_URL="https://$REF.supabase.co"
export BOOTSTRAP_BEHIND_CLOUDFLARE=true
export BOOTSTRAP_CANDIDATE_REGISTRATION_MODES=email
export BOOTSTRAP_DEFAULT_LOCALE=<the project's default locale, one of supportedLocales>
export BOOTSTRAP_SUPPORTED_LOCALES=<the codes of supportedLocales, separated by commas>
printf 'secret key: '; read -rs SUPABASE_SECRET_KEY; echo
export SUPABASE_SECRET_KEY
psql -X -f infra/scripts/bootstrap.sql; echo "bootstrap_exit=$?"
```

It exits 0 with every row in place, and a second run leaves the same rows. A project the script creates is closed to voters unless `BOOTSTRAP_OPEN_FOR_VOTERS` is `true`, and a project that exists already keeps its value. Observed on staging, 2026-11-11: two runs, each with status 0, left one account, one project, one settings row, the two `storage_config` rows and one `deployment_settings` row ([Step 20](https://github.com/OpenVAA/voting-advice-application/blob/main/infra/envs/staging/supabase/README.md#step-20-the-bootstrap)). `apps/supabase/supabase/seed.sql` is local development data: it creates two test users with a known password, so it is never run on a hosted database. `yarn check:seed`, the script `infra/scripts/check-seed.sql` that [§ Guards](https://github.com/OpenVAA/voting-advice-application/blob/main/infra/README.md#guards) of the infrastructure README describes, reads the database in the same shell and exits 3 naming any seed user, local address or demo key it finds, or a storage cleanup key that is neither a secret key nor a service-role JWT; it writes nothing.

**The bootstrap's two steps.** `bootstrap.sql` runs two scripts that stand beside it, in one transaction. `infra/scripts/bootstrap-deployment.sql` writes what belongs to the deployment: the account, the two `storage_config` rows and the row of `private.deployment_settings`. `infra/scripts/bootstrap-project.sql` creates the project named by `PUBLIC_PROJECT_ID` with its settings row, through the same database function that creates a project for a signed-in administrator. An existing project's own row and settings are left as they are. With `BOOTSTRAP_PROJECT_SUBDOMAIN` set, a project that has no subdomain yet is given that host as its primary one, in place of an earlier primary; a project that has one keeps its hosts. A deployment with one project needs only `bootstrap.sql`, and one that has already run it has nothing to change. Either step is run by itself the same way, with `psql -X -f` and its own variables: the deployment step to rotate a key or change a deployment setting, the project step to create the first project at another time. A deployment that serves several projects sets three deployment settings with the deployment step: `BOOTSTRAP_TENANT_ZONE`, the host under which each project gets a subdomain; `BOOTSTRAP_RESERVED_SUBDOMAINS`, the labels under that zone no project may take, which must name the label of every [deployment host](/developers-guide/configuration/environmental-variables#project-resolution) inside the zone except the built-in reserved ones (`www`, `admin`, `auth`, `api`, `origin` and `mail`); and `BOOTSTRAP_CANDIDATE_REGISTRATION_MODES`, the registration modes a new project starts with. The project step takes `BOOTSTRAP_PROJECT_SUBDOMAIN`, a label under the stored zone, and `BOOTSTRAP_PROJECT_DOMAIN`, a host outside it such as the deployment's own domain, which it writes as verified. Both steps need the migrations pushed first.

**The first administrator.** Create the user in the dashboard with the address confirmed at creation, then give it the project-scope `admin` grant:

```bash
printf 'administrator address: '; read -r ADMIN_EMAIL; export ADMIN_EMAIL
psql -X -f infra/scripts/grant-project-admin.sql; echo "grant_exit=$?"
```

Observed on staging, 2026-11-11: the administrator signed in with a password, and its token's `grants` claim held exactly that one grant ([Step 21](https://github.com/OpenVAA/voting-advice-application/blob/main/infra/envs/staging/supabase/README.md#step-21-the-first-administrator)).

**The first global admin.** A deployment that serves more than one project needs a user with the global `admin` grant, who can create projects, change a project's status and manage its hosts. Create the user in the dashboard with the address confirmed at creation, as above, then give it the grant:

```bash
printf 'administrator address: '; read -r ADMIN_EMAIL; export ADMIN_EMAIL
psql -X -f infra/scripts/grant-global-admin.sql; echo "grant_exit=$?"
```

It prints `global_admin_grants=1` and exits 0, and a second run adds nothing. This script is the only way the first global admin is made, because an invitation cannot promise a global or an account grant. A deployment with one project does not need it.

### The two parameters

Beside the server's secret of [The Supabase project](#the-supabase-project), the task reads two values from the AWS parameter store, both SecureStrings under `/openvaa/<your-environment>/frontend/`: the project's publishable key and the PostHog project key. They are created outside Terraform, each typed at a prompt so that it reaches no command line and no file:

```bash
P=/openvaa/<your-environment>/frontend
put() {
  printf '%s: ' "$1"; read -rs V; echo
  printf '%s' "$V" | aws ssm put-parameter --name "$P/$1" \
    --type SecureString --value file:///dev/stdin \
    --tags Key=Project,Value=openvaa Key=Environment,Value=<your-environment>
  echo "put_exit=$?"; unset V
}
put ANALYTICS_POSTHOG_KEY
put PUBLIC_SUPABASE_PUBLISHABLE_KEY
```

The status is the CLI's own, because the CLI is the last command of the pipe.

Without a PostHog project, type a stand-in such as `stand-in`: the task reads the key only once `ANALYTICS_PROVIDER` is `posthog`, and ECS starts no task whose parameter is missing. Observed on staging, 2026-11-12: both parameters read back as SecureStrings under `alias/aws/ssm` ([Step 2](https://github.com/OpenVAA/voting-advice-application/blob/main/infra/envs/staging/aws/README.md#step-2-the-two-parameters)). The account-level root's execution role reads them. Staging added that role by a later apply of the root, once both parameters existed; observed on staging, 2026-11-12: its plan read `Plan: 5 to add, 0 to change, 0 to destroy.` ([Step 8](https://github.com/OpenVAA/voting-advice-application/blob/main/infra/bootstrap/README.md#step-8-the-frontend-execution-role)).

### The AWS root and its image

`infra/envs/<your-environment>/aws` holds the network, the load balancer, the ECS cluster and service, the CloudFront distribution, the two certificates, the alarms and the alert topic. Fill in `terraform.tfvars` from the account-level root's outputs (`registry_url`, `frontend_execution_role_arn`) and `environment_values` from your project: one line per entry of [`task-environment.json`](https://github.com/OpenVAA/voting-advice-application/blob/main/infra/modules/frontend-service/task-environment.json) whose source is `value`, except the names the module sets itself, which the plan refuses: `PUBLIC_IDENTITY_PROVIDER_TYPE`, from `identity_provider_type`, and `PROJECT_RESOLUTION`, `DEPLOYMENT_HOSTS` and `HOST_HEADER`, from `tenant_zone`. The identity provider's other entries are given only when bank authentication is on.

The image is built from one commit that is on origin. `build-push-image.sh` refuses a dirty tree, a commit origin does not hold and a tree that holds `.planning/`; it builds from a `git archive` of the commit, tags the image with the commit id and prints `image_digest=`. The plan takes that digest, and the task runs the image by digest:

```bash
cd "$(git rev-parse --show-toplevel)"
T=infra/envs/<your-environment>/aws
U=$(terraform -chdir=infra/bootstrap output -raw registry_url)
OPENVAA_ACCOUNT_ID=<account-id> infra/scripts/build-push-image.sh --repository-url "$U"
echo "build_exit=$?"
DIGEST=<the image_digest it printed>
export TF_VAR_alert_email='<your-address>'
terraform -chdir="$T" init -input=false
terraform -chdir="$T" plan -input=false -var "image_digest=$DIGEST" -out=tfplan
terraform -chdir="$T" apply -input=false tfplan; echo "apply_exit=$?"
rm -f "$T/tfplan"
curl -s "https://<your-domain>/api/health"
```

`/api/health` answers 200 with `status` `ok` and the commit id as `build`. Confirm the alert topic's subscription from the mail the apply sends to the alert address ([Step 6](https://github.com/OpenVAA/voting-advice-application/blob/main/infra/envs/staging/aws/README.md#step-6-the-operators-confirmations); observed on staging, 2026-11-13, about ten minutes after the apply). Observed on staging, 2026-11-13: the first plan read `Plan: 40 to add, 0 to change, 0 to destroy.`, the plan after the apply and its follow-up showed no change, and `/api/health` answered 200 through CloudFront with the image's commit as `build` ([Step 4](https://github.com/OpenVAA/voting-advice-application/blob/main/infra/envs/staging/aws/README.md#step-4-the-image), [Step 5](https://github.com/OpenVAA/voting-advice-application/blob/main/infra/envs/staging/aws/README.md#step-5-the-first-plan-and-the-one-apply), [Observations](https://github.com/OpenVAA/voting-advice-application/blob/main/infra/envs/staging/aws/README.md#observations)).

The task receives only variables of `task-environment.json`: the identity-provider entries only when bank authentication is on, `PROJECT_RESOLUTION`, `DEPLOYMENT_HOSTS` and `HOST_HEADER` only with a `tenant_zone`, and `ORIGIN` and `PUBLIC_PROJECT_ID` only without one. `SUPABASE_SECRET_KEY` is never one of them: it bypasses row-level security, and it belongs to the bootstrap run and the Supabase project alone; `taskEnvironment.test.ts` refuses any name that contains `SUPABASE_SECRET_KEY` or `SERVICE_ROLE`.

### Identity provider settings

Bank authentication is off on the AWS path until a deployment turns it on; staging has it on, through Idura's test environment. With it off, the task receives none of the identity-provider entries of `task-environment.json` and the Supabase module sends no identity-provider secret, so `identity-callback` refuses every call. Switching on `identity_provider` among the candidate registration modes in the app settings does not turn it on: the Contestant App then offers the option, and every attempt ends at "Identification did not succeed" while the frontend logs `Identity provider is not configured`. [Bank authentication](/developers-guide/contestant-app/bank-authentication) describes the flow and [Identity provider](/developers-guide/configuration/environmental-variables#identity-provider) the variables.

**Where each value goes.** No secret is written to a tracked file. The values the provider publishes go into the two roots' `terraform.tfvars`; the secrets go into the parameter store for the frontend task and into the shell's environment for the Supabase root, whose state, which then holds them, lives in the encrypted state bucket.

| Value                                                            | Secret | Frontend task (AWS root)                                                | `identity-callback` (Supabase root)                      |
| ---------------------------------------------------------------- | ------ | ----------------------------------------------------------------------- | -------------------------------------------------------- |
| Provider type, client id, `jwks_uri`, issuer                     | no     | `identity_provider_type` and `environment_values` in `terraform.tfvars` | `identity_provider` in `terraform.tfvars`                |
| Idura's domain and signing key id                                | no     | `environment_values` in `terraform.tfvars`                              | not used                                                 |
| `IDENTITY_PROVIDER_DECRYPTION_JWKS`, the private encryption keys | yes    | a parameter under `parameter_path`                                      | `TF_VAR_identity_provider_decryption_jwks`               |
| `IDENTITY_CALLBACK_SERVER_SECRET`                                | yes    | a parameter under `parameter_path`                                      | `TF_VAR_identity_callback_server_secret`, the same value |
| `IDURA_SIGNING_JWKS`                                             | yes    | a parameter under `parameter_path`                                      | not used                                                 |
| The public JWKs                                                  | no     | not used                                                                | not used: they are registered at the provider            |

**The two key sets.** Idura needs two key pairs of your own. The signing pair lets the provider verify that a request came from your client: the frontend server signs with the private half, `IDURA_SIGNING_JWKS`, and the provider verifies with the public half. The encryption pair lets the provider encrypt the ID token so that only you can read it: the provider encrypts with the public half, and the frontend server and `identity-callback` both decrypt with the private half, `IDENTITY_PROVIDER_DECRYPTION_JWKS`. [`docs/key-generation.md`](https://github.com/OpenVAA/voting-advice-application/blob/main/docs/key-generation.md) generates both and gives the details.

Idura is the one provider implemented; Signicat or another provider must be configured separately (see [Bank authentication](/developers-guide/contestant-app/bank-authentication)). To turn it on:

1. Generate the key pairs with `keygen` ([`docs/key-generation.md`](https://github.com/OpenVAA/voting-advice-application/blob/main/docs/key-generation.md), Step 1), and save each output to a file outside the checkout or to your password manager. Each run prints two blocks: the private JWK, already wrapped in `[...]`, which becomes the variable's value, and the public JWK, under `# Public JWK — register in the provider dashboard`.
2. At the provider, register `https://<your-domain>/api/oidc/callback`, the deployment's `ORIGIN` followed by `/api/oidc/callback`, as the client's redirect URI (a deployment with a `tenant_zone` registers the central callback as well, as [Bank authentication in host mode](#bank-authentication-in-host-mode) describes), and register both public JWKs as one `{ "keys": [...] }` document under Application > OpenID Connect > Client JWKS ([`docs/key-generation.md`](https://github.com/OpenVAA/voting-advice-application/blob/main/docs/key-generation.md), Step 3). The public JWKs go nowhere else.
3. Create the two secret parameters under the AWS root's `parameter_path`. The server's secret, `IDENTITY_CALLBACK_SERVER_SECRET`, is already there ([The Supabase project](#the-supabase-project)). A standard parameter holds at most 4 KB; a larger key set needs `--tier Advanced`. With the private JWK arrays in `idura-decryption-jwks.json` and `idura-signing-jwks.json`:

   ```bash
   P=/openvaa/<your-environment>/frontend
   put() {
     aws ssm put-parameter --name "$P/$1" \
       --type SecureString --value "file://$2" \
       --tags Key=Project,Value=openvaa Key=Environment,Value=<your-environment> \
       > /dev/null; echo "$1 put_exit=$?"
   }
   put IDENTITY_PROVIDER_DECRYPTION_JWKS ~/secrets/idura-decryption-jwks.json
   put IDURA_SIGNING_JWKS ~/secrets/idura-signing-jwks.json
   ```

   A parameter that already exists is refused with `ParameterAlreadyExists` and keeps its value.

4. In the AWS root's `terraform.tfvars`, set `identity_provider_type` to `idura-ftn` and add the provider's values to `environment_values`: `PUBLIC_IDENTITY_PROVIDER_CLIENT_ID`, `IDENTITY_PROVIDER_JWKS_URI`, `IDENTITY_PROVIDER_ISSUER`, `IDURA_DOMAIN` and `IDURA_SIGNING_KEY_KID`. These values are public: the client id appears in every authorization URL, and the rest in the provider's `openid-configuration`. The module sets `PUBLIC_IDENTITY_PROVIDER_TYPE` from `identity_provider_type`, and refuses a plan that lacks one of these values or sets one the type does not select. The example root's `terraform.tfvars` carries them as comments.
5. In the Supabase root's `terraform.tfvars`, set `identity_provider` to the same type, client id, `jwks_uri` and issuer. In the shell that plans and applies it, export the two secrets. Both are read back from the task's parameters, so the two roots get the same values:

   ```bash
   P=/openvaa/<your-environment>/frontend
   get() {
     aws ssm get-parameter --name "$P/$1" --with-decryption \
       --query Parameter.Value --output text
   }
   TF_VAR_identity_provider_decryption_jwks=$(get IDENTITY_PROVIDER_DECRYPTION_JWKS)
   TF_VAR_identity_callback_server_secret=$(get IDENTITY_CALLBACK_SERVER_SECRET)
   export TF_VAR_identity_provider_decryption_jwks TF_VAR_identity_callback_server_secret
   test -n "$TF_VAR_identity_provider_decryption_jwks" \
     && test -n "$TF_VAR_identity_callback_server_secret" \
     && echo "identity_secrets_read=yes"
   ```

   It prints `identity_secrets_read=yes` and no secret.

   The module then sends the six secrets `identity-callback` reads, and refuses a plan with `identity_provider` set and the decryption keys missing.

6. Apply the Supabase root, then the AWS root. A candidate can sign in this way only where the project's candidate registration modes include `identity_provider`, which `BOOTSTRAP_CANDIDATE_REGISTRATION_MODES` sets on the bootstrap's first run, or the app settings switch on afterwards.

This path has not been run against a live provider on AWS: after the apply, sign in through it once before relying on it.

### Checking the instance

Two checks, both from a workstation. The conformance probe compares what the Supabase project serves with what the repository declares for it, through the Management API, the public API with the publishable key and the catalog over `psql`; it writes nothing and refuses a key that bypasses row-level security. With `SUPABASE_ACCESS_TOKEN`, `SUPABASE_PUBLISHABLE_KEY` and the connection variables of the Supabase stage set:

```bash
node infra/scripts/probe-hosted.mjs --root infra/envs/<your-environment>/supabase
echo "probe_exit=$?"
```

Each line is `PASS <check>` or `FAIL <check>: <finding>`, and the status is 0 when every check passed. Observed on staging, 2026-11-11: twenty-two `PASS` lines and status 0 on the persistent project ([Step 23](https://github.com/OpenVAA/voting-advice-application/blob/main/infra/envs/staging/supabase/README.md#step-23-the-conformance-probe)).

The deployed smoke run, `yarn test:e2e:deployed`, drives the deployed site with a voter and a contestant. It needs the smoke dataset and the smoke contestant on the project, seeded once ([Step 22](https://github.com/OpenVAA/voting-advice-application/blob/main/infra/envs/staging/supabase/README.md#step-22-the-smoke-dataset)), into the project `public_project_id` names. The dataset is 1001 synthetic candidates that voters of an open project see, so seed it, and seed the smoke contestant, only on a deployment whose entry in the deployment map sets `"smoke": true`, as staging's does: `deploy.yml` runs the smoke run for such an entry alone, and an entry that leaves `smoke` out, as a production deployment does, needs neither. It takes its test ids and messages from the checkout, so run it from a checkout whose `apps/` and `packages/` equal the deployed commit's. It refuses to start while any privileged key or database password is set, and it fails unless `/api/health` serves the commit `SMOKE_EXPECTED_SHA` names:

```bash
unset SUPABASE_SERVICE_ROLE_KEY SUPABASE_SECRET_KEY SUPABASE_ACCESS_TOKEN \
  SUPABASE_DB_PASSWORD TF_VAR_database_password PGPASSWORD
export SMOKE_EXPECTED_SHA=<the full commit id the image was built from>
export SMOKE_BASE_URL="https://<your-domain>"
printf 'smoke contestant address: '; read -r SMOKE_CONTESTANT_EMAIL
printf 'smoke contestant password: '; read -rs SMOKE_CONTESTANT_PASSWORD; echo
export SMOKE_CONTESTANT_EMAIL SMOKE_CONTESTANT_PASSWORD
# Only when the bootstrap set BOOTSTRAP_ACCESS_CALLER_MAX: the same value.
# export SMOKE_ACCESS_CALLER_MAX=<the per-caller limit>
yarn test:e2e:deployed; echo "smoke_exit=$?"
```

The run reads `project_ref`, `public_project_id` and `public_origin` from `infra/envs/<key>/supabase/terraform.tfvars`, where `<key>` is the deployment `SMOKE_DEPLOYMENT` names, `staging` when it is unset, so export `SMOKE_DEPLOYMENT=<your-environment>` beside the variables above; without `SMOKE_BASE_URL` the run targets that file's `public_origin`. [`tests/README.md` § Deployed smoke run](https://github.com/OpenVAA/voting-advice-application/blob/main/tests/README.md#deployed-smoke-run) gives every input and refusal.

**More than one host.** A deployment with a `tenant_zone` serves several hosts, and both checks can look at each. `SMOKE_HOSTS`, a comma list of bare lower-case hosts, makes the smoke run's gate also check each listed host before any spec runs: its build, that it answers `/api/health` and `/` itself, and the project it serves, which must be the one `project_for_host` answers for it (the [central host](/developers-guide/configuration/environmental-variables#project-resolution) instead must answer 404 on `/`). A host is admitted only when it is the host of `public_origin` or one label under the deployment's committed `tenant_zone`; any other is refused by name before any request. The specs themselves still run on the base URL alone. For the probe, `--host <host>`, repeatable, asks which project each host serves and reads that project's nominations as it reads the root project's:

```bash
node infra/scripts/probe-hosted.mjs --root infra/envs/<your-environment>/supabase \
  --host <label>.<tenant_zone> --check hosts.project
echo "probe_exit=$?"
```

`--check hosts.project` alone reads the public API only, so it needs `SUPABASE_PUBLISHABLE_KEY` and no access token or database connection. [Operations § Several hosts](/developers-guide/deployment/operations#several-hosts) gives the lines both print.

Neither check opens a preview link, which works only where the hosted API admits the request header `x-openvaa-preview`. [Admin App § Preview links](/developers-guide/admin-app#preview-links) gives a `curl` check of it.

### The deploy pipeline

Once the stack stands, `deploy.yml` deploys every later commit. A push to `deploy/<your-environment>` starts it, `deploy/staging` for upstream's staging; a push to `main` deploys nothing. A job without credentials first resolves the deployment from the map by the repository's id and the pushed ref, and ends the run when no entry the repository owns deploys from it. A second checks the Terraform and runs the infrastructure unit tests. The plan job then waits for the reviewer of the deployment's GitHub environment; once approved it builds the image by digest, plans the AWS root with it and prints the plan in the run's summary. The deploy job waits for the reviewer again; once approved it plans the AWS root again from the same commit and digest and stops, before the migrations, unless that plan matches the one shown section by section. It then pushes the migrations, checks the deployment settings, deploys the functions, applies its saved plan, which Terraform refuses when the state moved after the plan, waits for the service to be stable, runs the deployed smoke run when the entry sets `smoke`, and reads `/api/health` once more ([§ The gated job and its order](https://github.com/OpenVAA/voting-advice-application/blob/main/infra/README.md#the-gated-job-and-its-order)). On a project whose bootstrap has not run, the run stops at stage `settings`, after its migrations are pushed, because the bootstrap of [The Supabase project](#the-supabase-project) is what writes `behind_cloudflare` ([§ Feedback rate limit and Cloudflare](#feedback-rate-limit-and-cloudflare)).

Before the first push that carries the workflow, create the two environments the deploy role trusts, `<your-environment>` and `<your-environment>-destroy` (for staging, `staging` and `staging-destroy`), each with a required reviewer and a deployment branch policy that admits `deploy/<your-environment>` and `deploy-evidence/*` only, and give the deploy environment its secrets and variables: `SUPABASE_ACCESS_TOKEN`, `SUPABASE_DB_PASSWORD` and `ALERT_EMAIL`, with `SMOKE_CONTESTANT_EMAIL` and `SMOKE_CONTESTANT_PASSWORD` when the entry sets `smoke`, and `AWS_DEPLOY_ROLE_ARN`, `SUPABASE_POOLER_HOST` and `DEPLOY_ENVIRONMENT`, set to `<your-environment>` ([§ The environments and their settings](https://github.com/OpenVAA/voting-advice-application/blob/main/infra/README.md#the-environments-and-their-settings)). GitHub creates an environment a job names that does not exist yet, with no protection at all, and the deploy role trusts every job that names it, so the branch policy is what keeps every other branch out. No workflow names a deployment: `deploy.yml`, `destroy.yml` and the smoke run take the roots `infra/envs/<your-environment>/`, the environments, the roles and the domain from the resolved entry of the map, staging being upstream's entry, so a fork or a downstream repository runs them unedited. The deploy role trusts the subjects derived from the entry's `subject_prefix`: `<subject_prefix>:environment:<name>` for each environment its jobs name, or `<subject_prefix>:ref:refs/heads/<branch>` for each of its branches when they name none, so `subject_prefix` must be the exact part of the token's subject before its first claim.

Before each push to `deploy/<your-environment>`:

- If the commit changes the Supabase root, that is `infra/modules/supabase/hosted-settings.json`, `infra/modules/supabase/function-secrets.tf` or `infra/envs/<your-environment>/supabase/terraform.tfvars`, apply it by hand first from [the runbook's Step 18](https://github.com/OpenVAA/voting-advice-application/blob/main/infra/envs/staging/supabase/README.md#step-18-the-settings-and-the-function-secrets). The pipeline applies the AWS root only, and it deploys the functions without reading the hosted settings or the function secrets, so functions pushed first run against settings or secrets the project does not serve yet. The one exception is a commit that sets `tenant_zone`: its Supabase root is applied after the AWS root, as [Turning host mode on](#turning-host-mode-on) orders.

Then:

```bash
git push origin <commit>:refs/heads/deploy/<your-environment>
```

Approve the run's two reviews in GitHub: the first lets the plan job build and plan, and the second, given with the plan in the run's summary, lets the deploy job migrate, deploy the functions and apply. The deploy job refuses a plan that differs from the one shown, and then stops before it migrates, deploys or applies anything. Observed on staging, 2026-11-18: the first green deploy ran every stage in order in about ten minutes, and the same day a deploy from `deploy/staging` brought the stack up again from nothing after a destroy ([Observations](https://github.com/OpenVAA/voting-advice-application/blob/main/infra/envs/staging/aws/README.md#observations)). Observed on staging, 2026-12-02: with the two reviews, [run 46881146815](https://github.com/OpenVAA/voting-advice-application/actions/runs/46881146815) ran every step green. [§ Reading a red run](https://github.com/OpenVAA/voting-advice-application/blob/main/infra/README.md#reading-a-red-run) says what a failed stage leaves behind.

[Hosted Supabase settings](/developers-guide/deployment/hosted-settings) lists every setting the Supabase root writes, and [Operations](/developers-guide/deployment/operations) covers election-day scaling, rollback, teardown and restore, and the SES production-access request; [Contestant App launch](/developers-guide/deployment/contestant-app-launch) is the procedure for opening, locking, re-opening and closing the Contestant App, its incidents and its pre-launch checks.

### Adding a deployment from a downstream repository

A downstream repository, such as a private mirror for one election, deploys its deployment `<key>` into the same account as upstream's staging without changing an upstream file ([`infra/README.md` § Adding a deployment](https://github.com/OpenVAA/voting-advice-application/blob/main/infra/README.md#adding-a-deployment)):

1. A pull request to the upstream repository adds the deployment's entry to `infra/bootstrap/deployments.auto.tfvars.json`: the downstream repository's ids, the prefix of its OIDC subjects copied from a token probe, its deploy branches, its zone and domain, and its GitHub Environments when it has them. The key is at most 15 characters. The roles' subjects derive from the prefix: the plan role trusts the repository's pull requests, and the deploy role its GitHub Environments or, without environments, as in a private repository on GitHub Free, each deploy branch by ref, so such an entry lists `deploy-evidence/destroy-<key>` among its deploy branches when a push is to start its destroy.
2. The operator applies `infra/bootstrap`, which creates the new entry's resources only ([Step 13](https://github.com/OpenVAA/voting-advice-application/blob/main/infra/bootstrap/README.md#step-13-adding-a-deployment)).
3. The downstream copies `infra/envs/example/dns-mail`, `supabase` and `aws` to `infra/envs/<key>/`, sets their backend keys to `hand/<key>/dns-mail`, `hand/<key>/supabase` and `pipeline/<key>/aws`, keeps each `.terraform.lock.hcl` with its four platforms, and applies the roots in the order of this guide.
4. The downstream creates the branches `deploy/<key>` and `deploy-evidence/destroy-<key>`, the repository variable `DEPLOY_ENVIRONMENT=<key>`, and its secrets as environment secrets or, without environments, repository secrets. Its workflows, and the local action `.github/actions/yarn-install/` that `deploy.yml` runs, are upstream's, unedited: GitHub reads that action from the downstream repository's own checkout.

A deployment without environments has no reviewer gate: any writer of its repository can push its deploy branch, and its secrets reach every workflow there. [`infra/README.md` § Accepted risks](https://github.com/OpenVAA/voting-advice-application/blob/main/infra/README.md#accepted-risks) lists that and what IAM cannot scope between two deployments in one account.

The application code of such a repository follows the same rule. It adds Admin App pages, navigation entries, message namespaces, the `ext` member of the stored settings, static assets, the Admin App's project selection and its `instance/staticSettings.json` as files under `instance/` only, never by editing an upstream file, so a merge of upstream never conflicts with them. [Downstream contract](/developers-guide/configuration/downstream-contract) lists each place a downstream adds to, the upstream modules it may import and the rules each place is held to.

## Upgrading a single-project deployment

A deployment that serves one project, whose database ends at migration `00037`, upgrades in the three steps every deploy takes, in this order:

1. **Push the migrations** `00038` to `00068`, with `infra/scripts/push-migrations.sh` as in [The Supabase project](#the-supabase-project), or through the pipeline's confirmed push. The earlier migrations are not changed, so the database takes only these thirty-one.
2. **Deploy the functions**, all five with one `supabase functions deploy`. `support-notify` and `mass-mail` are new, and are deployed without JWT verification, as their blocks of `config.toml` set. The deploy deletes no function, so delete the one the repository no longer has, `supabase functions delete send-email --project-ref <ref>`: while it is served, the probe's `functions.deployed` fails.
3. **Deploy the image** of the new commit.

A run of [the deploy pipeline](#the-deploy-pipeline) takes the three steps in that order. Nothing is set: no Terraform input, function secret, task variable, `.env` key, deployment setting or `project_domains` row, and the bootstrap is not run again. The new inputs `tenant_zone`, `mail_reply_to` and `assets_url` are optional. While `tenant_zone` is unset, the function secrets gain one entry at the next apply of the Supabase root, `ASSETS_URL`, which the module always sends; until then the sign-in and recovery mails carry the app's name in place of a project's logo ([Branding uploads and the mailed logo](#branding-uploads-and-the-mailed-logo)). The image sets `BODY_SIZE_LIMIT` to `16M`, which the branding uploads need; an AWS root that sets a lower value has to raise it. The deployment stays in `single` mode on its `PUBLIC_PROJECT_ID`; do not add a host to the project as part of the upgrade.

**The one file a deployment may have to edit.** An `instance/staticSettings.json` that sets `dataAdapter` or `publisherLogo` fails the build with an error naming the key, because neither is a static setting: the page size is the frontend's `SUPABASE_PAGE_SIZE`, and the logo is the project's `publisherLogo`, stored per project ([App customization](/developers-guide/configuration/app-customization)). Remove the key, and set the project's logo on the Admin App's Branding page. An overlay's `colors` give each scheme's brand colours only: move any other colour, such as `base-300`, `line-color` or a `*-content` key, under the scheme's `overrides`. The palette is checked against the WCAG AA contrast pairs, and one that fails a pair fails the build with the pair and the ratio ([Static settings](/developers-guide/configuration/static-settings)).

**What the project's users see change:**

- **Contact support** opens the in-app support form, which files a ticket, in place of a `mailto:` link, and the Admin App has a Support page listing the tickets ([Admin app § Support](/developers-guide/admin-app#support)). A ticket is mailed to the administrators who opt in and to the project's explicit contact; with neither, it waits on the Support page with no notice sent.
- **Locale prefixes.** A URL prefixed with the project's default locale, or with a locale the project does not offer, is redirected (307) to the unprefixed URL, and `<html>` carries `data-default-locale` and `data-locales` ([Supported locales](/developers-guide/localization/supported-locales#a-projects-default-and-offered-locales)). A project with no stored locale list offers every locale of `supportedLocales`, so its default's prefix redirects, and so does the prefix of a locale the frontend is compiled with but `supportedLocales` leaves out (upstream's `da`, `et`, `fr` and `lb`), which was served in that language before.
- **Redirects.** The `Location` of a redirect within the app, such as `/elections` to `/constituencies`, is a path from the root rather than an absolute URL. It leads to the same page; a monitor that compares the header's text needs changing.
- **The logo.** The header shows the project's stored `publisherLogo`, or the OpenVAA logo when it has none.
- **Branding.** The Admin App has a Branding page, on which project administrators and editors set the project's colours, font and images. A project that stores none shows the deployment's static colours and font, and its mails look as before ([Admin app § Branding](/developers-guide/admin-app#branding)).
- **Analytics.** Every event carries the project the server serves and the request's host ([Analytics](/developers-guide/configuration/analytics#event-catalogue)).
- **Edge Function logs.** The mailing functions write each line as one JSON object, except the `[api-keys]` line that names the key in use, so a log query written for the earlier lines needs changing ([Edge Functions § Logs](/developers-guide/backend/edge-functions#logs)).
- **Mail.** The sender and the Reply-To stay as they were until the project sets a display name (`mail.senderName`) or an explicit contact, or the deployment sets `MAIL_REPLY_TO` ([Email § Sender and reply-to](/developers-guide/backend/email#sender-and-reply-to)).
- **Unconfirmed parties.** Voters see a nomination only when everything above it is confirmed, so a candidate whose party, or the party's own nomination, is unconfirmed is no longer shown. Confirm those parties on the Admin App's Pending tasks page before the upgrade ([Nominations](/developers-guide/backend/nominations)).
- **Reworded texts.** A `dynamic.` text the project has reworded in only some of its languages is shown in one of those in the others too, in place of the built-in text ([Translations and overrides](/developers-guide/localization/translations-and-overrides#runtime-overrides)).
- **An archived project** refuses feedback. An active or suspended project takes it as before.

## Upgrading to the security release

A deployment whose database ends at migration `00093` takes the migrations from `00094` on. The steps are those of every deploy, with one before them, in this order:

1. **Apply the Supabase root.** It writes the [hosted settings](/developers-guide/deployment/hosted-settings) the release needs: TOTP as a second factor, the session limits, the current password at a password change, and an API that serves the `public` schema alone. Apply it first: an image that asks administrators for a second factor on a project without TOTP lets no administrator set one up.
2. **Push the migrations**, with `infra/scripts/push-migrations.sh` as in [The Supabase project](#the-supabase-project), or through the pipeline's confirmed push. Migration `00096` deletes the personal identity codes stored at earlier bank sign-ins; they cannot be restored, and the birth dates stay.
3. **Deploy the functions**, all of them with one `supabase functions deploy`.
4. **Deploy the image** of the new commit. Deploy it together with the functions: the frontend server and `voter-session` change their shared credential in the same release, and the server signs in through `password-sign-in`. Until that function is deployed the server signs in at the auth service directly.

**What to set.** Each of these has a default that changes what the deployment did before:

- **The server's secret.** Every deployment now holds `IDENTITY_CALLBACK_SERVER_SECRET`, as a parameter of the task and as `TF_VAR_identity_callback_server_secret` of the Supabase root, which refuses a plan without it. A deployment with bank authentication already has it; any other creates the parameter as in [The Supabase project](#the-supabase-project) before step 1. A root that lists it in `omit_environment` gives the task none, and that server signs visitors in at the auth service directly and counts no visit.
- **The second factor.** Every user of the Admin App is asked for one. To ask only the holders of a global grant, run the bootstrap with [`BOOTSTRAP_ADMIN_SECOND_FACTOR=global`](/developers-guide/configuration/environmental-variables).
- **The AI provider.** `LLM_PROVIDER` now defaults to `bedrock`. A deployment that only sets `LLM_OPENAI_API_KEY` loses its AI tools until it sets `LLM_PROVIDER=openai`, or gives the task a Bedrock role with the `llm` input ([Admin app § The AI provider](/developers-guide/admin-app#the-ai-provider)).
- **The retention periods.** They ship unset, which keeps everything. Set them with `infra/scripts/retention.sql` ([Operations § Retention periods](/developers-guide/deployment/operations#retention-periods)).
- **`hsts_include_subdomains`.** Off by default. Turn it on in the AWS root only when every subdomain of the site's name is served over HTTPS ([Security headers](#security-headers)).

A downstream's Admin pages now run under a Content-Security-Policy: see [the downstream contract](/developers-guide/configuration/downstream-contract#admin-app-pages) before upgrading a deployment that has any.

**What the project's users see change:**

- **A second factor.** An administrator is asked for a six-digit code from an authenticator app after the password or the mailed link, and sets it up at the first sign-in ([Admin app § Second factor](/developers-guide/admin-app#second-factor)). Tell the administrators before the upgrade, and see [A lost second factor](/developers-guide/deployment/operations#a-lost-second-factor) for a lost device.
- **Session limits.** A session ends 7 days after the sign-in and after 8 hours without use, where the hosted project's plan offers the two settings ([Authentication § Known residuals](/developers-guide/backend/authentication#known-residuals)).
- **The current password.** A signed-in candidate who changes their password is asked for the current one, and the change ends their other sessions ([Login and password reset](/developers-guide/contestant-app/login-and-password-reset)).
- **Review of generated texts.** A text the AI tools generate from now on is a draft that voters do not see until an administrator approves it, and an approved text is shown with a note that it was written with AI ([Admin app § Review of generated text](/developers-guide/admin-app#review-of-generated-text)).
- **Upload limits.** A candidate's or party's upload is an image of at most 20 MiB, and an administrator's upload is held to a list of types and sizes ([Authentication § Storage](/developers-guide/backend/authentication#storage)).
- **The privacy pages.** They show who is responsible for the data once the project's **Privacy** settings name the controller, and tell candidates of the AI processing when the publisher turns that setting on. Set the controller's name before the project opens ([App settings § Privacy](/publishers-guide/app-settings#privacy)).
- **Deleting an account.** A candidate can delete their own account on the Contestant App's settings page.

## Resolution modes

The frontend server and the mailing Edge Functions choose the project they serve in one of two modes ([Environment variables § Project resolution](/developers-guide/configuration/environmental-variables#project-resolution)):

- **`single`**, the default: every request is served for the one project `PUBLIC_PROJECT_ID` names, on the deployment's `ORIGIN`. Nothing is set for it, the server looks up no host, and the project needs no `project_domains` row. A deployment that leaves `tenant_zone` unset runs in this mode.
- **`host`**: each request's project is looked up from its host, and any verified host of a project that is not archived serves that project. The mailing functions serve only a project whose primary host is verified, with one exception: `contestant-admin` still answers the operations that build no link for a project that is not archived and has no such host. Setting `tenant_zone` turns the mode on, as the next two sections describe.

## Serving a tenant zone

A deployment serves one domain. With the optional input `tenant_zone`, that domain itself or a name under it such as `vaa.<domain>`, the same service also answers for every subdomain of the zone: the viewer certificate, the distribution and the hosted zone gain one wildcard name, and a CloudFront Function writes the host the viewer asked for into `x-forwarded-host`, replacing whatever the viewer sent under that name. The hosted project's redirect list gains the confirm page on one wildcard host, `https://*.<tenant_zone>/auth/confirm` with or without one locale prefix, so a new subdomain needs no settings change. The input is unset by default, and a deployment that leaves it unset is unchanged.

With a tenant zone the application resolves each request's project from its host, as [Serving several projects (host mode)](#serving-several-projects-host-mode) describes.

The value goes in four places: the database, where the bootstrap's deployment step stores it; the deployment's entry in `infra/bootstrap/deployments.auto.tfvars.json`, which gives the deploy role the grants the zone needs; the AWS root's `terraform.tfvars`; and the Supabase root's. A unit test holds the three files equal, and the conformance probe's `db.tenant-zone` check compares the database with the Supabase root. The applies have a fixed order, and a running deployment that skips a step of it loses its site: follow [Turning host mode on](#turning-host-mode-on). [`infra/README.md` § Tenant zone](https://github.com/OpenVAA/voting-advice-application/blob/main/infra/README.md#tenant-zone) has the steps, what each plan shows, and what the first apply observes for the first time. Locally, `config.toml` admits the confirm page of any one-label subdomain of `localhost` in the same way.

## Serving several projects (host mode)

In `host` mode the server chooses each request's project from the host the viewer asked for. A host is looked up in the project domains the database holds: a verified domain of a project that is not archived serves that project, and an unknown, unverified or archived host is answered 404. The deployment's central host, `admin.<tenant_zone>` by default, serves the Admin App and no voter or Contestant App route; a project's own host, a [tenant host](/developers-guide/configuration/environmental-variables#project-resolution), serves the Voter App and the Contestant App of that project and no Admin App. `/api/health` is served on every host, with no lookup, because the load balancer's health check reaches a task by its own address.

**What the module sets.** The AWS root's `frontend-service` module turns a set `tenant_zone` into a host-mode task, and a root sets none of these names itself (the plan fails if it does):

| Variable             | Value in the task     |
| -------------------- | --------------------- |
| `PROJECT_RESOLUTION` | `host`                |
| `DEPLOYMENT_HOSTS`   | `admin.<tenant_zone>` |
| `HOST_HEADER`        | `x-forwarded-host`    |

The central host is `admin.<tenant_zone>`. The label is an input of the two modules, `central_host_label`, which no root sets. The deployment's own `domain` is not a deployment host: in `host` mode it resolves through the project domains like any other host. A host-mode task receives neither `ORIGIN` nor `PUBLIC_PROJECT_ID`, and the module asks no value for them: a fixed `ORIGIN` would give every host one origin, and the server refuses to start with it set in `host` mode. The project id is unread there. [Environment variables](/developers-guide/configuration/environmental-variables) describes each variable.

**The Edge Functions follow the same zone.** The Supabase module sends the functions `PROJECT_RESOLUTION=host` and `ADMIN_ORIGIN=https://admin.<tenant_zone>` exactly when the Supabase root sets `tenant_zone`, the rule the AWS root's module applies to the task, so the functions and the server cannot disagree on the mode. In host mode the functions serve every project with a verified primary host, mail its Contestant App links on that host and its Admin App links on the central host, and refuse every other project, except for the `contestant-admin` operations that build no link; see [Edge Functions § The served project](/developers-guide/backend/edge-functions#the-served-project).

**The order.** Every host needs its verified row before the apply that starts to ask for it: the deployment's own domain before the AWS root's, each project's primary host before the Supabase root's. [Turning host mode on](#turning-host-mode-on) lists the steps. A subdomain host under the zone is verified when it is written.

**The default contact.** `mail_reply_to` is an optional input of the Supabase root, which passes it to the module. The module sends it to the functions as `MAIL_REPLY_TO`, the Reply-To of a project with no explicit contact, in either mode. Set it to the deployment's static `admin.email`, one bare address; unset, as in every tracked root, such a project's mail has no Reply-To; see [Email § Sender and reply-to](/developers-guide/backend/email#sender-and-reply-to).

**Why the host header is trusted.** The server takes the request's origin from `x-forwarded-host`. The distribution's viewer-request function writes that header from the viewer's host on every request, replacing whatever the viewer sent under that name, and the load balancer refuses every request that lacks the origin secret, which only the distribution adds. So only the distribution sets the header the server reads. That function exists only when `tenant_zone` is set, and without a tenant zone the task receives no `HOST_HEADER` and reads no forwarded host. `PROTOCOL_HEADER` is left unset: CloudFront redirects every viewer to HTTPS and talks HTTPS to the origin, so the server's default protocol, `https`, is always right. Set it only on a deployment that terminates plain HTTP in front of the server.

**How soon a change in the domains is served.** The server keeps each host's answer in memory. A host that serves no project is read again after 10 s, so a newly verified domain is served within 10 s. A host that serves a project is refreshed in the background by the first request after 60 s, and that request still gets the old answer; an answer two minutes old is read again before it is used. So a domain made unverified, or whose project is archived, stops being served within two minutes while the database can be read; while the read fails, the last answer is kept.

**Admins sign in on the central host, invited ones included.** The request names no project yet, so a sign-in there claims the caller's open invitations to administer a project, in every project that is not archived, and then admits a caller who holds an Admin App grant anywhere. An invitation to edit a candidate or an organization is left open: it is claimed in that project's Contestant App.

**The Admin App's "Forgot password" page works there too.** Its request is served as the deployment. `account-access` mails a recovery link to a confirmed address that holds an Admin App grant anywhere the deployment serves (a global or account admin grant, or a project admin or editor grant on a project that is not archived), and a sign-in link to an address that holds none but is invited to administer such a project, which is how an invited administrator with no password gets in. Both links start with `ADMIN_ORIGIN`, and both mails use the shipped texts of the request's locale, are sent from `SMTP_FROM` with `MAIL_REPLY_TO` as the Reply-To when it is set, and name no project. Any other address is mailed nothing, and the page answers the same. Such a request is limited per caller on its own bucket, apart from every project's. In `single` mode a request that names no project is refused.

**An administrator signs in once per host.** A session belongs to the host it was made on. An administrator who opens a contestant in the Contestant App leaves the central host for the project's own, and signs in there the first time, with the same address and password. **Exit to Admin App** leads back to the central host and leaves that session in place, which the banner says: signing out of the Admin App does not end it, and signing out in the project's Contestant App does. Until a project has a verified primary host, its contestant pages show these links, and the buttons that send or copy a sign-in link, disabled, with the reason.

**Shared between projects.** The rate limit of client error reports and the analytics queue are one per task, shared by every project the task serves. The limit holds a count only. The queue holds the usage events, each stamped with its own project and host, so no event is attributed to another project. Both ceilings are common: a flood from one project can cause another's reports to be refused or its events to be dropped.

Without `tenant_zone` the deployment runs in `single` mode ([Resolution modes](#resolution-modes)).

### Turning host mode on

For a deployment that already serves one project, take these steps in this order; [`infra/README.md` § Applying a tenant zone](https://github.com/OpenVAA/voting-advice-application/blob/main/infra/README.md#applying-a-tenant-zone) gives each in full, with what every plan shows. Two applies decide the order. From the AWS root's apply on, a host with no verified row in the project domains answers 404, the deployment's own `domain` included. From the Supabase root's apply on, the mailing functions refuse a project with no verified primary host, except for the `contestant-admin` operations that build no link.

1. **Push the migrations** and deploy the release that holds them, still without a zone.
2. **Store the zone** with the deployment step, `infra/scripts/bootstrap-deployment.sql`: its required variables, `BOOTSTRAP_TENANT_ZONE` and, for any reserved label besides the built-in ones, `BOOTSTRAP_RESERVED_SUBDOMAINS`.
3. **Register the deployment's own domain** for the project it serves today, with the project step. In the shell of [The Supabase project](#the-supabase-project):

   ```bash
   export PUBLIC_PROJECT_ID=<public_project_id of the root's terraform.tfvars>
   export BOOTSTRAP_PROJECT_DOMAIN=<your-domain>
   psql -X -f infra/scripts/bootstrap-project.sql; echo "project_exit=$?"
   unset BOOTSTRAP_PROJECT_DOMAIN
   ```

   The host is written as verified, and is the project's primary one when the project has no other. Skipping this step takes the live site down at step 6: every page of the domain then answers 404.

4. **Give every other project a subdomain**, as in [Adding a project on a subdomain](#adding-a-project-on-a-subdomain). With bank authentication on, also register the central callback at the provider now, beside the present one ([Bank authentication in host mode](#bank-authentication-in-host-mode)): the server names it from step 6 on.
5. **Bootstrap map.** Set `tenant_zone` in the deployment's entry and apply `infra/bootstrap` by hand. Then commit the entry together with the same value in the AWS root's and the Supabase root's `terraform.tfvars`.
6. **AWS root.** Apply it through the pipeline, which first checks that step 3 has registered the domain and stops before the apply when it has not. Before an apply by hand, run that check yourself: `EXPECTED_HOST=<your-domain> psql -X -f infra/scripts/check-deployment-settings.sql` must exit 0. Then observe the hosts as step 6 of the README's section describes.
7. **Supabase root**, by hand, in the same sitting as step 6.

Until step 6 nothing a visitor sees changes: the server runs in `single` mode on the domain. During step 6 the running tasks serve the domain until the distribution has its new certificate and function, and only then does the service roll over to host-mode tasks, so no outage of the domain is expected; no tenant zone has been applied on AWS yet, so this has not been observed.

What does change at step 6 is the Admin App: it is served on `admin.<tenant_zone>` alone, the domain answers 404 on its pages, and every administrator signs in again on the central host. Between steps 6 and 7 the functions are still in `single` mode. They refuse a password recovery asked on the central host, put the domain into the links of support notices, where the Admin App is no longer served, and serve no project but the one `PUBLIC_PROJECT_ID` names, so another project's sign-in, recovery and bulk mails are not sent until step 7.

**A new deployment** can have the zone from the start. Set `tenant_zone` in the map entry and in both roots before their first apply, and export `BOOTSTRAP_TENANT_ZONE` and `BOOTSTRAP_PROJECT_DOMAIN=<your-domain>` for the run of `bootstrap.sql`, which stores the zone and then creates the project with its host. The stages of [From an empty account to a tested instance](#from-an-empty-account-to-a-tested-instance) keep their order: no site is served before the AWS root's apply, and from that apply on the domain serves the project and `admin.<tenant_zone>` the Admin App.

### Turning host mode off

**This takes the whole site down for a time.** Unset `tenant_zone` in the Supabase root and apply it by hand, then in the AWS root, then in the map entry; the stored zone is cleared last. A push through the pipeline must unset it in both roots' files in one commit. [`infra/README.md` § Applying a tenant zone](https://github.com/OpenVAA/voting-advice-application/blob/main/infra/README.md#applying-a-tenant-zone) gives the steps at its end.

- **After the Supabase apply** every host is still served, but the functions serve only the project `PUBLIC_PROJECT_ID` names. The other projects' mails stop, and Admin App links lead to the domain, where the Admin App is not served yet.
- **During the AWS apply** every page of every host answers 404, the domain included, from the moment the distribution loses the function that names each request's host until the rollout of the `single`-mode tasks ends. The tasks still in host mode then see only the origin's own name, which no project holds. The length is that of a CloudFront update and a service rollout together, minutes rather than seconds, and has not been measured. `/api/health` answers 200 throughout, so it does not show the outage. Choose a quiet hour.
- **After the AWS apply** the domain serves the one project and the Admin App again, and every host under the zone is gone. The AWS root's `environment_values` must hold `ORIGIN` and `PUBLIC_PROJECT_ID` again, or its plan fails.

### Adding a project on a subdomain

In host mode a new project is served on its own subdomain of the tenant zone without a Terraform apply, a function secret or a change to the redirect list. In the shell of [The Supabase project](#the-supabase-project), with the migrations pushed and the zone stored by the deployment step:

1. **Create the project** with the project step, `infra/scripts/bootstrap-project.sql`, and the new project's variables. `BOOTSTRAP_PROJECT_SUBDOMAIN` is one DNS label, not reserved and not taken; `BOOTSTRAP_PROJECT_LOCALES` is optional and, when set, must hold the default locale. The script refuses a label without a stored tenant zone. An existing project's own row and settings are left as they are. With `BOOTSTRAP_PROJECT_SUBDOMAIN` set, a project that has no subdomain yet is given that host as its primary one, in place of an earlier primary; a project that has one keeps its hosts.

   ```bash
   export PUBLIC_PROJECT_ID=<a new uuid>
   export BOOTSTRAP_PROJECT_NAME=<the project's name>
   export BOOTSTRAP_PROJECT_SUBDOMAIN=<the label>
   export BOOTSTRAP_DEFAULT_LOCALE=<the project's default locale>
   export BOOTSTRAP_PROJECT_LOCALES=<the locales it offers, comma-separated>
   psql -X -f infra/scripts/bootstrap-project.sql; echo "project_exit=$?"
   ```

2. **Give it its first administrator**: create the user in the dashboard with the address confirmed at creation, then run `infra/scripts/grant-project-admin.sql` with `ADMIN_EMAIL` and the same `PUBLIC_PROJECT_ID`, as in [The first administrator](#the-supabase-project).

The label under the zone is written as the project's primary host, and verified when it is written. The server serves it within 10 s ([How soon a change in the domains is served](#serving-several-projects-host-mode)), and the Edge Functions serve the project from then on, mailing its Contestant App links on that host. The project is created closed to voters unless `BOOTSTRAP_OPEN_FOR_VOTERS` is `true`.

A global or account admin can create the project from an admin UI instead, with the admin writer's `createProject` and a subdomain ([Admin app § Project administration](/developers-guide/admin-app#project-administration)). The Admin App ships no screen for it; a deployment builds one as a [downstream page](/developers-guide/admin-app#downstream-pages).

### Bank authentication in host mode

In host mode every tenant host sends the identity provider one and the same `redirect_uri`, the central callback on the central host:

```
https://admin.<tenant_zone>/api/oidc/central-callback
```

So the provider holds one registration for every project of the deployment, and a new tenant needs no change at the provider and no change in Supabase. The central host checks the signed `state` and sends the browser on to the tenant host the state names, where the code is exchanged and the session is set on the tenant's own origin. [Bank authentication § Host mode](/developers-guide/contestant-app/bank-authentication#host-mode) describes the flow and its refusals.

**The one-time registration.** At the provider, add that URI, exactly as written and with your zone put in, as a redirect URI of the client, beside the single-domain URI of [Identity provider settings](#identity-provider-settings), step 2. The provider compares redirect URIs by exact match, so a trailing slash, another scheme or a port makes a different URI. Keep both registered for as long as both are used: the single-domain URI serves the deployment until its `tenant_zone` is applied, and the central URI from then on.

**The central host.** The central host is the first entry of `DEPLOYMENT_HOSTS`, which the module sets to `admin.<tenant_zone>`. No other variable names it, and the scheme and port of the request are kept. Its label must be reserved, so that no project can take it as its subdomain: `admin` is one of the built-in reserved labels. The central host completes no bank authentication itself: it relays the return to the project's own host, and its Contestant App routes answer 404. Administrators sign in there with their address and password. In `single` mode the central callback answers 404 on every host.

**No new resource.** The wildcard certificate, the distribution alias and the DNS record of [Serving a tenant zone](#serving-a-tenant-zone) already cover the central host, and the state's key is derived from `IDENTITY_CALLBACK_SERVER_SECRET`, which every deployment holds. No Terraform input, secret or variable is added.

**The hosted proof.** After the tenant zone's applies and the registration, give a third project a subdomain under the zone and register a test identity on that subdomain's Contestant App, changing nothing at the provider: the sign-in should land on the new subdomain, signed in there. Until it has, the central callback has been run only against the local mock issuer.

A deployment in `single` mode is unchanged: the redirect URI stays the request's own origin followed by `/api/oidc/callback`, so its registration needs nothing new.

## Auth settings of a hosted project

The Supabase root's settings resource, `supabase_settings.this` of `infra/modules/supabase/`, writes each auth setting to the hosted project, and it is their only writer: no workflow or script pushes the local configuration to a hosted project. The values the hosted project shares with the local stack are in `infra/modules/supabase/hosted-settings.json`, and `yarn assert:hosted-settings-parity`, part of `yarn lint:check`, holds them equal to the local `apps/supabase/supabase/config.toml`. A value is changed in `hosted-settings.json` and applied, not in the dashboard. Seven of the settings carry the invitation model:

- `disable_signup`: `true`, public sign-up off;
- `mailer_autoconfirm`: `false`, email confirmation on;
- `password_min_length`: `8`;
- `mailer_otp_length`: `10` digits, the auth service's maximum;
- `mailer_otp_exp`: `3600` seconds, the lifetime of a mailed sign-in or recovery link;
- `hook_send_email_enabled` and `hook_send_email_uri`: the Send Email hook on, pointed at the function `public.send_email_hook`;
- `mailer_secure_email_change_enabled`: `true`.

[Hosted Supabase settings](/developers-guide/deployment/hosted-settings) gives every row the module sends, with where the repository sets it, its parity class and how to verify it.

- **The password length** is the length the Contestant App's password rule asks for. On the local stack it binds the setting of a password: a user's own `updateUser` and an administrator's `createUser` with fewer than eight characters are refused `422 weak_password`, and an account whose shorter password was set before the setting still signs in with it. A smaller value on a hosted project would let a direct call to the auth service set a password the screens refuse, so the parity guard lets the hosted `password_min_length` be stricter than the local one, never weaker.
- **The lifetime of a mailed link** is the second bound on a link, beside its single use: whoever holds a link is signed in by it, so how long it can be used is bounded. The repository's gate pins 3600 seconds for the local file, and the parity guard lets the hosted `mailer_otp_exp` be shorter, never longer.
- **The one-time code's length.** Every link the `account-access` function has the auth service mint also stores a one-time code for the address, and the auth service accepts that code in the link's place for as long as the link lives. The application never uses it, but anyone can have a link sent to an invited address, so with six digits the code could be guessed within the link's hour. Ten digits, the auth service's maximum, put it out of reach. `yarn assert:auth-signup-closed` pins the local file and `yarn assert:hosted-settings-parity` holds the Terraform module's `mailer_otp_length` equal to it.
- **Secure email change** is required by the address confirmation of an identity-provider account. The `confirm-address` operation confirms the placeholder's side of the change itself and mails only the typed address's link, which relies on the auth service asking for both confirmations. With the setting off, confirming the placeholder's side completes the change at once, without the typed address being proved; the operation then puts the placeholder back, mails nothing and answers `refused`, so no identity-provider account can prove an address on that project. `yarn assert:hosted-settings-parity` holds the Terraform module's `mailer_secure_email_change_enabled` equal to the local value.
- **The Send Email hook** is where it is adopted: with it the auth service sends no mail of its own, and the application's mails go out through the `account-access` function alone. Without it the auth service's own one-time-code and recovery endpoints mail its default English text to any address a caller names. The function is created by the schema, executable by `supabase_auth_admin` alone; the module's `hook_send_email_uri` points the hook at it while the root's `enable_send_email_hook` is `true`, as it is in each root. See [Email](/developers-guide/backend/email#supabase-auth-sends-no-mail).

To read what a project serves, request its auth settings with the project's publishable key:

```bash
curl -s -H "apikey: <publishable key>" "<project url>/auth/v1/settings"
```

The answer must hold `"disable_signup": true` and `"mailer_autoconfirm": false`. It holds neither the other settings nor the hook. The full check is the conformance probe of [Checking the instance](#checking-the-instance), which reads every setting the module sends through the Management API: its `auth.signup-closed`, `auth.email-confirm`, `auth.other-settings` and `auth.send-email-hook` lines cover the seven above. Observed on staging, 2026-11-20: the probe passed all twenty-two checks on the persistent project ([Step 23](https://github.com/OpenVAA/voting-advice-application/blob/main/infra/envs/staging/supabase/README.md#step-23-the-conformance-probe), [Observations](https://github.com/OpenVAA/voting-advice-application/blob/main/infra/envs/staging/supabase/README.md#observations)).

In the dashboard the two sign-up switches are "Allow new users to sign up" and "Confirm email", in the User Signups panel of Authentication, Sign In / Providers. Observed on staging, 2026-11-08/09: on a new project both are on, and Authentication, Hooks lists no hook ([Observations](https://github.com/OpenVAA/voting-advice-application/blob/main/infra/envs/staging/supabase/README.md#observations)). The module's apply is what turns sign-up off and adopts the hook.

**The database has no guard of its own.** A function that grants authority to a confirmed address reads `auth.users.email_confirmed_at`, and cannot tell how the address came to be confirmed. On a project that allows public sign-up, anyone can obtain a confirmed address they do not control:

- with email confirmation off, by signing up with the address: it is confirmed at once, and no mail is sent;
- with email confirmation on, by signing up with the address and a password of their own first. When the owner of the address later opens any link mailed to it, the address is confirmed and the password still signs in.

Turning sign-up off closes both. Confirmation stays on as well, so that a sign-up switched back on by mistake does not confirm addresses without a mail.

### The sign-in link of an invitation

The `account-access` Edge Function mails the sign-in link of an invitation. Four settings decide whether it does, and where the link leads, and the Supabase root writes each of them:

| What decides it                                                    | Where the repository sets it                                                                                                                                                            | Required value                                                                                                                                                                                                                                                                          |
| ------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| the two switches above                                             | `disable_signup` and `mailer_autoconfirm`, written by the settings resource                                                                                                             | public sign-up off, email confirmation on                                                                                                                                                                                                                                               |
| the redirect allowlist of the auth service                         | `uri_allow_list`, written by the settings resource from `redirect_callback_paths` of `hosted-settings.json`                                                                             | the root's `public_origin` followed by `/auth/confirm`, and by `/*/auth/confirm`, which admits the confirm page behind one locale segment and, with a `tenant_zone`, the same two paths under `https://*.<tenant_zone>`                                                                 |
| `SITE_URL`                                                         | a function secret, written by `infra/modules/supabase/function-secrets.tf` from the root's `public_origin`                                                                              | the frontend's public origin, with no path. In single mode it is the origin of every mailed link. In host mode it gives only the scheme and port: a Contestant App link starts at the project's primary host and an Admin App link at `ADMIN_ORIGIN`. No request can change any of them |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_FROM`, `SMTP_USER` and `SMTP_PASS` | function secrets, written by `function-secrets.tf` while the root sets `smtp`: the first three from `smtp`, the last two from the shell's `TF_VAR_smtp_user` and `TF_VAR_smtp_password` | the mail server the link is sent through                                                                                                                                                                                                                                                |

Before it issues a link the function checks the first two rows with the auth service, and on a misconfigured deployment it mails nothing and logs why; read the function's log after the first link request of a new deployment, as [The two deployment checks](/developers-guide/backend/edge-functions#the-two-deployment-checks) describes.

**The function's refusal does not protect the claim:** only `disable_signup` does, as [The database has no guard of its own](#auth-settings-of-a-hosted-project) above explains.

Both refusals are held by unit tests of the function's modules, with injected answers. [What this does not protect against](/developers-guide/backend/authentication#what-this-does-not-protect-against) lists what else an operator accepts with the invitation model: one sign-in mail per minute to any eligible address, and a per-caller limit that holds only behind Cloudflare and lets callers who share an address share one bucket. The per-caller limit is described in [The per-caller limit of account-access](#the-per-caller-limit-of-account-access).

### Branding uploads and the mailed logo

- **`BODY_SIZE_LIMIT`.** The Admin App's branding editor posts up to four font files or a light and a dark poster in one request, up to about 10.25 MiB without language images. SvelteKit's Node server refuses a body over its limit, which is 512 KiB by default, so the frontend image sets `ENV BODY_SIZE_LIMIT=16M` in `apps/frontend/Dockerfile`, which the question import needs too, and a guard test fails if it is lowered below that size. A candidate's or an organization's image is sent through the server too, so the limit also caps those. A save with many large language images can exceed the limit; the server refuses it, and the editor asks for fewer files at a time. A proxy or load balancer in front of the container must accept a body of the same size.
- **`ASSETS_URL`.** The sign-in and recovery mails link the project's logo by its public Storage URL, built on this function secret, the browser-facing origin of the Supabase API. `infra/modules/supabase/function-secrets.tf` writes it as the Supabase root's input `assets_url`, which is null by default and then gives the project's own origin, `https://<ref>.supabase.co`. For a project served through a custom API domain, set `assets_url` to that domain's origin, such as `https://api.example.org`, and apply; otherwise the mails link the logo on the default origin. Do not set the secret by hand, because Terraform is its only writer. Without a valid value the mails go out without the logo, and the function logs a line that names the variable.

## Security headers

The frontend server sets these on every response it renders, whatever stands in front of it:

- `Content-Security-Policy`, built by SvelteKit from `csp` in [`kit.config.js`](https://github.com/OpenVAA/voting-advice-application/blob/main/apps/frontend/kit.config.js): scripts run only from the site's own origin or with the page's nonce; images, media, fonts and font stylesheets load from the site, the Supabase project and any `https:` address; requests go only to the site and the Supabase project (`PUBLIC_SUPABASE_URL`, added at run time).
- `frame-ancestors 'none'` and `X-Frame-Options: DENY` on the Admin App, the Contestant App, the confirm page and `/api`. The Voter App stays frameable, so that a publisher can embed it.
- `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, and `Strict-Transport-Security` for a year on HTTPS responses.

The CloudFront distribution of the `frontend-service` module adds `Strict-Transport-Security`, `nosniff` and the referrer policy to every response, the cached assets included, and answers `/api/*` over HTTPS only. Set the AWS root's `hsts_include_subdomains` to `true` only when every subdomain of the site's name is served over HTTPS and will stay so: a browser that has seen the header refuses plain HTTP there for a year.

A downstream's Admin page runs under the same policy: a script or frame from another origin, or a request to one, is refused in the browser. `csp` is in an upstream file, which a downstream does not edit, so such a page reaches another service through one of its API endpoints on the server; [the downstream contract](/developers-guide/configuration/downstream-contract#admin-app-pages) states the rule.

## Hardening and logs

Four inputs of a deployment's AWS root add protections that are off by default: `managed_rules` puts AWS's common and known-bad-inputs rule groups on the distribution's web ACL, first counting and then blocking; `log_bucket` writes the load balancer's access logs and the network's flow logs to the account's log bucket; `security_event_alarm_threshold` mails the operator when more failed, throttled or disallowed sign-ins and second factors than the threshold arrive within five minutes; and `deletion_protection` makes the load balancer refuse to be deleted. The first three need `"hardening": true` in the deployment's entry of the bootstrap root's map, applied first, which lets the deploy role create what they add.

The log bucket itself comes from the bootstrap root's `account_logs` input, together with a trail of the account's management events. A daily job, [`.github/workflows/copy-logs.yml`](https://github.com/OpenVAA/voting-advice-application/blob/main/.github/workflows/copy-logs.yml), copies the hosted Supabase project's logs into the same bucket, because the platform keeps them for a few days only; `infra/scripts/enable-log-copy.sh` switches it on for a repository.

[`infra/README.md` § Hardening and logs](https://github.com/OpenVAA/voting-advice-application/blob/main/infra/README.md#hardening-and-logs) describes each input and the log copy, and [`security/LOGGING.md`](https://github.com/OpenVAA/voting-advice-application/blob/main/security/LOGGING.md) lists every log, what it holds and how long it is kept.

## Feedback rate limit and Cloudflare

Voter feedback is limited to five submissions per five minutes per client. A Postgres trigger on the `feedback` table picks the client's rate-limit bucket from the request headers. Which header it trusts is a database setting, `private.deployment_settings.behind_cloudflare`, and not an environment variable: the feedback insert goes straight from the browser to the database API, so no process that reads `.env` is on that path.

- When the setting is `true`, the bucket is keyed on `cf-connecting-ip`, which Cloudflare sets to the connecting client.
- When it is `false`, a client-sent `cf-connecting-ip` is ignored and the bucket is keyed on the last `x-forwarded-for` hop, which the gateway appends from the connection's peer.

Each feedback insert also deletes the rate-limit rows of other clients whose five-minute window has ended, so a client's address stays in `private.access_throttle`, in the key `feedback:<address>`, no longer than its window plus the time until the next feedback from anyone; on a quiet deployment the last senders' addresses stay until then.

The migration ships the setting as `false`, and the bootstrap writes it. `infra/scripts/bootstrap.sql` requires `BOOTSTRAP_BEHIND_CLOUDFLARE`, refuses to run without it and writes its value on every run, so the bootstrap of [The Supabase project](#the-supabase-project) passes `BOOTSTRAP_BEHIND_CLOUDFLARE=true`. A later run with another value changes the setting.

The deploy pipeline reads the setting after every migration push, with `infra/scripts/check-deployment-settings.sql`, and stops the run before the functions and the rollout unless it is `true` ([§ Reading a red run](https://github.com/OpenVAA/voting-advice-application/blob/main/infra/README.md#reading-a-red-run), stage `settings`).

**Precondition:** every request reaches the API through Cloudflare. Hosted Supabase does. A self-hosted gateway qualifies only when its origin accepts connections from Cloudflare alone; otherwise a client can send its own `cf-connecting-ip` and choose its own bucket.

**Hosted Supabase must set it.** On hosted Supabase the last `x-forwarded-for` hop can be a platform-internal address shared by many voters, so with the setting left `false` those voters share one bucket and the sixth submission among them in five minutes is refused.

Observed on staging, 2026-11-10, on the throwaway project: a request that carried its own `cf-connecting-ip` was refused by Cloudflare with status 403, before the project, both for a function and for a database request, and on every served request the header was the connecting client. Observed on staging, 2026-11-11: both bootstrap runs of the persistent project, with `BOOTSTRAP_BEHIND_CLOUDFLARE=true`, left `behind_cloudflare` true, read back from the database after each run ([Step 20](https://github.com/OpenVAA/voting-advice-application/blob/main/infra/envs/staging/supabase/README.md#step-20-the-bootstrap), [Observations](https://github.com/OpenVAA/voting-advice-application/blob/main/infra/envs/staging/supabase/README.md#observations)).

The local development stack turns the setting on in `apps/supabase/supabase/seed.sql`, so that the E2E suite can give each feedback submission its own bucket.

## The per-caller limit of account-access

Three operations of the `account-access` function, `check-code`, `request-link` and `request-recovery`, count every request against one bucket per caller per project: 30 requests in 10 minutes by default, across the three together. The function takes the caller's slot before it does any work of the operation. A caller over the limit is answered HTTP 429 with `{ "error": "too-many-requests" }` and a `Retry-After` header that gives the seconds until the window ends, the same for each of the three operations; every answer exposes the header through CORS (`Access-Control-Expose-Headers: Retry-After`), so a browser caller can read it. A failure to read the limit is answered 500 `{ "error": "internal" }`, so the limit is never skipped silently. The address confirmation, `confirm-address`, is answered only to a signed-in account and has slots of its own, so it is not counted. The code sign-in, `code-sign-in`, is not counted either: the frontend server calls it, so its caller would be the server's address and every user's code sign-in would share one bucket; see [Known residuals](/developers-guide/backend/authentication#sign-in-and-mailed-links).

The caller is the `cf-connecting-ip` header. The function reads no other header for it. The database trusts the header under the same `behind_cloudflare` setting as the feedback limit above: only when the setting is `true` and the header is present and is an address. Otherwise, with the setting `false` or the header missing, there is no per-caller limit, and the three operations are answered as if it did not exist. An IPv4 address is one bucket, an IPv4-mapped IPv6 address (`::ffff:a.b.c.d`) is the bucket of its IPv4 address, and any other IPv6 address counts by its /64, so a caller cannot widen its key by sending a mask. The precondition of the feedback limit holds here too: every request has to reach the functions through Cloudflare, as on hosted Supabase. The feedback limit buckets a trusted `cf-connecting-ip` by the same rule, so an IPv6 client is one bucket of each limit.

The number of requests is a database setting, `private.deployment_settings.access_caller_max`, which the database function `access_caller_take` reads on every take. The bootstrap writes it from `BOOTSTRAP_ACCESS_CALLER_MAX` when that is set, and otherwise leaves it as it is. Raise it for a deployment where many contestants register from one network at once, such as an office or an event: each contestant takes at least two slots, a code check and a link request, and an administrator asking for a recovery link from the same address shares their bucket. A changed value applies to the next take, also within a window already running.

Observed on staging, 2026-11-19, on the hosted `account-access` after the migration that adds the limit was pushed: one caller was answered 200 by `check-code` thirty times and refused 429 with a `Retry-After` header at its 31st call; a second caller, inside the first one's window, was answered 200 until its own 31st call, was refused the same way, and was answered 200 again once its own window had ended ([Observations](https://github.com/OpenVAA/voting-advice-application/blob/main/infra/envs/staging/supabase/README.md#observations)).

The smoke run of every deploy of an entry that sets `smoke` checks the limit with `tests/tests/deployed/caller-limit.smoke.ts`. It calls `check-code` with fresh codes no invitation holds until it is refused, at most twice the limit plus one times (61 for the default of 30), which allows for one reset of the 10-minute window during the run, and fails unless the refusal is 429 with the fixed body and a `Retry-After` of 1 to 600 seconds. The smoke run takes the limit from `SMOKE_ACCESS_CALLER_MAX`, default 30. The deploy workflow sets it from the database: its settings check reads `access_caller_max` from `private.deployment_settings` as `postgres` and hands that value to the smoke run, so a limit raised with `BOOTSTRAP_ACCESS_CALLER_MAX` needs no second setting. A workstation run cannot read the table over the public API, so after a bootstrap that set `BOOTSTRAP_ACCESS_CALLER_MAX` the operator exports `SMOKE_ACCESS_CALLER_MAX` with the same value. It sends no client-address header, so Cloudflare sets `cf-connecting-ip` to the caller's own address, and that address is then refused by the three operations for up to 10 minutes ([`tests/README.md` § Deployed smoke run](https://github.com/OpenVAA/voting-advice-application/blob/main/tests/README.md#deployed-smoke-run)).

**What is stored.** The caller's address is stored in clear, as part of a key of `private.access_throttle` (`caller:<project id>:<address>`), with a count and the start of its window. It is kept only while its 10-minute window runs: after taking its own slot, each take deletes the other keys whose window has ended, skipping any key another request is writing at that moment, which a later take deletes. Each smoke run leaves one such row, of the runner's address, for its window. No log line of the function holds the address, and no answer returns it.

## Testing a production build locally

[`docker-compose.dev.yml`](https://github.com/OpenVAA/voting-advice-application/blob/main/docker-compose.dev.yml) at the repository root builds the frontend's production image and runs it against the local Supabase stack. Start the stack first:

```bash
yarn db:start
docker compose -f docker-compose.dev.yml up --build
```

The app is then on port 3000. The compose file points both the server in the container and your browser at the local API at `http://supabase.localhost:54321` unless `PUBLIC_SUPABASE_URL` says otherwise, and takes `PUBLIC_SUPABASE_PUBLISHABLE_KEY` from your environment. Inside the container the name is mapped to your machine (`extra_hosts`, `host-gateway`), and browsers resolve every `*.localhost` name to your own machine, so the one address works on both sides. A browser that does not resolve `*.localhost` needs a hosts-file line `127.0.0.1 supabase.localhost`.

To build and run the production frontend without Docker, run `yarn build` at the repository root, which builds the shared packages and the frontend, and then start the server with the variables set:

```bash
yarn build
node apps/frontend/build/index.js
```

It also listens on port 3000 by default.
