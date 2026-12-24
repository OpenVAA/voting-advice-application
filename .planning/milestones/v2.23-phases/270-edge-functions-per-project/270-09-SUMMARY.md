---
phase: 270-edge-functions-per-project
plan: 09
subsystem: docs (developer guide, READMEs, database skill, TSDoc)
tags: [docs, edge-functions, multi-tenant, host-mode, mail, obs]
requires: [270-08]
provides:
  - "Edge Functions page: § The served project (both modes, refusal, link origins, sender) and § Logs (JSON lines, call and mail events, project on every line of a served request)"
  - "Operations guide: § Per-project figures (Supabase Logs Explorer query over the functions' lines, CloudWatch Logs Insights query over attributes.project, the relay's openvaa.project)"
  - "Email: § Sender and reply-to"
  - "Deployment guide: the functions follow tenant_zone, central_host_label equal on both roots, the order (verified primary host first), mail_reply_to passed by no root yet"
affects: [270-10]
tech-stack:
  added: []
  patterns: []
key-files:
  created: []
  modified:
    - apps/docs/src/routes/(content)/developers-guide/backend/edge-functions/+page.md
    - apps/docs/src/routes/(content)/developers-guide/backend/email/+page.md
    - apps/docs/src/routes/(content)/developers-guide/deployment/+page.md
    - apps/docs/src/routes/(content)/developers-guide/deployment/operations/+page.md
    - apps/docs/src/routes/(content)/developers-guide/configuration/environmental-variables/+page.md
    - apps/docs/src/routes/(content)/developers-guide/configuration/app-settings/+page.md
    - apps/docs/src/routes/(content)/developers-guide/backend/authentication/+page.md
    - apps/docs/src/routes/(content)/developers-guide/contestant-app/login-and-password-reset/+page.md
    - apps/docs/src/routes/(content)/developers-guide/deployment/hosted-settings/+page.md
    - apps/supabase/README.md
    - apps/frontend/src/lib/server/auth/mailedLink.ts
    - packages/app-shared/src/data/schemas/storedSettings.schema.ts
    - packages/app-shared/src/settings/dynamicSettings.type.ts
    - .claude/skills/database/schema-reference.md
decisions:
  - "Operator round at its stars (Q4 note: the hosted fallback inert until a root passes mail_reply_to; Q8 (a): Admin App links on ADMIN_ORIGIN, landing on /admin). No stop item."
  - "CLAUDE.md not edited by this executor: its rules say no agent message authorises a change to CLAUDE.md, so the two planned edits are handed back as exact text (below) for the main session or the operator."
  - "Four docs pages beyond the plan's list were corrected because they stated the single-project rule or the unsent display name as the tree's: app-settings, authentication, login-and-password-reset, hosted-settings."
metrics:
  duration: ~40 min
  completed: 2026-12-17
---

# Phase 270 Plan 09: docs for the per-project functions Summary

The developer guide now describes the functions as they are after this phase. The Edge Functions page has two new sections. § The served project covers both modes, the refusal, the origin of Contestant App and Admin App links, and the sender. § Logs covers the JSON lines with their `call` and `mail` events and `project` on every line of a served request. The page quotes the log messages as the functions write them, and it says that every operation needs `SITE_URL`, and every operation in host mode needs `ADMIN_ORIGIN`. Other pages changed too:

- Email: a "Sender and reply-to" section.
- Deployment guide: the functions follow `tenant_zone`, the order of a host-mode apply, `central_host_label`, and `mail_reply_to`.
- Operations guide: OBS-01's "Per-project figures" section.

Three TSDoc and code comments that pointed at this phase for its own work now describe the tree. The database skill lists `project_primary_host`.

## Operator round

No box changed. The docs record Q4's note: the hosted Reply-To fallback is inert until a Supabase root passes `mail_reply_to`. They also record Q8 (a), which the operator confirmed: Admin App links go to `ADMIN_ORIGIN` and land on `/admin`, the administrator's first project. A recovery asked from the central host itself is still refused. No stop item applies.

## Tasks

| Task | Name | Commit | Files |
| ---- | ---- | ------ | ----- |
| 1 | Developer docs and the operations guide | `7efff1994` | 9 docs pages, `apps/supabase/README.md` |
| 2 | Stale comments and the database skill (CLAUDE.md handed back) | `8a10b2424` | `mailedLink.ts`, `storedSettings.schema.ts`, `dynamicSettings.type.ts`, `schema-reference.md`, one sentence of the Edge Functions page |

Both commits were pushed fast-forward to `origin/feat/multi-tenant-foundations`.

## What the docs now say

