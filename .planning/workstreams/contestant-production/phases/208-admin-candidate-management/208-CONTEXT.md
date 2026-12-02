# Phase 208: Admin Candidate Management - Context

**Gathered:** 2026-12-02
**Status:** Ready for planning, after the roadmap split below

<domain>
## Phase Boundary

An administrator handles the support cases of a running election in the Admin App rather than the Supabase dashboard. The operator widened ADMIN-04 from candidates to **contestants (candidates and parties)** and split the work in two:

- **Phase 208 (this context):**
  - the contestant list and search (Candidates and Parties tabs);
  - the contestant page and its admin-only entity fields;
  - the account fixes;
  - version-guarded saves;
  - the admin audit log;
  - masking of the identity-provider identifier.
- **Phase 208.1 (new decimal phase, wave C, to insert in ROADMAP.md):** act-as mode, where an admin uses the Contestant App for a chosen contestant. Decisions D-30..D-36 below are its context. Phase 209 depends on both 208 and 208.1.

The roadmap success criteria still hold, read with "contestant" for "candidate":

1. List, search and open.
2. Fix account and entity data; the contestant sees the change on their next navigation (FIX-05).
3. An E2E test shows that a candidate and another project's admin are refused.

**Roadmap and requirement edits that come with the decision:**

- ADMIN-04's wording says "contestants (candidates and parties)".
- Phase 208.1 is added with its own requirement line (proposed ADMIN-07: act-as).
- Phase 209's Depends-on gains 208.1.

</domain>

<decisions>
## Implementation Decisions

### Scope and shape
- **D-01:** One generic contestant feature covers candidates and organizations (parties): one list, one page and a per-type column map. Where a candidate row shows its party, a party row shows its alliance. Alliances and factions are not shipped, but must be able to slot in without restructuring.
- **D-02:** The list has one tab per type, Candidates and Parties, built on Phase 200's APG Tabs. The URL holds the tab.

### List and search
- **D-03:** Columns:
  - name;
  - account state: no invitation, invited, signed in, or identity provider;
  - confirmed;
  - email;
  - the bank-authentication identifier, masked (D-09);
  - `external_id` in its own column when set;
  - **one nomination column per election.**
- **D-04:** A nomination cell shows:
  - `nominations.election_symbol`;
  - the parent party (or, for a party, its alliance) when there is one;
  - the constituency;
  - a check mark when the nomination is confirmed.

  When an entity has several nominations in one election, the cell shows "{n} nominations".
- **D-05:** Search matches every displayed column. From the nominations it matches only the election symbol; party, alliance and constituency names do **not** match. The masked identifier is searched as rendered (D-09).
- **D-06:** Search, filters and paging all run on the server: 50 rows per page, with query, filters, tab and page in the URL. Filters: account state, confirmed, election and constituency. Addresses and identifiers are read server-side through a service-role path and are never sent to the browser in bulk beyond the page shown.

### Account fixes (contestant page)
- **D-07:** The admin sees a support summary of the account:
  - address, and whether it is confirmed;
  - whether a password is set;
  - sign-in method (email or identity provider);
  - last sign-in;
  - preferred locale (Phase 203).

  No other identity-provider data is shown beyond the masked identifier.
- **D-08:** Actions:
  - **change address** (D-10);
  - **send a sign-in link** by mail;
  - **copy a sign-in link** to send by hand (D-11);
  - **invitation state**: see whether the invitation is open, claimed or expired; re-issue it; change the invited address of an unclaimed one;
  - **detach the account** (D-12).

  Anything that writes `auth.users`, or reads it beyond what the existing RPCs give, goes through a service-role route behind an admin-grant check. Extending `account-access` or adding a sibling Edge Function is the researcher's and planner's choice. The frontend server has no service-role client today, and none is to be added casually.
- **D-09:** **Identifier masking.**
  - The bank-authentication identifier is the account's `identity_match_value`, kept in `private.identity_match_values`. It may be a Finnish personal identity code.
  - It is shown masked in the list and on the page, e.g. `010190-***X`.
  - The full value is revealed only on the contestant page, by a click that is audit-logged.
  - Search runs against the rendered (masked) string.
  - The mask structure is an option in the identity-provider configuration, so a deployment can change it.
  - Masking never throws: unexpected input (another length, another format, or null) still renders a safe masked or empty value.
- **D-10:** **Address change.**
  - Applied at once, with the new address set confirmed. The admin is trusted to have verified the person out of band.
  - A notice is mailed to both the old and the new address.
  - The change is refused when the new address belongs to another account.
