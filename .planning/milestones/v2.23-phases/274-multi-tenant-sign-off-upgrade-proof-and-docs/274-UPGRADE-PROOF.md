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

1. From the worktree `yarn db:stop` (7 s, `backup: true`). Main checkout at `b3dc78fba`; `git diff --name-only bccd5690b..HEAD` outside `.planning/`: none (the gates head `bccd5690b` stands).
2. **The main checkout's `apps/supabase/supabase/functions/.env` before the swap: sha256 `2138534b4772b67237b30804fab42bf9b4297e563424d6ba32c2dae2f824fc83`** (Revision 2). Backed up to `tmp/274-upgrade/functions.env.main-backup` (same hash); `tmp/274-upgrade/functions.env` installed in its place (sha256 `9ec51ef5…58c89`, Task 2's).
3. `PUBLIC_PROJECT_ID=<fresh id>` exported; `yarn db:start` from the main checkout (exit 0, 16 s). `migration list`: **local 46, remote 37**, pending exactly `00038`–`00046` (pitfall P11: the start does not migrate).
4. `scripts/stack-slot.sh exec node_modules/.bin/supabase migration up --workdir apps/supabase`: exit 0, 2 s, "Applying migration 00038_tenancy_data_model.sql" … "00046_central_admin_recovery.sql", nine in order, nothing else. `migration list`: **local 46, remote 46, last `00046`**. The edge runtime mounts `/home/user/voting-advice-application/apps/supabase/supabase/functions` (the tip's).
5. The tip's frontend: `apps/frontend/build` and `.svelte-kit/output` removed (274-04 deviation 3: no replayed output), `yarn workspace @openvaa/frontend build` (exit 0, 21 s; no tracked file changed), then from `apps/frontend` `node --env-file=/home/user/voting-advice-application/tmp/274-upgrade/deployment.env build` (log `tmp/274-upgrade/tip-frontend.log`: `Listening on http://127.0.0.1:5173`, nothing else); `/api/health` 200 after 2 s. The frontend has no `$env/static` import at either tree, so nothing of the build host's `.env` is baked in.
6. **The two env files are byte-equal across the upgrade:** `deployment.env` sha256 `1f872dc444d856b40d39997747ace99bccfc45f2760cd6e20b4c1c68614526bb` and the installed `functions/.env` sha256 `9ec51ef55e90a7bb01ec6c1a15b1fa9786c335c897331a78210f7f2b17d58c89`, each equal to Task 2's. No key added to either; `PROJECT_RESOLUTION`, `DEPLOYMENT_HOSTS` and `HOST_HEADER` in neither.

## After

`upgrade/snapshot.sh after --db-url postgresql://postgres:postgres@127.0.0.1:54322/postgres --project-id 92c0f83b-03a3-461d-8476-ac2d56bc39ab --origin http://localhost:5173` at 21:39Z, 2 min 42 s after the `before` recovery (the per-address slot is 60 s): exit 0, recovery requested 2026-12-21T21:39:04Z, one mail.

Assertions:

- **`project_domains` holds 0 rows** after the tip served every snapshot request (`after/project-domains-count.txt` `0`), and again 0 after the supplementary requests below (`psql`).
- **Single mode serves the deployment's project on any host:** `/` on `anything.localhost:5173` answers 200 with `data-project-id` `92c0f83b-03a3-461d-8476-ac2d56bc39ab`, as at v2.21.
- **The functions serve the deployment's project:** `edge-log.txt` holds a JSON `call` line of `account-access` (`keys=event,fn,msg,operation,project,status`) whose `project` is `92c0f83b-03a3-461d-8476-ac2d56bc39ab`, and a JSON `mail` line; the `[api-keys]` text line is the shared key reader's, as before.
- **`support-notify` present:** `functions.tsv` `support-notify` 401 (its own refusal of an unauthenticated call), 404 before (A14).
- **v2.21's columns unchanged:** `cmp` equal before/after for `project.json`, `deployment-settings.json`, `storage-config.txt` (the value hashes), `app-settings.json` and `auth-users.tsv`. The added columns hold A9's values: `project-added.json` `{"features": null, "locales": null, "status": "active"}`, `deployment-settings-added.json` `{"default_features": ["llm"], "default_served_entity_types": {"candidate": {"registrationModes": []}}, "reserved_subdomains": [], "tenant_zone": null}`.
- **Mail unchanged** (A7): `mail.json` byte-equal to before (file sha256 `041fc0bc…cb44e` at both): link `http://localhost:5173/en/auth/confirm` with `token_hash,type,next`, empty From display name, no Reply-To.
- No file of `after/` holds a JWT, `sb_secret_` or `sb_publishable_` form, or the admin's address.

**Supplementary observation (outside `compare.sh`), the unslashed prefixes at the tip:** `/en` 307 → `/` (as before), `/en/about` 307 → `/about` (as before), `/fi` 200 `lang="fi"`, `/fi/about` 200 `lang="fi"`, `/sv` 200 `lang="sv"` (as before), `/de` 404 (as before); **`/da` 307 → `/`, `/da/about` 307 → `/about`, `/fr` 307 → `/`** (200 in that language at v2.21). See § Finding, item 2.

### Digests of `after/`

| File | sha256 | equal to before |
|---|---|---|
| app-settings.json | `2313af47ef07c5d6d0e7a85bd10fece43b7030f76a56a744172bc2f0d2dbdd29` | yes |
| auth-users.tsv | `f06947c71a8872d7b54af136ccb6c8ee30a4da23a55133d7b12381ada0d83867` | yes |
| deployment-settings-added.json | `914e5dad9a5eac56e0428e7814cac58b970009143379b11d5b94843b328a0a2d` | no (A9) |
| deployment-settings.json | `43a551428c20e89bcea9bd10cb47550037fceff1b7bb737f26da26c5a5298c1b` | yes |
| edge-log.txt | `3a5ade0987f44bf21c78d5c992c8157aaf9d457bff368e65096d79a37594ee45` | no (A6) |
| functions.tsv | `d1508f038bcc379f0d5b8430297f8da66c7de4ff26e64e59bb50f3551d372e02` | no (A14) |
| http.tsv | `cbe89384dc92d651b4498e14a498a5868f65720b0e3ea48825651fabcc87af3f` | no (A1, A12, one UNLISTED) |
| mail-settings.json | `0e4354fc4dec3766a40e52dfa113ddab7a239692f89ed89f27d0192f212dfd22` | no (A10) |
| mail.json | `041fc0bc670e6148ef2912def88e56aea86388d3c2f04683ea64d5d4f7fcb44e` | yes |
| migrations.txt | `a2cb4c7e37d5ae99df9d30ae7c5d3af23e8de264e97c34ccbb0c6fe11b45710f` | no (A13) |
| project-added.json | `aa7dda2e583c7ca98dea7d5c3e4f826854c4581cb05466431a67a97b77b3af86` | no (A9) |
| project-domains-count.txt | `9a271f2a916b0b6ee6cecb2426f0b3206ef074578be55d9bc94f6f3fe3ab86aa` | yes (0) |
| project-domains-table.txt | `14bca160a84ec9e8e5b25cb86ec8b0945f870b8781c8e94ef883b58d27b508db` | no (A9) |
| project.json | `c2df56a2704d501c8c5033746f1c75cf0b1b133b18228c13719d4fc5dbc05677` | yes |
| public-app-settings.json | `ed4ba14e41573c121ac3b044a6f1d9c7b5f3f25fac038062c6f7df12196274c7` | no (A10) |
| row-counts.txt | `9bad4cb80607cfafda350cddea4e4989868dc2f01885857b81bfa81f48dc3f3b` | no (A9: two new tables, 0 rows) |
| storage-config.txt | `41979e8b20db374c8a817c6af3d64f0732accad98757278f9b10cfee15823f2a` | yes |

## Comparison

`upgrade/compare.sh upgrade/before upgrade/after`, **exit 1**:

```
A13 migrations.txt 37 -> 46, added exactly 00038-00046
A9 project-domains-table.txt absent -> present
SAME project-domains-count.txt (0 rows)
SAME project.json
A9 project-added.json after = {"features":null,"locales":null,"status":"active"} (A9's expected value)
SAME app-settings.json
SAME deployment-settings.json
A9 deployment-settings-added.json after = {"default_features":["llm"],"default_served_entity_types":{"candidate":{"registrationModes":[]}},"reserved_subdomains":[],"tenant_zone":null} (A9's expected value)
SAME storage-config.txt
A10 public-app-settings.json adds ["analytics.enabled","analytics.consentMode","analytics.visitIdMode"] = null; every other key unchanged
A10 mail-settings.json adds ["locales","senderName","adminContact"] = null; every other key unchanged
SAME auth-users.tsv
A9 row-counts.txt new table project_domains with 0 rows
A9 row-counts.txt new table support_tickets with 0 rows
A12 http.tsv / (origin) data_default_locale: '' -> 'en'
A12 http.tsv / (origin) data_locales: '' -> 'en,fi,sv'
UNLISTED http.tsv /elections (origin) location: 'http://localhost:5173/constituencies?electionId=5feb7de4-534e-4f22-b080-5606203958b4' -> '/constituencies?electionId=5feb7de4-534e-4f22-b080-5606203958b4'
A12 http.tsv /about (origin) data_default_locale: '' -> 'en'
A12 http.tsv /about (origin) data_locales: '' -> 'en,fi,sv'
A12 http.tsv /info (origin) data_default_locale: '' -> 'en'
A12 http.tsv /info (origin) data_locales: '' -> 'en,fi,sv'
A12 http.tsv /privacy (origin) data_default_locale: '' -> 'en'
A12 http.tsv /privacy (origin) data_locales: '' -> 'en,fi,sv'
A12 http.tsv /contestant/login (origin) data_default_locale: '' -> 'en'
A12 http.tsv /contestant/login (origin) data_locales: '' -> 'en,fi,sv'
A1 http.tsv /contestant/login contact_support: 0 -> 1
A12 http.tsv /contestant/help (origin) data_default_locale: '' -> 'en'
A12 http.tsv /contestant/help (origin) data_locales: '' -> 'en,fi,sv'
A1 http.tsv /contestant/help mailto: 2 -> 1
A1 http.tsv /contestant/help contact_support: 1 -> 0
A1 http.tsv /contestant/help support_form: 0 -> 1
A12 http.tsv /admin/login (origin) data_default_locale: '' -> 'en'
A12 http.tsv /admin/login (origin) data_locales: '' -> 'en,fi,sv'
A1 http.tsv /admin/login contact_support: 0 -> 1
A12 http.tsv / (anything.localhost) data_default_locale: '' -> 'en'
A12 http.tsv / (anything.localhost) data_locales: '' -> 'en,fi,sv'
A14 functions.tsv support-notify 404 (not served) -> 401 (its own refusal)
SAME mail.json (A7: From display name, Reply-To and link equal)
A6 edge-log.txt the recovery's log lines changed form (1 -> 3 distinct line forms)
RESULT: UNLISTED differences found
```

## Finding (handed back to the operator, 2026-12-21)

The comparison printed one `UNLISTED` line; per S4 ★ (a) and step 5 of the plan the proof stops here, the allowlist is not edited, and the operator decides. The Revision 2 hygiene was applied before the hand-back (§ State left).

**1. A server redirect's `Location` is root-relative at the tip, absolute at v2.21 (UNLISTED).**

- Observed: `GET /elections` answers 307 at both trees with the same target; v2.21 sends `Location: http://localhost:5173/constituencies?electionId=…`, the tip `Location: /constituencies?electionId=…`. A browser resolves both to the same URL on the same origin.
- Cause (read from the source after the observation): the `(voters)/elections/+page.ts` load is unchanged; it redirects with `buildRoute`. `apps/frontend/src/lib/routes/buildRoute.ts` at v2.21 ended in Paraglide's runtime `localizeHref` (`#lib/paraglide/runtime.js`), which answers an absolute URL on the server. At the tip it ends in the project-routing `localizeHref` of `apps/frontend/src/lib/i18n/routing.ts:86-97`, which answers a path for a path (`isPath ? local : …`), after `rootPath` makes `resolve`'s answer root-relative (`buildRoute.ts:99-106`). Commits `f39e913af` (`feat(268-05): routes and the login target built in the project's routing`) and `b76e58e9c` (`fix(268-05): buildRoute answers a path from the root on a server`), phase 268 (per-project locales). So every server redirect built with `buildRoute` (the voter flow's redirects, the protected layouts' login redirects) now carries a root-relative `Location`.
- Not covered by an item: A2 lists the 307 of a default or unoffered locale prefix, not the form of other redirects' `Location`.
- The two answers the plan offers: **accept** it as intended (an amendment of the allowlist recorded here with the operator's word and date, e.g. "A2a: a redirect built by `buildRoute` carries a root-relative `Location`, same target"; 274-07 then amends 274-03's passage if the operator wants it listed there), after which the proof stands on the `after` already taken and only the record, `274-HUMAN-UAT.md` and the SUMMARY remain; or call it a **defect**: fixed at the root in a new commit, 274-04 Task 3's gates re-run and a new gates head recorded, and the proof made again from Task 2 (W11).

**2. Compiled locales outside `supportedLocales` now redirect (outside the committed comparison; A2's note on observability is wrong).**

- The supplementary rows show `/da`, `/da/about` and `/fr` (locales compiled at v2.21 but not in `staticSettings.supportedLocales`, which offers `en`, `fi`, `sv`) served at v2.21 with 200 in that language, and 307 to the unprefixed path at the tip.
- This is A2's "an unoffered prefix answers 307" (a compiled locale the project does not offer, `localePrefixRedirect.ts:9-17`), so it is a listed change. But A2 says that, with `projects.locales` NULL, "no unoffered prefix exists here (not observable)". That is wrong for the compiled-but-unsupported locales `da`, `et`, `fr` and `lb`. It is put to the operator with item 1 so that A2's reading is confirmed rather than assumed.

## State left

- **Stack:** started from the main checkout on the upgraded database: `migration list` local 46, remote 46; the scratch deployment's project, admin and data in it (`after/` records them). No `yarn db:reset` was made after the upgrade. The edge runtime mounts the main checkout's functions. It booted with the proof's `functions.env` installed, so until the stack's next restart it holds that environment (the fresh `PUBLIC_PROJECT_ID`, `SITE_URL=http://localhost:5173`, v2.21's key set). 274-06 should take this into account. Whether the E2E wrapper restarts the edge runtime before its run was not checked here; the wrapper does restart the stack at its end.
- **Frontend:** the v2.21 server and the tip's production server are stopped; `pgrep -af "node.*build"` empty; port 5173 free.
- **`functions/.env`:** restored from the backup; **sha256 after the restore `2138534b4772b67237b30804fab42bf9b4297e563424d6ba32c2dae2f824fc83`, equal to the value recorded before the swap.**
- **Worktree:** `git worktree remove --force tmp/274-v221`; `tmp/274-v221` absent; `git config --get core.hooksPath` unset.
- **`tmp/274-upgrade/`** (gitignored; directory 700, files 600): kept while the finding is open, because a re-run or the remaining steps may need `deployment.env`, `functions.env`, the backup and the recorded hashes. It is deleted (`rm -rf tmp/274-upgrade`) when the plan closes.
- `apps/frontend/build` holds the tip's clean production build.

## Allowlist items: observed or not observable here

| Item | Observed here | Result |
|---|---|---|
| A1 contact support | yes: `/contestant/help` `mailto` 2→1, contact button 1→0, form 0→1; `/contestant/login`, `/admin/login` contact entry 0→1 | the changes as listed; A1's expected `mailto` 0 on the two login pages was wrong: it is 1 at both trees (the shared footer's link, unchanged) |
| A2 locale prefixes | `/en/` and `/fi/`: 308 trailing-slash at both trees (equal); supplementary: `/en` 307 → `/` at both trees, `/da`, `/fr` 200 → 307 | listed change; see Finding 2 |
| A3 static keys | not observable (build-time; 274-04's overlay build) | — |
| A4 logo | not observed | — |
| A5 analytics stamping | not observable (`ANALYTICS_PROVIDER=log`, no provider that sends) | — |
| A6 edge log lines | yes: one text form → a JSON `call` line (`project` = fresh id), a JSON `mail` line, the `[api-keys]` text line | the `call` and `mail` lines as listed; A6's "every line is one JSON object" was wrong: the shared key reader's `[api-keys]` line is text at both trees |
| A7 mail From and Reply-To | yes: `mail.json` equal | equal, as required |
| A8 archived feedback | not reachable (project active) | — |
| A9 schema additions | yes: both `*-added.json` at A9's values; `project_domains` present, 0 rows; `support_tickets` 0 rows | as listed |
| A10 new function keys | yes: three analytics keys, `locales`, `senderName`, `adminContact`, all null | as listed |
| A11 no rewrite of existing rows | yes: `project.json`, `deployment-settings.json`, `app-settings.json`, `storage-config.txt`, `auth-users.tsv` equal; row counts equal | as listed |
| A12 HTML root attributes | yes: `data-default-locale` `en`, `data-locales` `en,fi,sv` on every page row | as listed |
| A13 migrations | yes: 37 → 46, exactly `00038`–`00046` | as listed |
| A14 `support-notify` | yes: 404 → 401 | as listed |

## Amendments (the operator's answers, 2026-12-21)

Both were put to the operator after the comparison was seen, and are recorded here rather than in `upgrade/ALLOWLIST.md`, which stays as committed before the observation. They are post-observation acceptances, not predictions.

**A2a, accepted as intended.** A server redirect built by `buildRoute` carries a root-relative `Location` where v2.21's was absolute, with the same target on the same origin (Finding 1; commits `f39e913af`, `b76e58e9c`). `compare.sh` prints `A2a` only for an `http.tsv` `location` that equals the earlier value with exactly the leading `http://localhost:5173` removed; any other changed `location` stays `UNLISTED`.

**A2, reading corrected and confirmed as covering this.** A2's sentence "no unoffered prefix exists here (not observable)" is wrong. `da`, `et`, `fr` and `lb` are compiled at v2.21 but not in `supportedLocales`; their prefixes answered 200 in that language at v2.21 and are unoffered at the tip, so they redirect (307) to the unprefixed path. Observed for `/da`, `/da/about` and `/fr`; `et` and `lb` follow from the same rule and were not requested (Finding 2).

**Comparison after the amendment** (2026-12-22, the same `before/` and `after/`, no new observation): `compare.sh` **exit 0**, `RESULT: every difference is allowlisted`; the one line that changed reads

```
A2a http.tsv /elections (origin) location: 'http://localhost:5173/constituencies?electionId=5feb7de4-534e-4f22-b080-5606203958b4' -> '/constituencies?electionId=5feb7de4-534e-4f22-b080-5606203958b4'
```

Negative control: a copy of `after/` with that target changed to `/other?…` prints `UNLISTED` and fails.

The deployment guide's § Upgrading a single-project deployment says "only its default's prefix redirects" and does not name the redirect form; 274-07 amends it, after the full run, because 274-06 allows no commit outside `.planning/` and `CLAUDE.md` before it.

## Verdict

**CLOSE-03 is proven locally, with amendment A2a accepted by the operator after the observation.** Nothing was set for the frontend or the functions (both files byte-equal), `project_domains` holds 0 rows, single mode serves the project on any host, the functions serve the deployment's project, v2.21's rows and settings are unchanged, and every other difference was on the list fixed beforehand. Not shown here: the hosted upgrade (`274-HUMAN-UAT.md` item 1) and § "What a local proof cannot show".

**How much `compare.sh` checks (read after the phase verification, 2026-12-22).** Its A1, A6 and A12 rules accept any changed value in their columns or file, so exit 0 alone does not prove those values. They were read by hand here and by the verifier, and hold but for the two wrong predictions in the item table.

`tmp/274-upgrade/` was deleted on 2026-12-22, its hashes being recorded above.