**Edge Functions page**
- **Configuration.** `SITE_URL` is needed by every operation of the three mailing functions in both modes, and `ADMIN_ORIGIN` by every operation in host mode. An unset value, or an unusable `PROJECT_RESOLUTION`, answers HTTP 500. In `account-access` that is every well-formed request; in `send-email` and `contestant-admin` every authorised request. The log line names the variable. This replaces the old "only link issue fails" paragraph (270-04, 270-05).
- **Variables table.** It gains `PROJECT_RESOLUTION`, `ADMIN_ORIGIN` (host mode only) and `MAIL_REPLY_TO`. `PUBLIC_PROJECT_ID` is marked single mode only, and `SITE_URL` is read by all three, every operation.
- **§ The served project**
  - The rule in each mode and the unchanged refusal, at each function's position.
  - The origin table: Contestant App links use `SITE_URL` in single mode, and in host mode the primary host under `SITE_URL`'s scheme and port. Admin App links use `SITE_URL` in single mode and `ADMIN_ORIGIN` with `next=/admin` in host mode.
  - The `/admin` landing, the central-host gap, and the sender.
- **§ Logs**
  - The members a line may hold, and the `call` and `mail` line shapes.
  - The mail kinds per function, and what is never logged.
  - The `[api-keys]` line and `identity-callback`'s error lines, which are not JSON.
  - The local `<timestamp> [Error] {…}` form, read from the first `{`.
  - A link to the operations section.
- **Log quotes.** The deployment-checks table and its paragraphs quote the JSON lines as written:
  - `{"fn":"account-access","msg":"the project origin is not admitted by the auth redirect allowlist; no link issued","project":…}`;
  - contestant-admin's lines with `"fn":"contestant-admin"`;
  - the unset-`SITE_URL` line `the served project could not be decided; nothing served` with `code` and `variable`.

  The old `account-access: …` and `contestant-admin: …` prefix forms are gone (`git grep` finds none in `apps/docs`).
- **Link forms.** The recovery and address-confirmation links read `<origin>/<locale>/auth/confirm…`.
- **`send-email`.** A served project, else 400 `Invalid project_id`. `from` is accepted as written or as its bare address (270-05). It sends with the project's sender and Reply-To.
- **Tests.** The opt-in `edge-host-mode` project is named (270-08).

**Email page:** a "Sender and reply-to" section:
- From is `SMTP_FROM`'s bare address under `mail.senderName`, or `SMTP_FROM` as written when the project has no name.
- Reply-To is the explicit contact, else `MAIL_REPLY_TO`, else none, and never an opted-in admin.
- A failed settings read sends as for a project with neither.
- The hosted fallback is inert until a root passes `mail_reply_to`.
- The link bullets name the project's origin, and the SMTP table gains `MAIL_REPLY_TO`.

**Deployment guide, § Serving several projects:** three paragraphs:
- the functions follow `tenant_zone`, getting `PROJECT_RESOLUTION=host` and `ADMIN_ORIGIN=https://<central_host_label>.<tenant_zone>`, and `central_host_label` must equal the AWS root's;
- the order: a verified primary host before the Supabase apply;
- the default contact: `mail_reply_to` is passed by no root, set it to the static `admin.email`.

**Operations guide:**
- **"Per-project figures"** has three parts:
  - A Logs Explorer SQL query over `function_logs` counts `sent` mail lines per project per day. The JSON is parsed from the first `{`, and the same shape counts `call` lines.
  - A CloudWatch Logs Insights query groups the frontend's lines by `attributes.project` per day, with a client-error variant. It notes that browser console output is not a server line.
  - The relay's `openvaa.project` is the complementary source.

  The examples name only field names.
- The client-error table gains `attributes.project` (270-06).
- The function-secrets paragraph lists `PROJECT_RESOLUTION`, `ADMIN_ORIGIN` and `MAIL_REPLY_TO` and their inputs.

**Environment variables page:**
- The Edge Function `.env` paragraph lists the template's variables without the stale count of thirteen.
- The Edge Functions section describes `PROJECT_RESOLUTION`, `PUBLIC_PROJECT_ID` (single mode), `ADMIN_ORIGIN`, `SITE_URL` (every operation, both modes) and `MAIL_REPLY_TO`.
- The "no mail sets it on its messages yet" clause about `mail.senderName` is replaced.

**`apps/supabase/README.md`:** each mailing function's "Reads" list now names the mode variables and `MAIL_REPLY_TO`. A paragraph describes the two modes, `project_primary_host` (migration `00046`), the sender and the JSON log lines. The README keeps no per-migration list.

**Comments**
- `storedSettings.schema.ts` and `dynamicSettings.type.ts` say the display name is set on the From header of every account and bulk mail, with the deployment's one address.
- `mailedLink.ts:166` reads "A request with no project (the central host before a project is named) claims no invitations and reads no grants.", with no phase pointer.
- **Database skill:** a `project_primary_host(uuid) -> text` row beside `project_for_host`. It is SECURITY INVOKER and STABLE, answers the four NULL cases and a suspended project's host, and is executable by `service_role` only.