- **D-11:** **Sign-in links.**
  - The kind of link follows the account state: an unclaimed invitation gets its invitation sign-in link; an existing account gets a recovery link, which leads to the set-password gate.
  - Every link goes through `/auth/confirm` and lands in the Contestant App.
  - A copied link is one-time and has the normal expiry. Each copy is audit-logged with the admin, contestant and time, never the link itself.
  - The copy dialog warns that the link is equivalent to a password.
  - Copied and mailed links share one throttle.
- **D-12:** **Detach** removes only the user's editor grant on the entity.
  - The auth user, the entity and its answers stay.
  - A confirmation dialog names the person and the contestant.
  - Afterwards the admin can invite a new address in the same flow.

### Entity fields (contestant page)
- **D-13:** The admin page edits only the fields a contestant cannot edit themselves:
  - names: first, last and short name for a candidate; name and short name for a party. These are editable also when the entity is confirmed (`entity.edit_immutable`);
  - the confirmed flag;
  - the portrait or image.

  Everything the contestant can edit (info questions, opinion answers, nominations) is done through act-as (Phase 208.1), so each field has one editor.
- **D-14:** The confirmed flag can be set both ways, behind a confirmation dialog that says what voters will see, under `entity.confirm`.

### Concurrent edits
- **D-15:** Saves are guarded like NOM-09. Every save carries the version (`updated_at`) it was built on. A save over a newer row is refused, and the saver is told and shown the current state. This holds on both sides: the admin page, and the contestant's profile editor including Phase 205's autosave.
- **D-16:** There is no locking and no presence indicator; D-15 is the whole rule, also between act-as and the contestant.

### Audit
- **D-17:** A database audit-log table gets one row per admin action, recording:
  - who, which entity, which action, which fields, and when;
  - **no values** of personal fields.

  It covers field edits, confirmation changes, address changes, link sends and copies, invitation actions, detaches and identifier reveals. Project admins read it as a short history on the contestant page. Act-as writes (208.1) are logged too.

### Access
- **D-18:** Only a holder of an admin grant reaching the project reaches the screens, enforced by the existing protected layout and `requireAdminAction`. Every write is also enforced in the database or the service-role route, never only by the page. The E2E refusals cover a candidate and another project's admin, for both the pages and the action and endpoint calls.

### Act-as — context for Phase 208.1
- **D-30:** **Mechanism: act-as mode.**
  - The admin stays signed in as themselves and opens the Contestant App's screens for a chosen entity.
  - Writes run under the admin's own grant: admin grants already hold `entity.edit_answers`, `project.edit_nominations` and the rest.
  - No session is ever minted for the contestant's account.
  - The contestant context must be able to take an entity id instead of deriving it from the user's grants.
- **D-31:** **Reach.** Every editing screen: profile, info questions, opinion answers and the nomination editor.
  - The contestant's personal gates are skipped and never answered on their behalf: set password, terms of use, address prompt.
  - Password and logout stay the contestant's own.
- **D-32:** **Lock bypass.** The admin can write while the Contestant App is closed or answers are locked, and the banner says the app is closed for the contestant. The contestant stays locked. The researcher checks how the lock is enforced today (`private.project_contestant_app_closed` and `project_contestant_editing`), and whether it binds admin grants.
- **D-33:** **Entry and exit.** An "Open in Contestant App" button on the admin contestant page opens act-as in the same tab, with a persistent banner naming the contestant. "Exit to Admin App" returns to that contestant page.
- **D-34:** Act-as shows the profile exactly as the contestant sees it, read-only names included. Names, confirmed and the other admin-only fields are edited only on the admin page (D-13).
- **D-35:** Act-as is keyed on the entity, so it works for a contestant who has no account yet, e.g. one who sends their answers by email.
- **D-36:** Conflicts follow D-15/D-16, and act-as writes are audit-logged (D-17).

### Claude's Discretion
- The service-role route: an `account-access` extension or a new Edge Function, and its contract shape.
- The audit-log table's exact schema, retention, and how the "fields" are recorded.
- The column map's code structure, and how the per-election nomination columns behave with many elections.
- The default mask pattern for a Finnish identity code, and the config key's name and location (provider config under `apps/frontend/src/lib/api/utils/auth/providers/` and/or `identity-callback`'s config).
- The wording of the notice mails, which joins the native-review pass.

</decisions>

<canonical_refs>
## Canonical References

