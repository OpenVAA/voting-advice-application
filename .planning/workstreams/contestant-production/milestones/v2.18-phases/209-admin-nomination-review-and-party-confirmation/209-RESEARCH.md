# Phase 209: Admin Nomination Review and Party Confirmation - Research

**Researched:** 2026-12-04
**Domain:** Supabase (PL/pgSQL RPCs, RLS, triggers, deferred constraints, pgTAP), the `contestant-admin` Edge Function and its mail path, SvelteKit 2 / Svelte 5 Admin App and Contestant App screens, Playwright E2E projects
**Confidence:** HIGH for everything read from the tree (branch `feat/v2.18-contestant-production` at `dc5354825`); MEDIUM for the design recommendations, which are reasoned from the tree's own patterns and flagged where they interpret a locked decision.

No external library is added. Every claim about this codebase was read in this session from the files named. No E2E run, no pgTAP run and no database access were made (Docker is not running; `openvaa-stack-up` is available).

<user_constraints>
## User Constraints (from CONTEXT.md)

### Locked Decisions

Carried forward and not repeated: D-15/D-16 (version-guarded saves, refuse-and-show, no locks), D-17/D-44/D-45 (one audit row per admin action, never a value), D-18 (admin grant reaching the project; every write enforced in the database or a service-role route), D-01/D-02 (generic per-type contestant feature), D-31/D-39/D-47 (act-as reaches the nomination editor, bypasses the locks, and an admin holding `nomination.confirm` keeps a confirmed nomination confirmed). Decisions below are numbered on from Phase 208.1's.

**Scope change:** the operator folded name-change requests into this phase. ADMIN-08 is added to REQUIREMENTS.md and to Phase 209's requirements line in ROADMAP.md in the same commit as this file.

#### Resolving a requested parent (ADMIN-05)
- **D-48:** **Confirm means link or create.** For a requested name (`custom_data.requestedParentOrganization`), the admin either links the nomination to an existing parent nomination in the same election (a typo or an alias of a known party or alliance), or creates the party (or alliance) and its nomination from the requested name, which the admin may edit first, and links it. Either way the request key is cleared in the same transaction.
- **D-49:** **Reject means the nomination stands alone, unconfirmed.** The request key is cleared and the nomination keeps no parent and stays unconfirmed. Where the election's `nomination_shape` requires a parent (`validate_nomination_parent_required`), a plain reject is impossible, so the admin must link an existing parent instead. The UI offers only the actions the database will accept.
- **D-50:** **Resolving does not confirm.** Link, create or reject only clears the block. Confirming the contestant's nomination, and a newly created parent's nomination, is a separate step (D-58), so "confirmed" keeps one meaning.
- **D-51:** **Only holders of `nomination.confirm` resolve.** Project, account and global admins resolve and confirm. A project editor reaches the Pending tasks page and sees the queue read-only. This matches D-47: a project editor's edits unconfirm.