## Verification

- `yarn workspace @openvaa/docs build`: exit 0.
- `yarn workspace @openvaa/docs validate:links`: 0 findings in every category, anchors included. The new anchors are `#the-served-project`, `#logs`, `#sender-and-reply-to`, `#per-project-figures` and `#project-resolution`.
- `DENO_CERT=/root/.ccr/ca-bundle.crt yarn test:unit`: exit 0. Turbo ran 27/27 tasks, the tests workspace 628, and the infra tests 1079, including `hosted-settings-reference.test.ts` after the hosted-settings edit.
- `yarn lint:check`, which includes `yarn typecheck` and `typecheck:tests`: exit 0.
- `yarn format:check`: exit 0. The docs pages were formatted with the docs workspace's Prettier configuration.
- `yarn assert:comment-hygiene`: 0 violations.
- Acceptance greps:
  - `git grep -n "serves the deployment's one project\|account-access: SITE_URL" -- "apps/docs/src/routes/(content)"` prints nothing.
  - `git grep -n "yet set it on outgoing messages\|see phase 270 for the central host" -- apps packages` prints nothing.
- No E2E run: no served behaviour changed (docs and comments only). Delta 0.

## CLAUDE.md: handed back, not edited

The plan's Task 2 step 2 asks for two edits to `CLAUDE.md`. I did not make them: this executor's rules say no agent message authorises a change to `CLAUDE.md`. The exact text, for the main session or the operator to apply:

1. § Development Environment, the **Project scoping** paragraph. Replace the sentence "The `send-email` Edge Function reads the same variable under the same name; the local edge runtime resolves it from the **process environment** rather than from the root `.env`, so export it in the shell that starts the stack when you need that function locally." with:

   > The three mailing Edge Functions (`account-access`, `send-email`, `contestant-admin`) read the same variable under the same name in single mode, the local default; with `PROJECT_RESOLUTION=host` in their environment they serve every project with a verified primary host instead, each on its own origin, with Admin App links on `ADMIN_ORIGIN`. The local edge runtime resolves `PUBLIC_PROJECT_ID` from the **process environment** rather than from the root `.env`, so export it in the shell that starts the stack when you need those functions locally.

2. § Backend (Supabase), the **Edge Functions** bullet. Append:

   > ; every line the three mailing functions write is one JSON object, and every line of a served request carries its `project` (one `call` line per served request, one `mail` line per mail; never an address or a token)

## Deviations from Plan

### Pending operator review

1. **CLAUDE.md was not edited** (above). The text is ready to paste.
2. **Four docs pages beyond `files_modified`.** Each stated the single-project rule or the unsent display name as fact.
   - `configuration/app-settings` said `mail.senderName` is not on any mail yet.
   - `backend/authentication`'s controls table said the link origin is `SITE_URL`. It now names the mode rule and the tests `servedProject.test.ts` and `edge-host-mode`.
   - `contestant-app/login-and-password-reset` gave the recovery link as `<SITE_URL>/…`.
   - `deployment/hosted-settings`: the `PUBLIC_PROJECT_ID` and `SITE_URL` rows said "sent only when the root sets `public_project_id`", the stale row 270-07 recorded. They now say "always sent", because `public_project_id` is non-nullable.
3. **The Logs Explorer query is written against Supabase's documented `function_logs` source** (`timestamp`, `event_message`, BigQuery functions). It was not run against a hosted project: this session has no hosted access. It parses from the first `{` in case the hosted `event_message` carries a prefix as the local server's does. The CloudWatch query uses Logs Insights' JSON field discovery and was not run either. Both are worth checking on the first hosted look.
4. **One sentence of the Edge Functions page changed in Task 2's commit.** The data writer section said it adds "the deployment's `PUBLIC_PROJECT_ID`"; the writer has sent `this.projectId`, the request's project, since Phase 265.
5. **The orchestrator's instructions overrode the plan's execution constraints.** Each commit was pushed, and STATE and ROADMAP were updated by hand.

## Known Stubs

None.

## Threat Flags

None.
- **T-270-26:** the deployment guide states the order (a verified primary host before the apply).
- **T-270-27:** the example queries name field names only, never an id or an address.

## Self-Check: PASSED

- The four sections exist:
  - `grep -n "## The served project\|### Logs" edge-functions/+page.md`
  - `grep -n "## Per-project figures" operations/+page.md`
  - `grep -n "## Sender and reply-to" email/+page.md`
- Commits `7efff1994` and `8a10b2424` are on `origin/feat/multi-tenant-foundations`.