**Downstream agents MUST read these before planning or implementing.**

### Scope and requirements
- `.planning/workstreams/contestant-production/ROADMAP.md` § Phase 208, § Phase 209 — goal, success criteria, wave C
- `.planning/workstreams/contestant-production/REQUIREMENTS.md` — ADMIN-04 (to be reworded to contestants), ADMIN-05/06
- `.planning/todos/pending/2026-10-08-admin-ui-first-update-the-most-crucial-admin-features.md` — the source todo (`resolves_phase: [208, 209]`), GitHub #211 (edit a contestant's answers through the Contestant App UI)
- `.planning/v2.18-OPERATOR-DECISIONS-2026-12-01.md` — wave execution rules, parent-party ruling
- `.planning/workstreams/contestant-production/STATE.md` — FIX-05 refresh, NOM-09 guarantee, E2E lock and migration-numbering conventions

### Admin App
- `apps/frontend/src/routes/admin/(protected)/+layout.server.ts` — admission by admin grant reaching the project
- `apps/frontend/src/lib/server/admin/requireAdminAction.ts`, `requireAdminIdentity.ts`, `requireVerifiedAdmin.ts` — the action and endpoint gates (401 vs 403)
- `apps/frontend/src/routes/admin/(protected)/+page.svelte` — admin home, where the new entry goes

### Database
- `apps/supabase/supabase/schema/102-entities.sql` — candidates and organizations, `confirmed`, `enforce_entity_immutability`
- `apps/supabase/supabase/schema/104-nominations.sql` — `election_symbol`
- `apps/supabase/supabase/schema/300-auth-tables.sql` — `public.grants`, one candidate editor index
- `apps/supabase/supabase/schema/301-auth-functions.sql` — `grant_role_permissions`, `user_can`, `project_contestant_app_closed`, `project_contestant_editing`
- `apps/supabase/supabase/schema/305-invitations.sql`, `506-invitation-rpcs.sql` — invitations, link throttles, `recovery_link_request`, `identity_match_values`, `sync_identity_match_value`
- `apps/supabase/supabase/schema/503-entity-rpcs.sql` — `set_entity_nominations` (NOM-09's version-guard pattern to mirror)
- `apps/supabase/supabase/functions/account-access/` — the existing service-role mail and link path
- `apps/supabase/supabase/functions/identity-callback/claimConfig.ts`, `appMetadata.ts` — where the identifier comes from

### Skills
- `Skill("database")`, `Skill("components")` (context destructure rules for act-as in 208.1)

</canonical_refs>

<code_context>
## Existing Code Insights

### Reusable Assets
- Phase 200's APG Tabs: the per-type tabs.
- `requireAdminAction` and the protected admin layout: admission and form-action gates.
- `account-access` Edge Function: service-role client, link minting, mail templates in the recipient's locale (Phase 203), throttles.
- `invalidate(CONTESTANT_ENTITY_DEPENDENCY)` (FIX-05): contestants already see admin changes on their next in-app navigation.
- NOM-09's version check in `set_entity_nominations`: the model for D-15.

### Established Patterns
- Admin grants already carry `entity.edit_immutable` and `entity.confirm`, so RLS lets an admin update names and confirmation; no new permission is needed for D-13 and D-14.
- The address and the identifier live in `auth.users` and `private.identity_match_values`, which no API role can read: a service-role route is required.
- Migration numbering is the highest on the branch + 1 at execution (00012 is the latest); pgTAP numbering follows likewise.

### Integration Points
- New Admin App routes under `apps/frontend/src/routes/admin/(protected)/contestants/…`, plus a route constant in `apps/frontend/src/lib/routes/`.
- The contestant profile editor and Phase 205's autosave gain the version guard.
- The identity-provider config gains the mask option.

</code_context>

<specifics>
## Specific Ideas

- The identifier mask is like `010190-***X`, configurable per deployment, and must never throw on unexpected input.
- A copied sign-in link is handled as a password: a warning dialog, one-time use, and the copy logged without the link.
- A nomination cell reads like "12 · Party · Constituency ✓"; several nominations in one election read "{n} nominations".

</specifics>

<deferred>
## Deferred Ideas

- Alliances and factions in the contestant admin: the code is generic, but the screens are not shipped in this phase.
- Phase 208.1, act-as mode: a split, not deferred, but planned separately (D-30..D-36).

</deferred>

---

*Phase: 208-admin-candidate-management*
*Context gathered: 2026-12-02*