#### The Pending tasks queue
- **D-52:** **A new Admin App page, "Pending tasks"** (the final label is the UI spec's), beside Contestants in the Admin App navigation. It holds every queue kind of D-54.
- **D-53:** **Requested names are grouped by (election, normalised name).** One row reads, for example, "Uusi Puolue · Eduskuntavaalit 2027 · 7 candidates". One resolution applies to every nomination in the group, and the admin can deselect individual nominations before applying it. Normalisation (case, surrounding and repeated white space) is the researcher's to define. Other kinds are one row per item.
- **D-54:** **One queue, a kind column and a kind filter.** The kinds are:
  1. a requested party (a candidate's nomination);
  2. a requested alliance (an organization's nomination);
  3. a placeholder parent nomination created by a contestant (unconfirmed, `created_by` set; the rows the cap of ten counts);
  4. an unconfirmed nomination with no blocking request (D-58);
  5. a name-change request (D-63).
- **D-55:** **A placeholder parent nomination can be confirmed, merged or deleted.**
  - Confirm makes it a real, confirmed parent.
  - Merge repoints its child nominations to an existing parent nomination in the same election and deletes the placeholder.
  - Delete removes it. Its children then stand alone, unconfirmed, under the same parent-required rule as D-49: where a parent is required, delete is offered only as merge.
- **D-64:** **The queue reuses the existing table component** (operator addition, 2026-12-04). The Phase 208 list's `ContestantTable` (`apps/frontend/src/lib/admin/contestants/components/ContestantTable.svelte`, with its column model in `columns.ts`) is generalised into one admin table that both lists render: typed column definitions, caption, and optional row selection. The contestant list keeps its output and passes its tests unchanged. The queue does not get a second table implementation.
- **D-65:** **Multi-select and bulk actions in the queue** (operator addition, 2026-12-04).
  - Each row has a checkbox, and the header has a select-all for the page.
  - A bulk action bar names the selection count and offers at least **Accept** and **Reject**.
  - What accept and reject mean depends on the kind:

    | Kind | Accept | Reject |
    |------|--------|--------|
    | Requested party or alliance (a group) | link to the existing parent whose name matches exactly in that election, otherwise create it from the requested name (D-48) | stand alone, unconfirmed (D-49) |
    | Placeholder parent | confirm | delete (D-55) |
    | Unconfirmed nomination | confirm | unconfirm (no-op) |
    | Name change | approve | reject (D-63) |

  - A bulk reject takes one optional reason for every row in it (D-62).
  - Actions that need a choice, such as linking to a differently named parent, editing the created name or merging, stay single-row actions.
  - Each row's action is atomic on its own. A bulk action applies to the rows it can, and the bar says how many it applies to before the admin confirms. Afterwards it reports per row what succeeded and what was refused, with the reason: parent required (D-49), version conflict (D-60), no permission (D-51).
  - Bulk actions are offered only to holders of `nomination.confirm`. Each affected row gets its own audit row and its own mail, per D-61.
  - The kind-4 bulk confirm of D-58 is this mechanism, not a separate one.

#### Correcting nominations (ADMIN-06)
- **D-56:** **A Nominations panel on the admin contestant page and act-as for editing.** The Phase 208 contestant page gains a panel listing the contestant's nominations: election, constituency, parent and its status (requested, placeholder, linked), symbol, and confirmed. "Edit nominations" opens act-as's nomination editor (208.1), so there is no second nomination editor.
- **D-57:** **The symbol is edited inline in the panel**, version-guarded and audit-logged. Contestants keep editing their own symbol as today. An admin's edit keeps a confirmed nomination confirmed (D-47), and a contestant's edit unconfirms it, so the admin reviews it again.
- **D-58:** **Confirming, one at a time and in bulk.**
  - Each nomination in the panel has confirm and unconfirm, behind a dialog that says what voters will see, as D-14 does for the entity.
  - The panel has "Confirm all" for one contestant.
  - The queue's kind 4 lists unconfirmed nominations that have no blocking request, with multi-select confirm.
  - The database refuses a confirm while a request is pending (`enforce_nomination_confirmation` rule 1), so these are never offered for a blocked row.
- **D-59:** **The lock bypass stays act-as's (D-39).** The panel's own writes (confirm, symbol) are admin writes and do not depend on `access.contestantEditing`.
- **D-60:** **Conflicts follow D-15/D-16 as they stand.** No realtime notice. Every panel and queue write carries the row versions it was built on, and a write over a newer row is refused and shown. Success criterion 2 is proved by E2E: an admin's panel confirm or symbol edit, and a queue resolution, each followed by a save from a contestant editor opened before the change, which is refused and shows the admin's version.

#### Telling the contestant
- **D-61:** **The outcome shows in the app and is mailed.** The nominations view (for parent requests) and the profile (for name changes) show the outcome. A short notice mail goes to the contestant's editors in their preferred locale and the instance's brand, through Phase 203's mail path. Whether one mail covers a group resolution or each nomination is the planner's call; a contestant gets one mail per resolved request, never one per nomination.
- **D-62:** **A rejection may carry a reason, and leaves a dismissible notice.**
  - The admin may type a reason; it is optional.
  - The reason appears in the mail and in an in-app notice on the nomination (or the profile) that says the request was not accepted.
  - The notice stays until the contestant dismisses it or changes the field.
  - The reason is stored with the notice. It is not written to the audit log, whose rows carry no values (D-44).

#### Name-change requests (ADMIN-08, operator addition)
- **D-63:** **Every contestant type can ask for a name change** from the profile, where names are read-only (D-34).
  - A candidate asks for a first and last name; a party asks for its name per locale and its short name.
  - The request is stored as pending, the profile shows it as pending, and the queue shows it as kind 5.
  - Approve writes the name through the admin path of D-13 (version-guarded, audit-logged) and clears the request.
  - Reject clears it, with D-62's reason and notice.
  - Both outcomes are mailed (D-61).
  - One pending request per entity; a new request replaces the old one.
  - It is generic per type, as D-01 is, so alliances and factions can slot in.

### Claude's Discretion
- Where pending name-change requests and the rejection notices are stored: a new table, or entity and nomination `custom_data`. They must be readable by the entity's editors and by admins, and writable as D-51 and D-63 say, enforced in the database.
- The admin can edit the created party's name before saving (D-48). What other fields that party gets when it is created (short name, colour, all locales) is left to research and the UI spec.
- The queue's paging, its sort and the badge or count in the navigation, following the Phase 208 list (server-side, URL-held state, 50 rows).
- Whether a group resolution (D-53) is one database call or several, as long as it is all-or-nothing and writes one audit row per affected nomination.

### Deferred Ideas (OUT OF SCOPE)
- A realtime notice to an open contestant editor when an admin changes its nominations (Supabase Realtime). Declined for this phase; D-60 relies on refuse-and-show.
- Bulk confirm from row checkboxes on the Phase 208 contestant list. Declined in favour of the queue's kind 4 (D-58).

#### Reviewed Todos (not folded)
- `2026-11-28-contestant-preview-with-nomination.md` (GitHub #819, rendering the preview within a nomination): a Contestant App preview feature, not admin review. It stays with its own `resolves_phase`.
- `2026-10-06-172-admin-confirm-requires-editor-acceptance.md` (TOU-F01): it concerns the entity's confirmation and the terms of use, not nomination confirmation. It stays open, as Phase 208 left it.
</user_constraints>

<phase_requirements>
## Phase Requirements

| ID | Description | Research Support |
|----|-------------|------------------|
| ADMIN-05 | An administrator can review and confirm or reject the parent parties candidates requested for their nominations | § Pattern 1 (queue read RPC over the five kinds, grouping key), § Pattern 2 (per-row-atomic action RPC: link / create / reject / confirm / merge / delete, deferred-constraint handling), § Pattern 4 (outcome storage and contestant display), § Pattern 5 (notice mail via `contestant-admin`), § Pattern 6 (generic `AdminTable` with selection) |
| ADMIN-06 | An administrator can view and correct a candidate's nominations in the Admin App | § Pattern 3 (Nominations panel on the 208 contestant page over `admin_get_entity_nominations` plus admin-only parent-status keys; inline symbol and confirm through the same action RPC; "Edit nominations" = act-as link); conflict proof relies on 201's `p_expected_versions`/OV003 (§ Conflict mechanics) |
| ADMIN-08 | A contestant (any type) can request a change to their name from the profile; an administrator approves or rejects it from the Pending tasks queue; the contestant sees and is mailed the outcome | § Pattern 4 (`public.contestant_requests` table, editor-only request RPC, read RPCs for editor and admin), § Pattern 2 (approve through `admin_update_entity`'s guarded write path, reject with reason), § Pattern 5 (mail), profile integration in § Pattern 7 |
</phase_requirements>

## Project Constraints (from CLAUDE.md)

- **E2E hard rule:** a failing, flaky or "did not run" E2E test blocks the plan; no known-flaky exemptions. A void run (wrapper exit 8, `VOID-host-suspend.txt`) is not evidence: re-run under a new `--run-dir`.
- **Targeted runs inside the phase, one full run at the end (operator ruling 2026-11-09):** plans make no full run. Each new or rewritten test is seen red first, then green. After its last code commit, a plan makes one targeted green run per affected project (`tests/scripts/e2e-run.sh --run-dir tests/e2e-runs/<name> --no-db-reset --no-watch --project <p>`, one `--project` per run because the wrapper keeps only the last). Each plan records project test-count deltas and title pins against the last full run, which is **`tests/e2e-runs/208.1-full`, 926/926** (208.1-VERIFICATION.md). The phase's final plan makes the one full run and judges it against 926 plus the summed deltas.
- **This box:** Docker is not started at boot; run `openvaa-stack-up` (under the E2E lock) before `yarn db:*`, pgTAP or E2E. `E2E_SLOW_HOST=1` is set (3 workers, 180 s per test, full run ~42-45 min). Lock convention (STATE.md): `flock -o "$HOME/.openvaa-e2e-v2.lock" bash -c '…'`.
- **A phase that adds a migration** must reset the database (or check `supabase_migrations.schema_migrations`) before pgTAP and before its closing full run (Phase 198 lesson).
- **Comment hygiene:** no historical narrative, no `.planning/` paths, `D-NN` ids or plan numbers in comments under `apps/`, `packages/`, `tests/`, `infra/`; `yarn assert:comment-hygiene`.
- **Context destructuring rule (Svelte 5):** never destructure a reactive accessor (`selectedEntity`, `actAs`, `locale`, `answersLocked`, …) and never alias `dataRoot` through `$derived`; read `ctx.X` in the tracking scope.
- **Schema changes:** edit `apps/supabase/supabase/schema/`, append migration **`00021_…`** (last is `00020_admin_act_as.sql`) with the WHAT IT ADDS / CHANGES / LEAVES header, add its line and sha256 to `apps/supabase/supabase/migrations.manifest.json`; then `yarn db:types`, `yarn db:lint:sql`, `yarn check:schema-equivalence`. A `RETURNS TABLE` RPC needs rows in `packages/supabase-types/RPC-NULLABILITY.md` (`yarn assert:rpc-nullability`). Commits with database changes carry `[db]`.
- **Project scoping:** every new RPC the frontend calls is declared in `scripts/assert-project-scoped-queries.mjs` (`requires p_project_id` or a `scoped-by-identity: …` disposition).
- **Localization:** every user-facing string in all seven catalogues `apps/frontend/messages/{en,fi,sv,da,et,fr,lb}/`; then `yarn workspace @openvaa/frontend generate:translation-key-type`. Mail sentences in all seven locales of `SIGN_IN_MAIL_LOCALES`. No hard-coded default locale (checklist).
- **WCAG 2.1 AA:** every new screen state has light and dark axe scans (`declareLightAndDarkScans`); keyboard and screen-reader usable.
- **TypeScript strictly**, TSDoc on exports, Svelte components per the components skill (`.type.ts` props, `concatClass`, `@component` doc, `index.ts` barrel).
- **Code review checklist** (`.agents/code-review-checklist.md`): RLS on new tables, `(SELECT auth.uid())` form, `TO authenticated`, definer `search_path = ''`, B-tree indexes on `project_id` and FKs, trigger naming, pgTAP BEGIN/ROLLBACK with `create_test_data()`, `throws_ok`/`lives_ok` patterns; Edge Functions decide authority through `callerMayOnProject` before any service-role client; fixtures under ~150 effective lines, single-spec steps stay in the spec; no exact counts that grow with the codebase.

## Summary

The database already holds every primitive this phase needs; what is missing is an admin write surface over nominations, a store for name requests and outcome notices, a queue read, and the screens. The resolution rules are enforced by existing triggers and must be worked *with*, not around:

- `enforce_nomination_confirmation` rule 1 refuses any confirm while `nomination_requests_parent(custom_data)` holds (so a resolution must clear the key before or in the same statement as any confirm); rule 2 forces `confirmed := false` on any UPDATE by an `authenticated` caller without `nomination.confirm`.
- `validate_nomination` requires a parent nomination at the **same election, constituency and round**.
- `validate_nomination_parent_required` is a **deferred** constraint trigger for candidates in `organization_list` elections.
- Every UPDATE bumps `nominations.updated_at` (`set_updated_at`).

That last point is what makes success criterion 2 free on the contestant side. Phase 201's `set_entity_nominations` compares the editor's `p_expected_versions` with the stored `updated_at` and refuses with OV003, and the editor rebuilds and shows the stored state. Phase 208's `update_entity_properties` does the same for names with OV007. Any admin write that UPDATEs the nomination row, or the entity row for a name approval, therefore makes the open editor's next save refuse and show the admin's version (`concurrent.spec.ts`, `version-guard.spec.ts` prove the mechanism).

Authority needs care. `nomination.confirm` is held by project, account and global admins and **not** by the project editor (`301-auth-functions.sql`: "ProjEditor: ProjAdmin minus … nomination.confirm"). The project editor does hold `project.edit_nominations` and `project.edit_entities`, so RLS alone would let them relink or rename. Every resolution RPC must therefore check `user_can('project', p, 'nomination.confirm')` explicitly in its body (D-51), not rely on the policies. The Admin App's protected layout admits the project editor (`ADMIN_GRANTS` includes `{scope:'project', role:'editor'}`), so the queue page reads for them and offers no action.

Store name requests and outcome notices in **a new table, not `custom_data`**. `anon_select_nominations` exposes whole confirmed nomination rows, `custom_data` included, so a rejection reason there would become public once the nomination is confirmed. A contestant dismissing a notice stored in nomination `custom_data` would be an edit that unconfirms the nomination (rule 2). Writing the entity's `custom_data` would bump the entity version and refuse the contestant's own next profile save.

Send the mails from the `contestant-admin` Edge Function as an "outbox" operation. It mails only notices the database has recorded and not yet mailed, rendered from new seven-locale templates beside `renderAddressChangeNotice` in `_shared/mailTemplates.ts`, to the entity's editors in their stored `preferred_locale`. This is the Phase 203/208 path.

**Primary recommendation:** Add migration `00021`, which carries four things:

- A `public.contestant_requests` table: name requests and outcome notices, one row per nomination outcome with a `batch_id`, with SELECT policies only, every write through RPCs.
- One per-row-atomic admin action RPC: a PL/pgSQL `BEGIN … EXCEPTION` sub-block per row, with `SET CONSTRAINTS validate_nomination_parent_required IMMEDIATE; … DEFERRED;` inside each block. It covers link, create, reject, confirm, unconfirm, symbol, merge, delete, approve and reject-name, gated on `nomination.confirm`, guarded by the row versions and writing one audit row per affected row.
- A paged queue read RPC.
- Editor and admin notice reads.

Build the Admin App on a generic `AdminTable` extracted from `ContestantTable`. Mail through a new `contestant-admin` `notify` operation. Cover it with pgTAP file `71-…` and a new base-leaf E2E project `admin-nomination-review` in `PERM_CHAIN_ANCHOR`.

## Architectural Responsibility Map

| Capability | Primary Tier | Secondary Tier | Rationale |
|------------|-------------|----------------|-----------|
| Who may resolve / confirm (D-51) | Database (RPC body `user_can … 'nomination.confirm'`) | Frontend server (hides actions via `adminWriter.callerMayOnProject('nomination.confirm')`) | Project editors pass RLS for nomination writes; only an explicit check enforces D-51 |
| Link / create / reject / merge / delete / confirm / symbol | Database (one definer/invoker RPC, per-row sub-transactions) | Frontend server (form actions map per-row outcomes) | Triggers (`enforce_nomination_confirmation`, `validate_nomination`, deferred parent-required) are the rules; the write must be one transaction per row |
| Version guard (D-60) | Database (`updated_at = expected` in every UPDATE/DELETE, OV007 on mismatch) | Browser (carries versions as exact PostgREST strings) | 208-05: versions are compared as stored strings; JS `Date` loses microseconds |
| Audit (D-17/D-44) | Database (`private.audit_record` in the same transaction) | — | Append-only; actor is `auth.uid()` |
| Name-change request creation | Database (editor-only RPC, `caller_entity_ids` gate) | Browser (profile dialog) | Must be enforced in the DB (Claude's discretion text) |
| Outcome notices, reasons, dismissal | Database (`contestant_requests`, SELECT policies, write RPCs) | Browser (nominations page, profile) | Reasons must never reach anon; dismissal must not unconfirm anything |
| Notice mail (D-61) | Edge Function `contestant-admin` (`notify` op, service role, outbox claim) | Frontend server (calls it after the RPC returned the batch) | Mails need `auth.users` addresses and `preferred_locale`; only the service role reads them |
| Queue read, grouping, paging (D-53, 50 rows) | Database (one RPC, `project.edit_entities` gate) | Frontend server (URL-held state, `+page.server.ts` load) | Same pattern as `admin_contestant_page`, but needs no `auth.users`, so it can be an authenticated RPC |
| Queue table, selection, bulk bar | Browser (generic `AdminTable` with selection, Svelte 5) | — | D-64: one table implementation |
| Panel on contestant page | Frontend server (load + form actions) | Database (`admin_get_entity_nominations` + admin keys) | Extends the 208 page; "Edit nominations" is the act-as link |

## Standard Stack

### Core (all already in the tree; nothing to install)
| Component | Location | Purpose | Why Standard |
|-----------|----------|---------|--------------|
| PostgreSQL 17 PL/pgSQL RPCs | `apps/supabase/supabase/schema/5xx-*.sql` | Admin writes, queue read | Every admin write in 208/208.1 is an RPC with in-body grant checks |
| `private.audit_record` | `schema/507-admin-contestant-rpcs.sql:28` | One audit row per action, same tx | D-17; actor = `auth.uid()`, refuses non-admins |
| `private.parent_nomination_resolved` | `schema/503-entity-rpcs.sql` | Find-or-create a parent's nomination at one contest (SECURITY INVOKER) | Already used by `set_entity_nominations` and `create_invitations`; it makes "link" work across constituencies |
| `private.nomination_parent_target` | `schema/503-entity-rpcs.sql` | Clears/sets `requestedParentOrganization` while keeping other custom keys | Single statement of the custom-data merge rule |
| `private.nominations_listed_under` | migration `00002` / `503` | Does a nomination have children? | Needed before deleting a placeholder |
| `contestant-admin` Edge Function | `apps/supabase/supabase/functions/contestant-admin/` | Service-role path, gate → `callerMayOnProject` → deployment project → service client | The 208 privileged route; already mails notices |
| `_shared/mailTemplates.ts` | `functions/_shared/mailTemplates.ts` | Seven-locale templates, `resolveMailLocale`, `parseMailSettings`, `escapeHtml` | Phase 203/208 path (app name override, `lang` wrapper) |
| SvelteKit form actions + `requireAdminAction` | `routes/admin/(protected)/contestants/[…]/+page.server.ts`, `lib/server/admin/requireAdminAction.ts` | Admin form posts, gate before `formData()` | 208 pattern, 10/10 actions gated |
| `SupabaseAdminWriter` | `lib/api/adapters/supabase/adminWriter/supabaseAdminWriter.ts` | RPC calls, SQLSTATE → outcome mapping (`ADMIN_RPC_CODES`) | One writer for admin pages |
| Playwright + axe | `tests/playwright.config.ts`, `tests/tests/utils/themedAxeScans.ts` | E2E + light/dark scans | Project convention |
| pgTAP | `apps/supabase/supabase/tests/database/` | DB rule tests | Next free prefix **71** |

### Alternatives Considered
| Instead of | Could Use | Tradeoff |
|------------|-----------|----------|
| New `contestant_requests` table | Entity/nomination `custom_data` | Rejected. Confirmed nomination rows (custom_data included) are anon-readable, so a reason would go public. A contestant's dismissal is an UPDATE that unconfirms the nomination (rule 2). An entity `custom_data` write bumps the entity version, so the contestant's next profile save is refused OV007. `set_entity_nominations` merges `custom_data` and would carry the notice through moves. |
| Mail from `contestant-admin` `notify` | `send-email` function | `send-email` takes admin-authored templates for arbitrary user ids. It is a bulk mail tool, not an outcome notice, and has no outbox guard. `contestant-admin` already renders a fixed, brand-aware, seven-locale notice (`renderAddressChangeNotice`). |
| Queue read as authenticated RPC | Through `contestant-admin` (service role) like `admin_contestant_page` | The queue needs no `auth.users` data. An authenticated definer RPC with a `project.edit_entities` gate is simpler and keeps the Edge Function surface small. |
| One batched action RPC with per-row sub-blocks | Many single-purpose RPCs called in a loop from the server | A loop makes N round trips and N transactions; per-row atomicity is the same either way, but one RPC states the rules once and returns per-row outcomes. Single-purpose RPCs are acceptable if the planner prefers smaller plans. |

**Installation:** none.

## Package Legitimacy Audit

No external package is installed by this phase. Everything used is already in the tree (`npm:@supabase/supabase-js@2.119.2` and `npm:nodemailer@10.6.1` in the Edge Functions, zod in app-shared, Playwright in `tests/`).

| Package | Registry | Age | Downloads | Source Repo | slopcheck | Disposition |
|---------|----------|-----|-----------|-------------|-----------|-------------|
| (none) | — | — | — | — | — | — |

**Packages removed due to slopcheck [SLOP] verdict:** none
**Packages flagged as suspicious [SUS]:** none

## Architecture Patterns

### System Architecture Diagram

```
                       ┌──────────────── Admin App (browser) ────────────────┐
                       │ Pending tasks page        Contestant page (208)     │
                       │  AdminTable + selection    + Nominations panel      │
                       │  bulk bar / row dialogs    inline symbol / confirm  │
                       └──────────┬───────────────────────────┬──────────────┘
                     GET ?kind&election&q&page          form POST (versions as strings)
                                  │                           │
                       ┌──────────▼───────────────────────────▼──────────────┐
                       │ SvelteKit server: protected layout (ADMIN_GRANTS)    │
                       │  load → admin_pending_tasks(p_project_id, …)        │
                       │  actions: requireAdminAction → adminWriter.rpc(...)  │
                       └──────────┬───────────────────────────┬──────────────┘
                                  │ (1) RPC as the admin       │ (2) after (1) returned a batch_id
                                  ▼                            ▼
    ┌──────────────── Postgres (one tx per call) ─────────┐  ┌──── contestant-admin (Edge) ────┐
    │ admin_nomination_actions(p_project_id, p_actions)   │  │ gate: token → user_can          │
    │  gate: user_can(project, nomination.confirm)        │  │  (project.edit_entities)        │
    │  FOR each row: BEGIN                                │  │ op 'notify' {batch_id}          │
    │    version check (OV007) ─► UPDATE/INSERT/DELETE    │  │  service RPC: claim unmailed     │
    │    triggers: enforce_nomination_confirmation,       │  │  notices of the batch, editors'  │
    │      validate_nomination, set_updated_at            │  │  addresses + preferred_locale    │
    │    SET CONSTRAINTS parent_required IMMEDIATE/DEFERRED│  │  render 7-locale notice, send    │
    │    INSERT contestant_requests (outcome, reason,     │  └─────────────────────────────────┘
    │      batch_id)  +  private.audit_record per row     │
    │  EXCEPTION → per-row refusal code, sub-tx rolled back│
    │  RETURN per-row outcomes + batch_id                 │
    └───────────────┬─────────────────────────────────────┘
                    │ updated_at bumped on every written nomination / entity row
                    ▼
    Contestant App (open editor) ── next save ──► set_entity_nominations (OV003) / update_entity_properties (OV007)
        refused → editor rebuilds from stored state (201 / 208-07) → shows the admin's version
    Contestant App reads ── get_entity_notices(p_project_id, type, id) ──► nominations page notice / profile pending + notice
    Contestant profile ── request_entity_name_change(...) ──► contestant_requests (pending) ──► queue kind 5
```

### Recommended Project Structure (new and changed files)

```
apps/supabase/supabase/
├── schema/111-contestant-requests.sql         # new table, indexes, grants (after 110-admin-audit-log)
├── schema/302-rls.sql                          # SELECT policies for contestant_requests (they call user_can)
├── schema/509-admin-nomination-review-rpcs.sql # queue read, action RPC, name-request RPCs, notice reads
├── schema/508-…service-rpcs.sql (or 509)       # service-role notice claim for the mail
├── schema/110-admin-audit-log.sql              # action CHECK gains the new actions
├── schema/503-entity-rpcs.sql                  # admin_get_entity_nominations gains admin parent-status keys
├── migrations/00021_admin_nomination_review.sql
├── migrations.manifest.json
├── tests/database/71-admin-nomination-review.test.sql
├── tests/database/72-contestant-requests.test.sql (optional split)
├── tests/database/07-rpc-security.test.sql     # § 8c definer censuses gain the new public definer functions
└── functions/contestant-admin/{contract,operations,deps}.ts (+ tests), functions/_shared/mailTemplates.ts (+ test)

packages/app-shared/src/data/schemas/contestantAdminResult.schema.ts  # CONTESTANT_AUDIT_ACTIONS, new result schemas
packages/supabase-types/                       # yarn db:types

apps/frontend/src/
├── lib/admin/components/table/AdminTable.svelte (+ .type.ts, test, index.ts)   # generalised from ContestantTable
├── lib/admin/contestants/components/ContestantTable.svelte     # becomes a thin wrapper over AdminTable (same output)
├── lib/admin/pendingTasks/{queueQuery.ts, columns.ts, labels.ts, components/*}
├── lib/admin/contestants/components/NominationsPanel.svelte
├── lib/admin/contestants/labels.ts             # HISTORY_ACTION_KEYS for the new actions
├── lib/api/adapters/supabase/adminWriter/supabaseAdminWriter.ts  # queue, actions, notify, nominations read
├── lib/api/adapters/supabase/dataWriter/supabaseDataWriter.ts    # requestNameChange, getNotices, dismissNotice
├── lib/routes/route.ts                         # ROUTE.AdminAppPendingTasks
├── lib/dynamic-components/navigation/admin/AdminNav.svelte, routes/admin/(protected)/+page.svelte  # entry points
├── routes/admin/(protected)/pending-tasks/{+page.server.ts,+page.svelte}
├── routes/admin/(protected)/contestants/[…]/{+page.server.ts,+page.svelte}  # panel load + actions
├── routes/contestant/(protected)/[…]/(nominated)/profile/+page.svelte      # request action, pending, notice
└── routes/contestant/(protected)/[…]/nominations/+page.svelte               # outcome notice per nomination

apps/frontend/messages/{7 locales}/adminApp.pendingTasks.json, adminApp.contestants.json, contestantApp.*.json

tests/
├── playwright.config.ts                        # project admin-nomination-review (base leaf, PERM_CHAIN_ANCHOR)
├── tests/specs/admin/admin-nomination-review.spec.ts
├── tests/fixtures/admin/adminPendingTasks.fixture.ts (< ~150 lines)
└── tests/utils/adminNominationReviewData.ts
packages/dev-seed/src/templates/e2e/base.ts     # reserved rows ca-admin-review-*, nominations with requestedParentOrganization
scripts/assert-project-scoped-queries.mjs       # dispositions of the new RPCs
```

### Pattern 1: The queue read (kinds 1-5, grouping, paging)

**What:** one `SECURITY DEFINER` RPC, `public.admin_pending_tasks(p_project_id uuid, p_kind text, p_election_id uuid, p_search text, p_offset int, p_limit int)`. It is gated with `COALESCE(user_can('project', p_project_id, 'project.edit_entities'), false)`, so the project editor reads the queue too (D-51) and every other caller gets NULL, never a raise. It returns `{ rows, total, may_resolve }`, where `may_resolve = user_can(…'nomination.confirm')`. Clamp `p_limit` to 1..50, as `admin_contestant_page` does; never read the page size from the request.

**Kinds, as SQL predicates over `public.nominations n` of the project:**
1. requested party: `n.candidate_id IS NOT NULL AND public.nomination_requests_parent(n.custom_data)`; grouped.
2. requested alliance: `n.organization_id IS NOT NULL AND public.nomination_requests_parent(n.custom_data)`; grouped.
3. placeholder parent: `(n.organization_id IS NOT NULL OR n.alliance_id IS NOT NULL) AND NOT n.confirmed AND n.created_by IS NOT NULL`. This is exactly the population `private.caller_unconfirmed_originated_count` counts.
4. unconfirmed with no blocking request: `NOT n.confirmed AND NOT public.nomination_requests_parent(n.custom_data)` and not kind 3.
5. name request: `contestant_requests` rows with `kind = 'name' AND status = 'pending'`.

Restrict kinds 1-4 to rows where `private.nomination_writable(n, e, entity_type)` holds (the current round, an admitted shape). Otherwise a past round's nominations flood kind 4.

**Grouping key (D-53), one IMMUTABLE SQL function used by the queue and by the action RPC:**

```sql
-- private.requested_name_key: the form two requested names are compared in
CREATE OR REPLACE FUNCTION private.requested_name_key (p_name text) RETURNS text
LANGUAGE sql IMMUTABLE SET search_path = '' AS $$
  SELECT NULLIF(lower(regexp_replace(
           regexp_replace(normalize(p_name, NFKC), '^[[:space:]]+|[[:space:]]+$', '', 'g'),
           '[[:space:]]+', ' ', 'g')), '');
$$;
```

It applies Unicode NFKC so full-width and compatibility forms compare equal, trims leading and trailing white space of any kind, collapses every inner run of white space to one space, and lower-cases. A key of `''` or NULL is "no request", which matches `nomination_requests_parent`. Pin it in pgTAP: `'  Uusi   Puolue '` ≡ `'uusi puolue'` ≡ `'Uusi\tPuolue'`. `[ASSUMED]` `normalize(text, NFKC)` is available in PostgreSQL 13+ on a UTF8 database and usable in an IMMUTABLE SQL function. Verify with `SELECT provolatile FROM pg_proc WHERE proname = 'normalize'` during the plan's first task; if it is not immutable, drop NFKC (low value) rather than mark the wrapper wrongly.

**Group row shape:** `kind`, `election_id`, `election_name`, `requested_name` (the most common original spelling, or the first by `created_at`), `name_key`, `members: [{nomination_id, version, entity_type, entity_id, contestant_name, constituency_id, constituency_name}]`, `count`, `parent_required` (any member in an `organization_list` election), and `exact_match: {entity_id, name} | null | 'ambiguous'` (see Pitfall 3).

The group's own version is the member list's versions; the bulk action sends every selected member with its version.

**Paging and sort:** a `UNION ALL` over the five kinds, projected to one shape (`sort_at`, `kind`, `row`), `ORDER BY sort_at, kind, id` (oldest first: a support queue is worked FIFO), `count(*) OVER ()` for `total`, `OFFSET/LIMIT`. Filters: `p_kind` (one of the five or null), `p_election_id`, and `p_search` (`strpos` over requested name, contestant names and party names, case-folded, as 208's haystack does). URL holds `kind`, `election`, `q` and `page` (follow `lib/admin/contestants/listQuery.ts`: parse, clamp, serialize).

**Navigation count:** optional (discretion). If wanted, add `admin_pending_task_count(p_project_id)` and call it only from the queue page and the Admin home, **not** from the protected layout. The layout reads no URL and does not rerun between admin pages, so a count there goes stale after every resolution.

### Pattern 2: The admin action RPC (per-row atomic, versioned, audited)

**What:** `public.admin_nomination_actions(p_project_id uuid, p_actions jsonb) RETURNS jsonb`, `SECURITY INVOKER`. Every write then meets the nominations and entities policies, column grants and triggers exactly as a direct write would, as `admin_update_entity` does.

The first statement is the authority check:

```sql
IF NOT COALESCE(public.user_can('project', p_project_id, 'nomination.confirm'), false) THEN
  RAISE EXCEPTION 'admin_nomination_actions: the caller may not resolve in this project' USING ERRCODE = '42501';
END IF;
```

Then comes the shape check: an array of at most 1000 actions, each with at most 1000 members, checked before anything is read; malformed input raises 22023. That follows NOM-10's bounded-argument rule.

Each action is one queue row or one panel operation:

| `action` | Payload | Writes | Audit (one row per affected entity/nomination) |
|----------|---------|--------|-----------------|
| `link` | `members[{id,version}]`, `parent_entity_id` | for each member: `parent_nomination_resolved(...)` at the member's own contest (find or create the parent's nomination there), then `UPDATE … SET parent_nomination_id, custom_data = custom_data - 'requestedParentOrganization' WHERE id = … AND updated_at = version` | `nomination.parent` on the child's entity, fields = `[nomination id]` |
| `create` | `members`, `name` (localized object, admin-editable), optional `short_name`, `color` | `INSERT INTO organizations` (or `alliances` for kind 2) `RETURNING id`, then as `link` | `entity.create` on the new entity + `nomination.parent` per member |
| `reject` | `members`, `reason?` | refuse with **OV008** when any member's election has `parent_required` for its type; else `UPDATE … SET custom_data = custom_data - key WHERE … AND updated_at = version` | `nomination.parent` per member |
| `confirm` / `unconfirm` | `id`, `version` | `UPDATE … SET confirmed = true/false WHERE … AND updated_at = version` (rule 1 refuses a requested row) | `nomination.confirm` / `nomination.unconfirm` |
| `symbol` | `id`, `version`, `symbol` (trim, blank→NULL, ≤ 50 chars as `set_entity_nominations`) | `UPDATE … SET election_symbol` (an admin with `nomination.confirm` keeps `confirmed`, rule 3) | `nomination.symbol` |
| `merge` | placeholder `id`, `version`, `target_parent_id` (a nomination of another org/alliance **at the same contest**) | `UPDATE nominations SET parent_nomination_id = target WHERE parent_nomination_id = placeholder`, then `DELETE … WHERE id = placeholder AND updated_at = version` | `nomination.merge` on the placeholder's entity; `nomination.parent` per repointed child |
| `delete` | placeholder `id`, `version` | refuse with OV008 when any child is a candidate in a `parent_required` election; else `UPDATE children SET parent_nomination_id = NULL`, then `DELETE` placeholder | `nomination.delete` + `nomination.parent` per child |
| `approve-name` | `request_id`, `request_version`, `entity_version` | same guarded UPDATE as `admin_update_entity` (OV007 on the entity version), then mark the request approved | `entity.update` with the name columns (as `admin_update_entity` writes it) |
| `reject-name` | `request_id`, `request_version`, `reason?` | mark the request rejected with the reason | `name.reject` (fields `{}`) |

**Per-row atomicity.** Each action runs in its own PL/pgSQL `BEGIN … EXCEPTION WHEN OTHERS THEN … END` block. That is a sub-transaction, so a refused row rolls back its own writes and audit rows and the loop continues. Map `SQLSTATE` to a per-row outcome:

- `OV007` (changed) → `changed`
- `OV008` (parent required) → `parent-required`
- `42501` → `forbidden`
- `23505` (uniqueness key) → `duplicate`
- `P0002` → `not-found`
- anything else → `failed`

Return `{ batch_id, results: [{index, outcome, …}] }`.

> **The deferred constraint must fire inside the block.** `validate_nomination_parent_required` is `DEFERRABLE INITIALLY DEFERRED`: left alone it fires at COMMIT, after every block has returned "done", and aborts the whole call. Inside each block, after the writes, run `SET CONSTRAINTS public.validate_nomination_parent_required IMMEDIATE; SET CONSTRAINTS public.validate_nomination_parent_required DEFERRED;`, exactly as `set_entity_nominations` does (`503-entity-rpcs.sql`, "Raise the end-of-transaction parent rule inside this call"). The pre-check that raises OV008 gives the readable refusal; the constraint is the backstop.

**Version guard.** Read the row and compare `updated_at` with the sent version before writing; raise `OV007` on mismatch. Put `AND updated_at = <version>` on the UPDATE or DELETE itself, so a write committed between the read and the statement is caught too. A zero-row result on a row that is still readable with another version is `OV007`, and anything else is 42501 (the `private.entity_write_refused` / `nomination_change_raised` shape). Versions travel as the exact PostgREST `updated_at` strings (208-05).

**`link` across constituencies.** A group spans constituencies of one election, and `validate_nomination` requires the parent at the child's own election, constituency and round. So `link` takes a parent **entity** id and resolves the parent's nomination per member with `private.parent_nomination_resolved`; it does not take one parent nomination id. That function runs as the caller (INVOKER); the admin passes `admin_insert_nominations`, and the created row is unconfirmed with no symbol. Count `parents_created`; a created parent nomination then appears in kind 4 for its separate confirm (D-50).

**Confirm vs. resolve.** Never set `confirmed` in a `link`, `create` or `reject` statement (D-50). Clearing the key and confirming in one UPDATE would also work under rule 1, because NEW carries no key, but D-50 forbids it.

**Bulk Accept for groups (D-65).** It links to "the existing parent whose name matches exactly in that election, otherwise create it". The queue read precomputes `exact_match`, the bar shows how many rows accept will create versus link, and the action RPC re-checks at write time and refuses with `ambiguous` if the match changed. See Pitfall 3 for what "matches exactly" should mean.

**Audit actions.** Extend `admin_audit_log_action_check` in `110-admin-audit-log.sql` (DROP + ADD CONSTRAINT in the migration, as 00020 did) with: `nomination.confirm`, `nomination.unconfirm`, `nomination.symbol`, `nomination.parent`, `nomination.merge`, `nomination.delete`, `entity.create` and `name.reject`. Name approval reuses `entity.update`. A request is not an admin action, so it gets no audit row. Mirror every new action in `CONTESTANT_AUDIT_ACTIONS` (`packages/app-shared/src/data/schemas/contestantAdminResult.schema.ts`) and `HISTORY_ACTION_KEYS` (`lib/admin/contestants/labels.ts`), with seven-locale labels. `fields` carries nomination ids for nomination actions, as `nominations.write` does, and never a reason or a name.

`private.audit_record` requires `project.edit_entities`, which every `nomination.confirm` holder has. Audit rows land on the **nominee's** entity (the candidate for a child, the organization for a placeholder or a created party), so each contestant's History panel shows them.

### Pattern 3: The Nominations panel (ADMIN-06)

**Read.** Add `getContestantNominations(type, id)` to `SupabaseAdminWriter`, calling `admin_get_entity_nominations(p_project_id, p_entity_type, p_entity_id)` (exists; `project.edit_nominations` gate, so project editors read it too).

Add admin-only keys for the parent status: `parent.nomination_id`, `parent.nomination_confirmed`, and `parent.placeholder` (`NOT p.confirmed AND p.created_by IS NOT NULL`). Add them in the admin RPC, by wrapping or extending the private projection with a flag, **not** in the editor's `get_entity_nominations`. That function's projection is a documented allow-list ("Withheld: `created_by`, … every column of the parent's nomination"), pinned in pgTAP 42. The status the panel shows:

- **requested**: `custom_data.requestedParentOrganization`
- **placeholder**: `parent.placeholder`
- **linked**: everything else with a parent
- **none**: no parent

**Writes.** These are the panel form actions on `routes/admin/(protected)/contestants/[entityType=servedEntityType]/[entityId=uuid]/+page.server.ts`:

- `setNominationConfirmed`, behind a `ButtonWithConfirmation` dialog that says what voters will see (D-14 style);
- `saveNominationSymbol`, inline;
- `confirmAllNominations`.

Each opens with `requireAdminAction`, parses the version strings, and calls the same action RPC. "Confirm all" sends one `confirm` action per unconfirmed, unblocked nomination; each is atomic and refused rows are reported per row.

Hide confirm and symbol for a viewer without `nomination.confirm`, using `adminWriter.callerMayOnProject('nomination.confirm')` in the load. The RPC refuses anyway.

> Open question 4: should a project editor keep an inline symbol edit through a separate RPC gated on `project.edit_nominations`, which unconfirms (D-47)? D-51 is about resolving. The recommendation is to keep the panel's writes for `nomination.confirm` holders, matching D-65's "bulk actions offered only to holders".

**Edit nominations** is a plain link to the act-as nominations page: `getRoute.current({ route: 'ContestantNominations'…})` or the existing act-as entry with `/nominations` appended. Find the route key in `lib/routes/route.ts`. It is offered only where "Open in Contestant App" is (rendered only when the contestant was read).

After a `changed` refusal, follow 208's `fail(409, { type: 'changed', current })`: return the current nominations, so the panel re-renders with the new versions and the admin's second action does not write stale values back (208 CR-02).

### Pattern 4: `public.contestant_requests`: name requests and outcome notices

**Table (new schema file, e.g. `schema/111-contestant-requests.sql`):**

```sql
CREATE TABLE public.contestant_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id uuid NOT NULL REFERENCES public.projects (id) ON DELETE CASCADE,
  -- one entity FK, as public.nominations does, so factions and alliances slot in
  candidate_id uuid REFERENCES public.candidates (id) ON DELETE CASCADE,
  organization_id uuid REFERENCES public.organizations (id) ON DELETE CASCADE,
  faction_id uuid REFERENCES public.factions (id) ON DELETE CASCADE,
  alliance_id uuid REFERENCES public.alliances (id) ON DELETE CASCADE,
  entity_type public.entity_type NOT NULL GENERATED ALWAYS AS (…same CASE as nominations…) STORED,
  nomination_id uuid REFERENCES public.nominations (id) ON DELETE CASCADE,   -- parent outcomes only
  kind text NOT NULL CHECK (kind IN ('name', 'parent')),
  status text NOT NULL CHECK (status IN ('pending', 'approved', 'rejected')),
  requested jsonb NOT NULL,          -- name: {first_name,last_name} | {name:{…}, short_name:{…}}; parent: {name, outcome:'linked'|'created'|'rejected', parent_entity_id?}
  reason text CHECK (reason IS NULL OR char_length(reason) <= 1000),
  batch_id uuid,                     -- one admin call; the mail groups by (batch_id, entity)
  created_by uuid REFERENCES auth.users (id) ON DELETE SET NULL DEFAULT auth.uid(),
  decided_by uuid REFERENCES auth.users (id) ON DELETE SET NULL,
  decided_at timestamptz,
  dismissed_at timestamptz,
  mailed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (num_nonnulls(candidate_id, organization_id, faction_id, alliance_id) = 1),
  CHECK ((kind = 'parent') = (nomination_id IS NOT NULL)),
  CHECK ((status = 'pending') = (decided_at IS NULL)),
  CHECK (kind = 'name' OR status <> 'pending')
);
-- one pending name request per entity (D-63)
CREATE UNIQUE INDEX contestant_requests_one_pending_name ON public.contestant_requests
  (COALESCE(candidate_id, organization_id, faction_id, alliance_id)) WHERE kind = 'name' AND status = 'pending';
-- B-tree on project_id and every FK (checklist)
```

Add a `set_updated_at` trigger. `REVOKE ALL … FROM PUBLIC, anon, authenticated; GRANT SELECT … TO authenticated`. No write policy: every write goes through the RPCs below. This is the `admin_audit_log` precedent: state the deviation from the 5-policy pattern in the header comment, as `110-admin-audit-log.sql` does.

**SELECT policies (`302-rls.sql`):**

- `admin_select_contestant_requests`: `(SELECT user_can('project', project_id, 'project.edit_entities'))`.
- `entity_select_contestant_requests`: `(SELECT user_can('entity', COALESCE(…4 FKs…), 'nomination.read', entity_type))`, or the stricter editor-grant read `caller_entity_ids`, so a parent organization's editor does not learn its candidates' rejections through the child-nominee hop that `user_can` answers for `nomination.read`. **Recommend the editor-grant form**, the same reasoning `get_entity_nominations` documents.

No anon policy at all.

**RPCs:**

- `public.request_entity_name_change(p_project_id, p_entity_type, p_entity_id, p_names jsonb)`: definer. The gate is `p_entity_id IN (SELECT private.caller_entity_ids(p_project_id, p_entity_type))`, the entity's own editor only; an admin in act-as is refused, see Open question 2. Validate the shape per type:
  - candidate: `first_name` and `last_name` non-blank strings of at most 200 characters (the admin page's `MAX_NAME_LENGTH`);
  - organization: `name` passes `is_localized_string` and has an entry in the project default locale (`project_default_locale`), and `short_name` is optional.

  Then UPSERT-replace: delete or supersede the entity's pending request and insert the new one (D-63: "a new request replaces the old one"). Also set `dismissed_at` on the entity's undismissed decided name notice. Refuse with OV002 under `contestant_editing = 'locked'` (Open question 3). Return `{id, updated_at}`.
- `public.withdraw_entity_name_change(...)`: optional, not in D-63; omit unless the UI spec asks.
- `public.dismiss_contestant_notice(p_project_id, p_request_id)`: definer, entity editor only, sets `dismissed_at` on a decided row. It touches no entity or nomination row, so it bumps no version and unconfirms nothing.
- `public.get_entity_notices(p_project_id, p_entity_type, p_entity_id)` and `public.admin_get_entity_notices(…)`: one private projection, two gates, as 208.1 did for the three reads. It returns the pending name request (if any) and every undismissed decided row (name and parent outcomes) with `reason`. The nominations page joins parent notices by `nomination_id`; the profile shows the name rows. Act-as and the admin contestant page use the admin read.

**"Until … changes the field" (D-62):**

- A parent notice is dismissed by an `AFTER UPDATE OF parent_nomination_id, custom_data` trigger on `public.nominations`, `cleanup_contestant_parent_notice`. It sets `dismissed_at` on that nomination's undismissed parent rows, and only when `current_user = 'authenticated'` and the caller is not resolving. Simpler and safe: the resolution inserts its notice **after** it updates the nomination, so the trigger never dismisses the notice being created. Write that ordering into the RPC and pin it in pgTAP.
- A nomination delete, including a move (delete plus insert), cascades its notices away.
- A name notice is dismissed by a new request or by an admin rename. The contestant cannot change a confirmed name, so "changes the field" for names means a new request.

**Why not `custom_data`:** see § Standard Stack, Alternatives. Pin "anon reads nothing of `contestant_requests`" in pgTAP, and add the table to the anon-exposure census if `36-entity-identity.test.sql` counts tables with reason-like columns (check during planning).

### Pattern 5: The outcome mail (D-61)

**Order (the 208 address-change contract, `contestant-admin/operations.ts` header):** the database write commits first; then the mail is sent. A mail that fails is reported (`noticeFailed`) and the resolution stands.

**Operation:** add `notify` to `contestant-admin/contract.ts` (`{ op: 'notify', project_id, batch_id }`, snake_case wire, unknown keys refused as the contract does). The gate in `index.ts` already requires `project.edit_entities` on the project and pins the deployment project before the service client exists.

The operation calls a new **service-role-only** definer RPC, `public.admin_request_notice_claim(p_actor uuid, p_project_id uuid, p_batch_id uuid)`. It does three things atomically:

1. `UPDATE contestant_requests SET mailed_at = now() WHERE project_id = … AND batch_id = … AND decided_at IS NOT NULL AND mailed_at IS NULL RETURNING …`. That is the outbox claim: a notice is mailed at most once, and only a notice the database recorded.
2. Groups the claimed rows by entity: **one mail per contestant per batch**. A group resolution touching two nominations of the same candidate is one mail (D-61).
3. Returns, per entity, the editors' addresses and their `raw_user_meta_data->>'preferred_locale'`, filtered to well-formed locale codes as `resolve_email_variables` does. Placeholder addresses (`private.is_placeholder_email`) are nulled. The rows also carry the outcome, the requested name, the new parent's name and the reason.

Add the function to the § 8c service-role census of `07-rpc-security.test.sql`; it is revoked from anon and authenticated.

**Templates:** add `REQUEST_OUTCOME_NOTICE_MAIL_TEMPLATES` to `_shared/mailTemplates.ts`, a `Record<SignInMailLocale, …>` with sentences for:

- parent linked
- parent created
- parent rejected
- name approved
- name rejected
- the reason sentence (`{reason}`)
- the "contact the administrators" closing

Add `renderRequestOutcomeNotice({ locale, outcome, requested, parentName?, reason?, settings })`, modelled on `renderAddressChangeNotice`: the `{appName}` override per locale, the text part as written, the html part through `escapeHtml`, wrapped in `lang`. **The reason, the requested name and the party name are user-supplied: insert them only through the replacer function and escape them in html.** Use `resolveMailLocale(preferred_locale, settings.defaultLocale)` per recipient. Add no link, matching the address notice. The fi/sv wording joins Phase 206's native review (as 208's notice did).

**Caller:** the form action calls `adminWriter.notifyOutcome(batchId)` after the RPC returned a non-empty batch. A `notify` failure shows "resolved; the notice mail could not be sent" and never undoes the write. A batch with no recipient (a contestant without an account, or only an identity-provider placeholder address) is in-app only.

### Pattern 6: Generalising `ContestantTable` into `AdminTable` (D-64)

**What:** a Svelte 5 generic component, `<script lang="ts" generics="TRow">`. Generic components already exist in the tree: `lib/components/tabs/Tabs.svelte`, `lib/components/input/RadioGroup.svelte`, `EntityListWithControls.svelte`.

Props: `rows: ReadonlyArray<TRow>`, `rowId: (row: TRow) => string`, `columns: ReadonlyArray<AdminColumn<TRow>>`, `caption`, `regionLabel`, `testIdPrefix?`, and optional selection: `selected?: ReadonlySet<string>` (`$bindable`), `selectionLabel: (row) => string`, `selectAllLabel`.

`AdminColumn<TRow> = { id: string; header: string; rowHeader?: boolean; sticky?: boolean; cell: Snippet<[TRow]>; testId?: string }`.

It keeps every behaviour `ContestantTable` has:

- the focusable `role="region"` scroll container with its `svelte-warning: accepted` comment;
- `<caption>`;
- `scope="col"` headers;
- the sticky first column;
- the name cell rendered as `<th scope="row">`.

Selection adds:

- a first column of native `<input type="checkbox">` with `aria-label={selectionLabel(row)}`;
- a header checkbox whose `indeterminate` is set from an effect (no attribute exists for it) and whose label names "select all on this page".

`ContestantTable` becomes a wrapper that builds `AdminColumn<ContestantListRow>[]` from `contestantColumns(...)` and renders the same cells. The existing `ContestantTable.svelte.test.ts` (213 lines) and every `admin-contestants` E2E test must pass **unchanged**. Keep the existing `data-testid`s (`admin-contestants-scroll-region`, `admin-contestants-table`, `admin-contestants-row`, `admin-contestants-cell-*`, `admin-contestants-nomination-header`) emitted for the contestant list. That is D-64's acceptance test.

**Bulk action bar:** a separate component. It shows the selection count in a polite live region, and offers Accept and Reject (plus the optional reason textarea for reject). It states how many selected rows each action applies to before confirming, using `ButtonWithConfirmation` or a `Modal` with the counts. After the call it shows per-row results: a list keyed by row with the outcome text, focus moved to its heading. Selection lives in the page as a `SvelteSet` or `$state(new Set())` keyed by row id; clear it on navigation (the page reruns on URL change).

### Pattern 7: Contestant-side display

- **Nominations page** (`routes/contestant/(protected)/[…]/nominations/+page.svelte`): where the "Requested by you…" line is (`contestantApp.nominations.requestedParent`, about line 265), render the undismissed parent notice for that nomination:
  - accepted: "Your requested party was linked to X" or "added as X";
  - rejected: "was not accepted", plus the reason as **text** (never `@html`).

  Each has a Dismiss button calling `dismiss_contestant_notice`, then `invalidate(CONTESTANT_ENTITY_DEPENDENCY)` (199's refresh).
- **Profile** (`(nominated)/profile/+page.svelte`): when `currentNameState === 'locked-confirmed'`, show "Request a name change" beside the locked-name sentence; that sentence currently links to support mail and can stay. It opens a `Modal` with the type's identity fields (`descriptor.identityFields`, the same per-type descriptor the page uses), prefilled with the current names in every locale. Show a pending request read-only ("Requested: …, waiting for the administrators") and a decided notice with Dismiss.

  For `locked-answers` (unconfirmed, answers locked) the names are not editable either. Whether to offer a request there is Open question 3.

  Keep the request write out of the profile's Save flow: it touches no entity row, so the profile's version chain is unaffected.
- **Act-as:** shows the pending request and notices read-only, through the admin notice read. It offers no request action (Open question 2), consistent with D-34: "names … are edited only on the admin page".
- **Contestant data writer:** `requestNameChange`, `getNotices`, `dismissNotice` on `supabaseDataWriter.ts`, each with literal RPC names (the project-scoped guard reads them). Add the editor/admin read switch the way 208.1-04 added `asAdmin`.

### Anti-Patterns to Avoid

- **Linking by parent *nomination* id across a group:** it fails `validate_nomination` for every member at another constituency. Link by parent entity and resolve per contest (Pattern 2).
- **Relying on RLS for D-51:** the project editor passes `admin_update_nominations`, `admin_insert_organizations` and `admin_update_entity`. Check `nomination.confirm` explicitly.
- **Confirming in the resolution statement:** this breaks D-50. Rule 1 would also refuse it whenever the key is still present.
- **Leaving the deferred parent rule to COMMIT in a multi-row call:** one bad row aborts everything after every row reported success.
- **Storing reasons or notices in `custom_data`:** public once the nomination is confirmed; dismissal unconfirms; it bumps versions.
- **Sending the mail from SQL or before the commit:** the mail would precede a rollback. Mail after the RPC returns, from the outbox claim.
- **Selecting all and bulk-accepting in E2E without a filter:** the queue is project-wide and other specs' rows are in it (Pitfall 6).
- **A second table implementation for the queue (D-64), or changing `ContestantTable`'s DOM/test ids** (the 200-02 lesson: a shared component's DOM change runs the whole frontend unit suite).

## Don't Hand-Roll

| Problem | Don't Build | Use Instead | Why |
|---------|-------------|-------------|-----|
| Find-or-create a parent's nomination at a contest | New INSERT/SELECT logic | `private.parent_nomination_resolved` | Handles the project check (22023), invoker rights and the read-back of an unreadable row |
| Clearing the requested key while keeping other custom keys | `custom_data - 'requestedParentOrganization'` sprinkled around | `private.nomination_parent_target('none' / 'entity', …)` | One statement of the merge rule, shared with `set_entity_nominations` and `create_invitations` |
| "Does this placeholder have children" | Ad hoc SELECT under the caller's RLS | `private.nominations_listed_under(uuid[])` | Definer; the admin can read them anyway, but this is the existing single answer |
| Request-pending test | `custom_data ? 'requestedParentOrganization'` | `public.nomination_requests_parent(custom_data)` | Treats blank and non-string as no request, as the triggers do |
| Parent-required test | Reading `nomination_shape` strings | `public.nomination_shape_rule(e.nomination_shape, type) = 'parent_required'` | NULL-safe matrix; future shapes |
| Entity rename on approve | New UPDATE path | The guarded UPDATE body of `admin_update_entity` (call it from the action RPC as the same invoker, or share a private helper) | OV007, `enforce_entity_immutability`, audit `entity.update` all stated once |
| Mail locale and brand | New locale fallback | `resolveMailLocale`, `parseMailSettings`, `escapeHtml`, `readMailSettings` in `operations.ts` | Phase 203/208 rules (closed locale set, override bounds) |
| Admin action gating in SvelteKit | Inline session checks | `requireAdminAction(event)` first in every action | 401/403 split; the order is the property |
| Light/dark axe scans | Custom axe calls | `declareLightAndDarkScans` (`tests/tests/utils/themedAxeScans.ts`) | Wiring guard `assert:a11y-scan-wiring` |
| Mail reading in E2E | New Mailpit client | The utilities in `tests/tests/utils/mailedLink.ts` and the subject constants pattern (`ADDRESS_CHANGE_NOTICE_SUBJECT` in `adminContestantsData.ts`) | Existing, run-scoped |

**Key insight:** the rules this phase must respect (confirmation transition, contest consistency, parent-required, version bumps) are already triggers. A resolution RPC is mostly orchestration: read versions, call the existing helpers, force the deferred check inside a sub-block, audit, record the notice.

## Conflict mechanics (success criterion 2, D-60), verified from the code

| Admin write | Row bumped | Open contestant editor | Refusal | Existing proof of the mechanism |
|-------------|------------|------------------------|---------|----------------------------------|
| Panel confirm / unconfirm / symbol | the nomination | nominations editor (`set_entity_nominations` with `p_expected_versions`) | OV003 → `nominationsChanged` → `changed` outcome, rebuild with `appearedIdsOf` (`details/+page.svelte`) | `perm-contestant-nominations/concurrent.spec.ts` (3 tests, the admin write made by the test harness) |
| Queue link / create / reject on a candidate's requested nomination | the nomination | same | same OV003 | same |
| Placeholder merge / delete | each child nomination (parent changed) | each child's editor | same OV003 | same |
| Name approve | the entity row | profile editor (`update_entity_properties` with `p_expected_version`) | OV007 → `changed`, draft kept, entity reloaded (208-07) | `perm-candidate-editing/version-guard.spec.ts`, `admin-contestants` `act-as:` version test |

Because the mechanism is in place, the 209 E2E proves it **through the new admin UI**: the admin acts in the Admin App, and the contestant's editor, opened earlier in a second browser context, saves and is refused. Neither side needs new client code for the refusal; only the admin side is new.

## Runtime State Inventory

Not a rename or migration phase; the section is included only for the data the phase creates.

| Category | Items Found | Action Required |
|----------|-------------|------------------|
| Stored data | Existing `nominations.custom_data.requestedParentOrganization` rows in hosted projects (contestants may already have asked); existing placeholder rows (`created_by` set, unconfirmed) | None to migrate: the queue reads them as they are. Verified in `104-nominations.sql` and `011-validation-functions.sql` |
| Live service config | None. The Edge Function config is code (`contestant-admin` has no `config.toml` entry) | Function redeploy by the pipeline |
| OS-registered state | None | — |
| Secrets/env vars | None new: `notify` uses SMTP_* and `PUBLIC_PROJECT_ID`, which `contestant-admin` already requires | None |
| Build artifacts | `packages/supabase-types` must be regenerated (`yarn db:types`); `apps/frontend/src/lib/types/generated/translationKey.ts` must be regenerated | Regenerate in the plan that changes them |
| Hosted schema | Migration 00021 is not applied to staging or production by this phase | Phase 210 / operator applies it (as 208's 00013-00015 were deferred) |

## Common Pitfalls

### Pitfall 1: The deferred parent-required check escapes the per-row block
**What goes wrong:** a bulk reject in an `organization_list` election reports "done" for a row, then the whole call fails at COMMIT with 23514, and nothing is saved.
**Why it happens:** `validate_nomination_parent_required` is `DEFERRABLE INITIALLY DEFERRED`.
**How to avoid:** pre-check `nomination_shape_rule(...) = 'parent_required'` and raise OV008. Also run `SET CONSTRAINTS … IMMEDIATE; … DEFERRED;` inside each `BEGIN … EXCEPTION` block. Pin it in pgTAP: a two-row bulk where row 2 is parent-required leaves row 1 written and row 2 refused.
**Warning signs:** a pgTAP `lives_ok` on the call followed by a failure at the test's end, or an "all done" result with nothing in the table.

### Pitfall 2: The project editor resolves through RLS
**What goes wrong:** a project editor POSTs a link and it succeeds, because `admin_update_nominations` admits `project.edit_nominations`.
**How to avoid:** check `nomination.confirm` explicitly in the RPC. pgTAP: the project editor → 42501, the project admin → success, an account admin and a global admin → success, another project's admin → 42501, a candidate → 42501.

### Pitfall 3: "Matches exactly in that election" is ambiguous
**What goes wrong:** bulk Accept creates a duplicate "Uusi Puolue" organization while one already exists in the project with no nomination in that election, or links to the wrong one of two homonyms.
**Recommendation `[ASSUMED]` (interpretation of D-65, confirm with the operator or the UI spec):**
- match on `private.requested_name_key` against every locale of `organizations.name` and `short_name` (alliances for kind 2) **of the project**;
- prefer organizations that hold a nomination in that election;
- exactly one candidate → link; none → create; more than one → refuse the row as `ambiguous`, so the single-row dialog lets the admin choose.

The queue read shows the planned effect per row ("links to X" / "creates X" / "needs a choice"), so the bar can state the counts D-65 requires.

### Pitfall 4: A created party is invisible to voters forever
**What goes wrong:** the created organization is unconfirmed (the default). `anon_select_nominations` requires every linked entity confirmed (`private.nomination_entities_confirmed`). The candidate never appears even after both nominations are confirmed, and no queue kind lists an unconfirmed *entity*.
**Recommendation:** either create the organization `confirmed = true` (the admin vouches for the party they create, audited as `entity.create` and `entity.confirm`), or show the parent entity's confirmation in the queue and panel with a link to its 208 page. **Open question 1.**

### Pitfall 5: A link that would duplicate a nomination
**What goes wrong:** repointing a child under a parent where the same entity already holds a nomination at that contest violates `nominations_entity_parent_contest_key` (23505). This can happen with merge, or with a candidate who has two nominations at one contest.
**How to avoid:** map 23505 to a per-row `duplicate` refusal with a sentence. pgTAP the case.

### Pitfall 6: The queue is project-wide in E2E
**What goes wrong:** base-phase leaves run in parallel in the same project; the contestant journeys define nominations, possibly with "Other". A test that selects all on the page and accepts resolves another spec's rows, or counts them.
**How to avoid:**
- every queue test first filters (search with a spec-unique requested name, e.g. `E2E Review Party`, and/or the kind and election filters) and asserts only on its own rows;
- no assertion on the total;
- the new project sits in `PERM_CHAIN_ANCHOR`, so no perm setup REPLACEs settings or pre-clears `test-` rows under it.

### Pitfall 7: Confirming makes reserved rows public in a shared run
**What goes wrong:** confirming a nomination of a confirmed entity makes it anon-visible (project open, nomination confirmed, entities confirmed), and voter specs running beside it may see an extra candidate or party.
**How to avoid:**
- reserved entities stay unconfirmed whenever a test confirms their nominations;
- the name-change tests (which need a confirmed entity for `locked-confirmed`) keep that entity's nominations unconfirmed;
- a created party (if created confirmed, Pitfall 4) never gets its nomination confirmed in E2E;
- hooks restore every reserved row before the first test and after the last, as `admin-contestants` does.

### Pitfall 8: Version strings lose precision
**What goes wrong:** a version parsed into a JS `Date` and back loses microseconds, so every guarded write refuses as `changed`.
**How to avoid:** carry `updated_at` as the exact PostgREST string through hidden inputs (208-05's "versions travel as the exact PostgREST string").

### Pitfall 9: The notice trigger dismisses the notice being written
**What goes wrong:** the `AFTER UPDATE` cleanup trigger on nominations fires for the resolution's own UPDATE and dismisses the new notice.
**How to avoid:** in the RPC, UPDATE the nomination first and INSERT the notice after; pin it in pgTAP. Alternatively, scope the trigger to `current_user = 'authenticated' AND NOT user_can(…'nomination.confirm')`.

### Pitfall 10: The history shows raw action strings
**What goes wrong:** `historyActionKey` returns `undefined` for an unknown action, and `ContestantHistory` shows nothing or a raw string.
**How to avoid:** add every new action to `CONTESTANT_AUDIT_ACTIONS`, `HISTORY_ACTION_KEYS` and the seven catalogues in the same plan as the CHECK. `labels.test.ts` should assert key parity with `CONTESTANT_AUDIT_ACTIONS`.

### Pitfall 11: The census tests fail on new definer functions
**What goes wrong:** `07-rpc-security.test.sql` § 8c pins the exact list of public SECURITY DEFINER functions per role.
**How to avoid:** add each new public definer function to the right census string (authenticated: the queue read, `get_entity_notices`, `admin_get_entity_notices`, `request_entity_name_change`, `dismiss_contestant_notice`; service role: `admin_request_notice_claim`). If the action RPC is INVOKER it is not in the census. `60-function-hardening.test.sql` checks `search_path = ''` on every function.

### Pitfall 12: Mail locale for a group mail
**What goes wrong:** one mail per contestant, but an organization has several editors with different locales.
**How to avoid:** render per recipient with that recipient's `preferred_locale`; "one mail per contestant" means one mail per editor address per batch, not one mail per nomination.

## Code Examples

### Per-row sub-transaction with the deferred rule forced inside (PL/pgSQL)
```sql
-- Pattern source: set_entity_nominations (503-entity-rpcs.sql) for SET CONSTRAINTS; PL/pgSQL EXCEPTION blocks are sub-transactions.
FOR v_action, v_index IN SELECT a, o - 1 FROM jsonb_array_elements(p_actions) WITH ORDINALITY AS t (a, o) LOOP
  BEGIN
    -- … version check (OV007), writes, notice insert, private.audit_record(…) …
    SET CONSTRAINTS public.validate_nomination_parent_required IMMEDIATE;
    SET CONSTRAINTS public.validate_nomination_parent_required DEFERRED;
    v_results := v_results || jsonb_build_object('index', v_index, 'outcome', 'done');
  EXCEPTION WHEN OTHERS THEN
    v_results := v_results || jsonb_build_object('index', v_index, 'outcome',
      CASE SQLSTATE WHEN 'OV007' THEN 'changed' WHEN 'OV008' THEN 'parent-required'
                    WHEN '42501' THEN 'forbidden' WHEN '23505' THEN 'duplicate' ELSE 'failed' END);
  END;
END LOOP;
```
Do not catch 22023 shape errors per row: validate the whole argument before the loop and raise for the call, as `set_entity_nominations` does.

### Guarded nomination UPDATE (link one member)
```sql
SELECT r.nomination_id INTO v_parent
FROM private.parent_nomination_resolved(p_project_id, 'organization', v_parent_entity,
       v_election, v_constituency, v_round, 'admin_nomination_actions', format('p_actions[%s]', v_index)) AS r;

UPDATE public.nominations
SET parent_nomination_id = v_parent,
    custom_data = (private.nomination_parent_target('entity', NULL, custom_data, NULL)).custom_data
WHERE id = v_member_id
  AND updated_at = v_member_version::timestamptz;
IF NOT FOUND THEN
  -- re-read: newer version → OV007, otherwise 42501 (as private.entity_write_refused)
END IF;
PERFORM private.audit_record(p_project_id, 'candidate', v_candidate_id, 'nomination.parent', ARRAY[v_member_id::text]);
```

### Svelte 5 generic table with selection (shape)
```svelte
<!-- Pattern source: lib/components/tabs/Tabs.svelte uses generics="…" in this repo -->
<script lang="ts" generics="TRow">
  import type { AdminTableProps } from './AdminTable.type';
  let { rows, rowId, columns, caption, selected = $bindable(), selectionLabel, selectAllLabel, ...restProps }:
    AdminTableProps<TRow> = $props();
  let selectAll: HTMLInputElement | undefined = $state();
  const selectedOnPage = $derived(selected ? rows.filter((r) => selected!.has(rowId(r))).length : 0);
  $effect(() => {
    if (selectAll) selectAll.indeterminate = selectedOnPage > 0 && selectedOnPage < rows.length;
  });
</script>
```

### Mail render (modelled on `renderAddressChangeNotice`)
```ts
// Source: apps/supabase/supabase/functions/_shared/mailTemplates.ts
const fill = (sentence: string) =>
  sentence.replace(/\{appName\}/g, () => appName).replace(/\{name\}/g, () => requested).replace(/\{reason\}/g, () => reason ?? '');
// text: as written; html: escapeHtml(fill(…)) inside <div lang="${resolved}">
```

## State of the Art

| Old Approach | Current Approach | When Changed | Impact |
|--------------|------------------|--------------|--------|
| Admin resolves requests in the Supabase dashboard | Admin App queue with audited RPCs | This phase | Every resolution audited, version-guarded |
| Name changes of confirmed entities via support mail (`mailto` on the locked sentence) | In-app request + queue kind 5 | This phase | The mail link may stay as a fallback |
| Single-purpose contestant list table | Generic `AdminTable` | This phase (D-64) | The contestant list's DOM and test ids are unchanged |

**Deprecated/outdated:** nothing is removed.

## Assumptions Log

| # | Claim | Section | Risk if Wrong |
|---|-------|---------|---------------|
| A1 | `normalize(text, NFKC)` is usable inside an IMMUTABLE SQL function on the local and hosted databases | Pattern 1 | Low: drop NFKC from the key |
| A2 | "Matches exactly in that election" means a unique project organization (or alliance) whose normalised name in any locale equals the key, preferring those nominated in the election; several matches refuse as `ambiguous` | Pitfall 3 | Medium: wrong links or duplicate parties; confirm with the operator/UI spec |
| A3 | A created party should be created entity-confirmed so it can become public once its nomination is confirmed | Pitfall 4 | Medium: either invisible candidates or a vouching step the operator did not want |
| A4 | A name request is refused under `contestant_editing = 'locked'` and allowed under `nominationsLocked` | Pattern 4 | Low |
| A5 | Act-as shows requests and notices read-only and cannot create a request | Pattern 7 | Low |
| A6 | Placeholder **delete** leaves an in-app notice and a mail for each child contestant (their parent vanished); placeholder **confirm** and **merge** send nothing | Pattern 2 | Low-medium: D-61 speaks of "resolved requests" only |
| A7 | A rejection reason is capped at 1000 characters (as the mail sentence bound in `parseMailSettings`) | Pattern 4 | Low |
| A8 | The panel's confirm and symbol writes are for `nomination.confirm` holders only; a project editor sees the panel read-only | Pattern 3 | Low-medium: D-57 says "the symbol is edited inline in the panel" without naming who |

## Open Questions (RESOLVED)

Every question below is decided in `209-CONTEXT.md`; the pointer under each names the decision. Assumptions A2 and A6 are decided by D-66 and D-69.

1. **What does the created party get, and is it entity-confirmed?** RESOLVED by D-67: created confirmed through a profile-fields dialog with the requested name under the default locale; bulk Accept creates with the default-locale name only; the logo is uploaded in the same dialog right after the create (orchestrator ruling, plan 10).
   - What we know: an organization needs only `project_id`; its `name` is a localized jsonb; it starts `confirmed = false`; voters need every linked entity confirmed.
   - Unclear: the locale the requested plain string goes under, short name, colour, and entity confirmation.
   - Recommendation: put the name under the project's default locale (`public.project_default_locale(p_project_id)`); the single-row dialog lets the admin edit every locale and the short name; no colour; create the entity confirmed (A3). Bulk Accept creates with the default-locale name only.
2. **Act-as and name requests.** RESOLVED by D-68: act-as shows requests read-only. Recommendation A5 (read-only). The UI spec should state it.
3. **Requests under locks, and under `locked-answers`.** RESOLVED by D-68: only in `locked-confirmed`; refused under `locked`. Recommendation: offer the request only in `locked-confirmed`. An unconfirmed entity edits its names directly once answers are unlocked. Refuse under `locked` (OV002).
4. **Project editor and the panel symbol edit.** RESOLVED by D-70 (the panel's writes need `nomination.confirm`; a project editor reads). See A8.
5. **Name-change approve versus a concurrent admin rename on the 208 page.** RESOLVED by D-60 and D-15 as researched: the approve carries the entity version and is refused as `changed` over a newer row. The approve carries the entity version from the queue read; an admin rename in between refuses it as `changed`. That is the intended D-15 behaviour. The queue row should show the current names next to the requested ones.
6. **Does an organization_list election exist in the base dataset for E2E of "reject impossible"?** RESOLVED by D-70 with the recommendation: pgTAP and a component unit test prove the parent-required refusal; no reserved `organization_list` election is added to the base dataset. No. The base elections are `organization_list_and_independents`; only `perm/perm-contestant-nominations.ts` has `organization_list`. Recommendation: pgTAP proves the refusal and a unit test proves the UI hides plain reject. The E2E covers the D-49 UI only if the planner adds a reserved `organization_list` election to the base dataset, which changes every voter spec's election lists, so **do not** do that. Alternatively, it is covered in the perm-chain `perm-contestant-nominations` project at ~45 min per run.

## Environment Availability

| Dependency | Required By | Available | Version | Fallback |
|------------|------------|-----------|---------|----------|
| Node | build, vitest, Playwright | ✓ | v24.21.0 | — |
| Docker daemon | Supabase, pgTAP, E2E | ✗ (not started) | client 29.9.3 | `openvaa-stack-up` starts dockerd + Supabase (`/usr/local/bin/openvaa-stack-up`) |
| Supabase CLI | `yarn db:*`, `test:db` | ✓ | `/usr/local/bin/supabase` | — |
| Deno (npm devDependency) | `deno check` of Edge Functions | ✓ | `node_modules/deno` | — |
| Mailpit | mail assertions in E2E | via Supabase stack | — | — |

**Missing dependencies with no fallback:** none.
**Missing dependencies with fallback:** the Docker daemon (run `openvaa-stack-up` under the E2E lock).

## Validation Architecture

### Test Framework
| Property | Value |
|----------|-------|
| Framework | vitest (frontend, app-shared, `apps/supabase` Edge pure modules); pgTAP via `supabase test db`; Playwright + axe via `tests/scripts/e2e-run.sh` |
| Config file | `apps/frontend/vitest.config.ts`, `apps/supabase/vitest.config.ts`, `apps/supabase/supabase/tests/database/*.test.sql`, `tests/playwright.config.ts` |
| Quick run command | `cd apps/frontend && npx svelte-kit sync && yarn vitest run src/lib/admin src/routes/admin src/lib/api/adapters/supabase`; `yarn workspace @openvaa/supabase test:unit`; `cd apps/supabase/supabase/functions && npx deno check .`; `yarn workspace @openvaa/frontend check` for `.svelte` edits |
| pgTAP | `flock -o "$HOME/.openvaa-e2e-v2.lock" bash -c 'openvaa-stack-up && yarn db:reset && yarn workspace @openvaa/supabase test:db'` |
| Targeted E2E | `flock -o "$HOME/.openvaa-e2e-v2.lock" bash -c 'tests/scripts/e2e-run.sh --run-dir tests/e2e-runs/209-NN-<name> --no-db-reset --no-watch --project admin-nomination-review'` (after checking `supabase_migrations.schema_migrations` holds 00021) |
| Full suite command | `flock -o "$HOME/.openvaa-e2e-v2.lock" bash -c 'tests/scripts/e2e-run.sh --run-dir tests/e2e-runs/209-full --no-db-reset --no-watch'` after `yarn db:reset` (final plan only), judged against `208.1-full` 926 + summed deltas |
| Static gates | `yarn assert:project-scoped-queries`, `yarn assert:rpc-nullability`, `yarn assert:comment-hygiene`, `yarn assert:a11y-scan-wiring`, `yarn assert:i18n-catalog-namespaces`, `yarn check:schema-equivalence`, `yarn db:lint:sql`, `TURBO_ENV_MODE=loose yarn lint:check`, `yarn format:check` |

### Phase Requirements → Test Map
| Req ID | Behavior | Test Type | Automated Command | File Exists? |
|--------|----------|-----------|-------------------|-------------|
| ADMIN-05 | Queue lists kinds 1-5, groups by `(election, name key)`, filters/pages, NULL for non-admins, `may_resolve` false for a project editor | pgTAP | `test:db` → `71-admin-nomination-review.test.sql` | ❌ Wave 0 |
| ADMIN-05 | Name key normalisation (case, trim, inner runs, tabs) | pgTAP | `71-…` | ❌ |
| ADMIN-05 | Link across two constituencies resolves the parent per contest; key cleared; not confirmed; audit row per member, no values | pgTAP | `71-…` | ❌ |
| ADMIN-05 | Create makes the entity (and its nominations), links, clears the key; audit `entity.create` | pgTAP | `71-…` | ❌ |
| ADMIN-05 | Reject clears the key, keeps unconfirmed; refused OV008 in `organization_list`; per-row atomic in a bulk (row 1 written, row 2 refused) | pgTAP | `71-…` | ❌ |
| ADMIN-05 | Placeholder confirm / merge (repoint + delete) / delete (children stand alone; OV008 when parent required); 23505 → `duplicate` | pgTAP | `71-…` | ❌ |
| ADMIN-05 / D-51 | Project editor, candidate and other project's admin refused 42501; project, account and global admin succeed | pgTAP | `71-…` | ❌ |
| ADMIN-05 / D-60 | A stale version → `changed`, nothing written | pgTAP | `71-…` | ❌ |
| ADMIN-05 | Queue page: filters in the URL, group row with deselectable members, single-row link/create/reject dialogs, bulk accept/reject with counts and per-row results, read-only for a project editor | E2E | `--project admin-nomination-review` | ❌ |
| ADMIN-05 | Contestant nominations page shows linked parent / rejected notice with reason; Dismiss removes it | E2E | `--project admin-nomination-review` | ❌ |
| ADMIN-05 / D-61 | Outcome mail in the editor's stored locale with the app name and reason (Mailpit) | E2E | `--project admin-nomination-review` | ❌ |
| ADMIN-05 / D-61 | `notify` claims only decided unmailed rows once; one mail per contestant per batch; escaping; placeholder addresses skipped | unit + pgTAP | `yarn workspace @openvaa/supabase test:unit -- contestant-admin mailTemplates`; `71-…` (claim) | ❌ |
| ADMIN-06 | `admin_get_entity_nominations` admin parent-status keys; editor projection unchanged (pgTAP 42 unchanged) | pgTAP | `71-…`, `42-entity-nominations.test.sql` | partial |
| ADMIN-06 | Panel: list with parent status, inline symbol, confirm/unconfirm behind dialog, Confirm all, Edit nominations opens act-as nominations page | E2E | `--project admin-nomination-review` | ❌ |
| ADMIN-06 / SC2 | Admin panel confirm, symbol edit and queue resolution, each followed by a save from a contestant editor opened earlier → refused, shows the admin's version | E2E | `--project admin-nomination-review` (two browser contexts) | ❌ |
| ADMIN-08 | `request_entity_name_change`: editor only; shape per type; one pending per entity (replace); OV002 under `locked`; anon reads nothing; admin read and editor read | pgTAP | `72-contestant-requests.test.sql` (or within 71) | ❌ |
| ADMIN-08 | Approve writes names via the guarded path (OV007 on a stale entity version), audit `entity.update` with column names only; reject stores the reason, audits `name.reject` with no values | pgTAP | `72-…` | ❌ |
| ADMIN-08 | Profile: request dialog, pending state, approved names shown, rejection notice + Dismiss; queue kind 5 approve/reject; mail | E2E | `--project admin-nomination-review` | ❌ |
| ADMIN-08 / SC2 | Approve while the contestant's profile is open → the profile save is refused `changed` and shows the new name | E2E | same | ❌ |
| SC4 | Axe light + dark: queue (empty, filtered, with selection and the bulk bar, the result report), single-row dialogs, panel, panel confirm dialog, contestant profile request dialog / pending / notice, nominations notice | E2E (axe) | same project, `declareLightAndDarkScans` | ❌ |
| D-64 | `AdminTable` (selection, indeterminate, labels); `ContestantTable` output unchanged | unit | `yarn vitest run src/lib/admin` incl. existing `ContestantTable.svelte.test.ts` unchanged | partial (existing test) |
| D-64 | Contestant list E2E unchanged | E2E | `--project admin-contestants` (no test edits; 0 delta) | ✅ |
| Labels | Every `CONTESTANT_AUDIT_ACTIONS` member has a history label | unit | `src/lib/admin/contestants/labels.test.ts` | ✅ (extend) |
| Writers | Admin writer: queue parse, action outcomes mapping, `notify`; data writer: request/notices/dismiss; SQLSTATE → outcome | unit | `src/lib/api/adapters/supabase/{adminWriter,dataWriter}` | partial |
| Census | Definer censuses, function hardening, schema equivalence | pgTAP + gate | `07-rpc-security`, `60-function-hardening`, `yarn check:schema-equivalence` | ✅ (update) |

### Sampling Rate
- **Per task commit:** the quick vitest / deno / pgTAP subset the task touches.
- **Per plan:** red then green `--project admin-nomination-review` for each new or rewritten test. Plus one `--project admin-contestants` green run for the plan that generalises the table and touches the contestant page (expected delta 0, unless the panel's tests go there). Plus a `--project perm-candidate-editing` or `perm-contestant-nominations` run **only** for a plan that changes the contestant profile or nominations page those projects drive. Both pull in the perm chain (~45 min), so budget them and use one covering run where possible (STATE.md wave rules).
- **Phase gate:** the final plan's full run after `yarn db:reset`, green, non-void, judged against 926 plus the summed deltas.

### Wave 0 Gaps
- [ ] `apps/supabase/supabase/tests/database/71-admin-nomination-review.test.sql`: queue, actions, authority, versions, deferred rule, notices, claim
- [ ] `apps/supabase/supabase/tests/database/72-contestant-requests.test.sql`: request/dismiss/read RLS (or fold into 71)
- [ ] `tests/playwright.config.ts`: project `admin-nomination-review`, LEAF on `data-setup-base`, empty stored session, `fullyParallel: false`, own `testMatch`, added to `PERM_CHAIN_ANCHOR` with a stated reason (same as `admin-contestants`)
- [ ] `packages/dev-seed/src/templates/e2e/base.ts`: reserved unconfirmed rows `test-e2e-base-ca-admin-review-*` and `test-e2e-base-or-admin-review`, nominations carrying `custom_data.requestedParentOrganization` with a spec-unique name in two constituencies of one election; update the header list and the dev-seed tests
- [ ] `tests/tests/utils/adminNominationReviewData.ts`, `tests/tests/fixtures/admin/adminPendingTasks.fixture.ts` (< ~150 lines)
- [ ] `tests/tests/specs/admin/admin-nomination-review.spec.ts`: hooks restore reserved rows, delete created parties and notices, remove placeholders the tests create (insert placeholders with the service client and an explicit `created_by`, since seeded rows have `created_by` NULL), assert no leftovers
- [ ] Unit test files for `AdminTable`, queue query parse/serialize, panel component, mail template, `notify` op and contract

## Security Domain

### Applicable ASVS Categories

| ASVS Category | Applies | Standard Control |
|---------------|---------|-----------------|
| V2 Authentication | yes (inherited) | Supabase Auth sessions; `safeGetSession`; `contestant-admin` verifies the token with `getUser()` |
| V3 Session Management | no change | — |
| V4 Access Control | **yes** | In-body `user_can('project', p, 'nomination.confirm')` for every resolution; `project.edit_entities` for queue reads; `caller_entity_ids` for contestant request, dismiss and read; Admin App protected layout + `requireAdminAction` first in every action; Edge gate `callerMayOnProject` before the service client; service-role-only claim RPC |
| V5 Input Validation | yes | SQL-side shape checks (22023), bounded arrays (≤ 1000), name length ≤ 200, reason ≤ 1000, symbol ≤ 50 trimmed; `is_localized_string`; SvelteKit form parsing with explicit checks (208 pattern); contract parser in `contestant-admin/contract.ts` |
| V6 Cryptography | no | — |
| V7 Error handling and logging | yes | Fixed log messages with `describeFailure` (name/code only); no names, addresses or reasons in logs or audit rows (D-44) |
| V8 Data protection | yes | Reasons and requests never anon-readable (no anon policy); notices not in `custom_data`; placeholder addresses never mailed or shown |

### Known Threat Patterns for this stack

| Pattern | STRIDE | Standard Mitigation |
|---------|--------|---------------------|
| Project editor escalating to resolve/confirm via RLS | Elevation of privilege | Explicit `nomination.confirm` check in the RPC; pgTAP refusal |
| Cross-project resolution (an admin of project A acting on B's nominations) | Elevation / Tampering | Every row's `project_id = p_project_id` asserted; `user_can` on that project; `parent_nomination_resolved` refuses a parent of another project (22023) |
| Mail abuse (spamming contestants through `notify`) | Abuse / Spoofing | Outbox claim: only decided, unmailed rows of a batch in the caller's project, marked `mailed_at` atomically; fixed templates |
| Stored XSS via reason, requested name or party name | Tampering | Render as text in Svelte (no `@html`); `escapeHtml` in the mail html part; replacer functions in templates |
| Header injection in the mail subject | Tampering | The subject holds only `{appName}` (override bounded to one line by `parseMailSettings`), never the reason or name |
| Lost update between admin and contestant | Tampering | Version guards (OV003/OV007) on both sides; refuse-and-show |
| Information disclosure of rejection reasons to a parent organization's editor | Information disclosure | Editor read gated on the entity's own editor grant (`caller_entity_ids`), not `user_can … nomination.read` |
| Audit forgery | Repudiation | `private.audit_record` uses `auth.uid()`; no value columns |

## Sources

### Primary (HIGH confidence, read in this session)
- `apps/supabase/supabase/schema/104-nominations.sql`: columns, triggers, deferred constraint
- `apps/supabase/supabase/schema/011-validation-functions.sql`: `validate_nomination`, `nomination_requests_parent`, `validate_nomination_parent_required`, `enforce_nomination_confirmation`, `enforce_nomination_entity_columns`
- `apps/supabase/supabase/schema/503-entity-rpcs.sql`: `entity_nominations_projection`, `get_entity_nominations`, `admin_get_entity_nominations`, `parent_nomination_resolved`, `nomination_parent_target`, `set_entity_nominations`
- `apps/supabase/supabase/schema/507-admin-contestant-rpcs.sql`: `audit_record`, `admin_update_entity`
- `apps/supabase/supabase/schema/110-admin-audit-log.sql`, `302-rls.sql` (nominations policies, admin insert on organizations and alliances), `301-auth-functions.sql` (role permissions, ProjEditor lacks `nomination.confirm`), `102-entities.sql`, `000-enums.sql`
- `apps/supabase/supabase/migrations/00002_refusal_codes.sql`, `00012_…`, `00020_admin_act_as.sql`, `migrations.manifest.json`
- `apps/supabase/supabase/functions/contestant-admin/{index,operations}.ts`, `_shared/mailTemplates.ts`, `send-email/index.ts`
- `apps/supabase/supabase/tests/database/07-rpc-security.test.sql` § 8c
- `apps/frontend/src/lib/admin/contestants/{columns,labels}.ts`, `components/ContestantTable.svelte`, `.type.ts`; `routes/admin/(protected)/**`; `lib/dynamic-components/navigation/admin/AdminNav.svelte`; `lib/routes/route.ts`; `lib/auth/roles.ts`; `lib/api/adapters/supabase/adminWriter/supabaseAdminWriter.ts`; `lib/contestant/utils/nameRule.ts`; the contestant profile and nominations pages
- `tests/playwright.config.ts` (`admin-contestants`, `PERM_CHAIN_ANCHOR`), `tests/tests/specs/admin/admin-contestants.spec.ts` header
- `.planning/workstreams/contestant-production/{STATE,ROADMAP,REQUIREMENTS}.md`; 201-VERIFICATION, 208-VERIFICATION, 208-VALIDATION, 208.1-RESEARCH, 208.1-VERIFICATION
- `CLAUDE.md`, `.agents/code-review-checklist.md`, `.claude/skills/database/SKILL.md`

### Secondary (MEDIUM confidence)
- PL/pgSQL `BEGIN … EXCEPTION` blocks as sub-transactions and `SET CONSTRAINTS` semantics: standard PostgreSQL behaviour, also relied on by `set_entity_nominations` in this tree

### Tertiary (LOW confidence)
- `normalize(text, NFKC)` volatility (A1): verify on the local database

## Metadata

**Confidence breakdown:**
- Standard stack: HIGH. Everything is in the tree and read directly.
- Architecture: MEDIUM-HIGH. The patterns are the tree's own (208/208.1/201); the table and RPC shapes are recommendations.
- Pitfalls: HIGH for the trigger, constraint and census items (read from code); MEDIUM for the E2E data-isolation items (inferred from project scheduling).

**Research date:** 2026-12-04
**Valid until:** 2027-01-03 (stable internal codebase; re-check if migrations after 00020 land first)
