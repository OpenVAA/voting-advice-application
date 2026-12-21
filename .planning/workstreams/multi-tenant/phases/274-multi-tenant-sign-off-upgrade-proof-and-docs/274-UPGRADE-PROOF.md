# Phase 274: the upgrade proof (CLOSE-03)

**Requirement.** CLOSE-03: a single-project deployment at v2.21 upgrades to the tip with no setting change (neither the frontend's nor the functions'), no behaviour change outside a written allowlist fixed before the observation, and no `project_domains` row.

**Venue.** A local scratch deployment on the shared stack `openvaa-local` (operator S2 ★ (a), locked 2026-12-21): v2.21 from a worktree at the base `1fe3f8ec2`, upgraded in place to the tip of `feat/multi-tenant-foundations`. The hosted upgrade on staging is `274-HUMAN-UAT.md` item 1, an operator item.

**The allowlist** is `upgrade/ALLOWLIST.md` (A1–A14), committed before any stack step of this proof (S4 ★ (a), D-11). `upgrade/snapshot.sh` writes each snapshot, `upgrade/compare.sh` matches each difference to an item or prints `UNLISTED`.

**What a local proof cannot show** (research F13):

- the hosted `pg_net` → `support-notify` reach (the trigger's request leaves a hosted database for the hosted functions; 270.1 A1);
- the deploy pipeline's confirmed migration push (`push-migrations.sh`, `deploy.yml`);
- an `adapter-node` task behind CloudFront and its load balancer.

**Static evidence made elsewhere** (cited, not repeated): 274-04-SUMMARY § CLOSE-03 static evidence — Terraform's single-mode module cases green with the checksum-verified Terraform 1.17.2 (`frontend-service` 59/59, `pipeline-roles` 23/23, `supabase` 34/34; the new inputs' defaults `tenant_zone = null`, `mail_reply_to = null`, `central_host_label = "admin"` read only with a zone), and the downstream overlay build (`deploy-nuortenvaalikone` `42e0716`'s `instance/` builds the tip unchanged, A7 of the research).

## Before: the v2.21 deployment

Made on 2026-12-21 from 21:27Z, no E2E run in flight (`pgrep -f e2e-run.sh` empty), no stack slot in either checkout (shared stack `openvaa-local`).

**Fresh project id: `92c0f83b-03a3-461d-8476-ac2d56bc39ab`** (274-06 passes it to `snapshot.sh --project-id`). Project name `Upgrade Proof v2.21`. Admin user `d3592ca1-7965-4c39-95b2-41f3c88e6fa1` at an address under the reserved test-only domain `upgrade-proof.test` (written in the snapshots only as its sha256, `01d60b2c…c909c`).

### Commands

1. `git worktree add tmp/274-v221 1fe3f8ec2`; in it `HUSKY=0 yarn install` (exit 0, 19 s) and `yarn build` (exit 0, 36 s, `14 successful`, 0 cached: a fresh tree, so no replayed output). `git config --get core.hooksPath` unset before and after (exit 1).
2. Two env files under `tmp/274-upgrade/` (directory 700, files 600, no value printed):
   - `deployment.env`: the 27 uncommented keys of `git show 1fe3f8ec2:.env.example`, each line copied from the main checkout's `.env` except `PUBLIC_PROJECT_ID=<fresh id>`, plus `ORIGIN=http://localhost:5173`, `PORT=5173`, `HOST=127.0.0.1` (30 lines). **sha256 `1f872dc444d856b40d39997747ace99bccfc45f2760cd6e20b4c1c68614526bb`.**
   - `functions.env`: the 14 keys of `git show 1fe3f8ec2:apps/supabase/supabase/functions/.env.example`, copied from the main checkout's `apps/supabase/supabase/functions/.env` except `PUBLIC_PROJECT_ID=<fresh id>` and `SITE_URL=http://localhost:5173` (14 lines). **sha256 `9ec51ef55e90a7bb01ec6c1a15b1fa9786c335c897331a78210f7f2b17d58c89`.**
   - Neither holds `PROJECT_RESOLUTION`, `DEPLOYMENT_HOSTS`, `HOST_HEADER`, `ADMIN_ORIGIN` or `MAIL_REPLY_TO` (the main checkout's function file has the last two and `PROJECT_RESOLUTION` as keys; v2.21's key set does not).
   - Copied to `tmp/274-v221/.env` and `tmp/274-v221/apps/supabase/supabase/functions/.env` (same two hashes).
3. Main checkout `yarn db:stop` (13 s; `backup: true`, the volume kept). In the worktree, `PUBLIC_PROJECT_ID=<fresh id>` exported: `yarn db:start` (exit 0, 13 s, "Starting database from backup"). `scripts/stack-slot.sh exec node_modules/.bin/supabase migration list --workdir apps/supabase` from the worktree: **remote 46, local 37** (`00038`–`00046` remote only): one volume, shared (A4 of the research). Then `scripts/stack-slot.sh exec node_modules/.bin/supabase db reset --no-seed --workdir apps/supabase` (exit 0, 19 s); `migration list`: **local 37, remote 37, last `00037`** (A3 of the research). After the reset: 0 projects, 0 users, 0 `storage_config` rows, `to_regclass('public.project_domains')` NULL.
4. v2.21's bootstrap: `psql -X -v ON_ERROR_STOP=1 -f tmp/274-v221/infra/scripts/bootstrap.sql`, connection in `PG*`, and in the environment `PUBLIC_PROJECT_ID=<fresh id>`, `BOOTSTRAP_PROJECT_NAME="Upgrade Proof v2.21"`, `BOOTSTRAP_STORAGE_URL=http://kong:8000`, `SUPABASE_SECRET_KEY` read from `seed.sql`'s committed local row (never printed; its sha256 `70541e07…88c12` equals the seed's `secret_key` row on the stack before), `BOOTSTRAP_BEHIND_CLOUDFLARE=true`, `BOOTSTRAP_OPEN_FOR_VOTERS=true`, `BOOTSTRAP_CANDIDATE_REGISTRATION_MODES=email`, `BOOTSTRAP_DEFAULT_LOCALE=en`: exit 0, six `INSERT 0 1`, `UPDATE 0` (no `BOOTSTRAP_ACCESS_CALLER_MAX`), `COMMIT`. Rows: the project (`en`, open), `storage_config` `secret_key` and `supabase_url` (hashes as in `before/storage-config.txt`), `deployment_settings` `(true, true, 30)`, `app_settings` `{"contestantApp": {"servedEntityTypes": {"candidate": {"registrationModes": ["email"]}}}}`.
5. The admin: `POST http://127.0.0.1:54321/auth/v1/admin/users` with `{email, password (random, discarded), email_confirm: true}`, the stack's secret key read from `supabase status -o env` into a variable and never printed: HTTP 200, confirmed. Then `ADMIN_EMAIL=… PUBLIC_PROJECT_ID=… psql -X -f tmp/274-v221/infra/scripts/grant-project-admin.sql` (environment only): `grants_on_project=1`; the grant `project|admin|<fresh id>`.
6. In the worktree `yarn db:seed --template default --project-id <fresh id>` (exit 0, 22 s; research A5 holds): alliances 2, app_settings 1, candidates 327, constituencies 5, constituency_groups 1, elections 1, nominations 377, organizations 8, question_categories 5, questions 29 (756 rows), 327 portraits uploaded.
7. v2.21 frontend: `apps/frontend/build` and `.svelte-kit/output` removed, `yarn workspace @openvaa/frontend build` (exit 0, 20 s), then from `tmp/274-v221/apps/frontend` `node --env-file=/home/user/voting-advice-application/tmp/274-upgrade/deployment.env build` in the background (log `tmp/274-upgrade/v221-frontend.log`: `Listening on http://127.0.0.1:5173`); `/api/health` 200 after 2 s. The edge runtime container mounts `tmp/274-v221/apps/supabase/supabase/functions` (`docker inspect`): v2.21's functions are served.
8. `upgrade/snapshot.sh before --db-url postgresql://postgres:postgres@127.0.0.1:54322/postgres --project-id 92c0f83b-03a3-461d-8476-ac2d56bc39ab --origin http://localhost:5173`, `SNAPSHOT_PUBLISHABLE_KEY` and `SNAPSHOT_ADMIN_EMAIL` in the environment: exit 0. **The recovery mail was requested at 2026-12-21T21:36:16Z**; the next one waits out the 60-second per-address slot (base `506-invitation-rpcs.sql:746`).
9. The v2.21 server stopped (`kill`; `/api/health` then unreachable).

### What `before` shows

- `migrations.txt`: `00001`–`00037` (37). `project-domains-table.txt` `absent`, `project-domains-count.txt` `0`.
- `functions.tsv`: **`support-notify` 404** (the runtime's not-found answer: v2.21's tree has no such function; A14), `account-access` empty body 400.
- `http.tsv`: every page 200 with `data-project-id` = the fresh id and `lang` `en`, no `data-default-locale`/`data-locales`; `/elections` 307 to `/constituencies?electionId=…`; `/contestant/help` `mailto` 2, `contact_support` 1, `support_form` 0; every other page `mailto` 1 (the shared footer's link); `/en/` and `/fi/` 308 to `../en` and `../fi` (SvelteKit's trailing-slash rule answers before any locale handling); `/` on `anything.localhost:5173` 200 with the fresh id.
- `mail.json`: one message, link `http://localhost:5173` + `/en/auth/confirm` with `token_hash,type,next`, From display name empty (the bare `SMTP_FROM`), no Reply-To, request 200.
- `edge-log.txt`: one text line form, `[api-keys]`: v2.21's `account-access` writes no `call` line.
- `auth-users.tsv`: the admin, confirmed, the six token/change columns set (none NULL).
- `row-counts.txt`: as step 6, `admin_audit_log` 0, `feedback` 0, `invitations` 0.

**Supplementary observation (outside `compare.sh`).** Because `/en/` and `/fi/` answer the trailing-slash 308, the unslashed prefixes were also recorded by hand while v2.21 served (`curl`, no redirect followed): `/en` 307 → `/`, `/en/about` 307 → `/about`, `/fi` 200 `lang="fi"`, `/fi/about` 200 `lang="fi"`, `/sv` 200 `lang="sv"`, `/da` 200 `lang="da"`, `/da/about` 200 `lang="da"`, `/fr` 200 `lang="fr"`, `/de` 404. (`da`, `et`, `fr`, `lb` are compiled at v2.21 but not in `supportedLocales`.) These rows are judged by hand against A2 in § Comparison; they are not part of the committed comparison.

### Digests of `before/`

| File | sha256 |
|---|---|
| app-settings.json | `2313af47ef07c5d6d0e7a85bd10fece43b7030f76a56a744172bc2f0d2dbdd29` |
| auth-users.tsv | `f06947c71a8872d7b54af136ccb6c8ee30a4da23a55133d7b12381ada0d83867` |
| deployment-settings-added.json | `ca3d163bab055381827226140568f3bef7eaac187cebd76878e0b63e9e442356` |
| deployment-settings.json | `43a551428c20e89bcea9bd10cb47550037fceff1b7bb737f26da26c5a5298c1b` |
| edge-log.txt | `f5f1b13936f4c32ceb502353470f13fcd00c26b3509c37168952fa1a2d3350c3` |
| functions.tsv | `fb4ac30752a19cdda40ef6ef927cc56a6a78d7abc6f73be508fec256b5e8e682` |
| http.tsv | `f85e40b2f8b19732a85a63c89b752c9a58fdbc240479b73bc74af64e7f7b32bf` |
| mail-settings.json | `ac4ebd66b041de7b03f66db919c7cbfb8fc7480ca9286a71f4ef1a9459a093ba` |
| mail.json | `041fc0bc670e6148ef2912def88e56aea86388d3c2f04683ea64d5d4f7fcb44e` |
| migrations.txt | `b7e90e6d79427f75923e6b82d0e34d1306b0c3944584560c30b20d379493e99d` |
| project-added.json | `ca3d163bab055381827226140568f3bef7eaac187cebd76878e0b63e9e442356` |
| project-domains-count.txt | `9a271f2a916b0b6ee6cecb2426f0b3206ef074578be55d9bc94f6f3fe3ab86aa` |
| project-domains-table.txt | `7925d3e9a9613a093e5eb4054b32aa39de910d2b03ba7e8046c3b4550b8de1e4` |
| project.json | `c2df56a2704d501c8c5033746f1c75cf0b1b133b18228c13719d4fc5dbc05677` |
| public-app-settings.json | `61faef947a5e990d0efda3af8779918ea11dfd99ec0f4f4e49a17b343cdad5e4` |
| row-counts.txt | `e7b8dbddc7a218d986a37066772e3dd2e15a853c84a9a2126c2c0eb434f8b323` |
| storage-config.txt | `41979e8b20db374c8a817c6af3d64f0732accad98757278f9b10cfee15823f2a` |

No file of `before/` holds a JWT or `sb_secret_`/`sb_publishable_` form, and none holds the admin's address.

## The upgrade

(Task 3.)

## After

(Task 3.)

## Comparison

(Task 3.)

## Allowlist items: observed or not observable here

(Task 3.)

## Verdict

(Task 3.)
