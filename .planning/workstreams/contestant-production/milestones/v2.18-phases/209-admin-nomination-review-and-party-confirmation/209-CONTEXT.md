# Phase 209: Admin Nomination Review and Party Confirmation - Context

**Gathered:** 2026-12-04
**Status:** Ready for planning

<domain>
## Phase Boundary

An administrator keeps contestants' self-defined data correct from one Admin App queue and from the admin contestant page. The phase delivers:

- a **Pending tasks** page in the Admin App: one queue holding the parent parties candidates requested, the alliances organizations requested, contestant-made placeholder parent nominations, unconfirmed nominations, and name-change requests (ADMIN-05, ADMIN-08);
- the resolution of each kind: link, create, merge, confirm, reject, approve. The outcome is shown to the contestant and mailed to them (ADMIN-05, ADMIN-08);
- a Nominations panel on the admin contestant page of Phase 208: view, per-nomination confirm, inline symbol edit, confirm all, and the way into act-as's nomination editor (ADMIN-06);
- a contestant-side "request a name change" action on the profile's read-only name, for every contestant type (ADMIN-08, **added by the operator at this discussion**);
- E2E coverage in the full suite, the axe scan of every new screen, and the conflict proof of success criterion 2.

Carried forward and not repeated: D-15/D-16 (version-guarded saves, refuse-and-show, no locks), D-17/D-44/D-45 (one audit row per admin action, never a value), D-18 (admin grant reaching the project; every write enforced in the database or a service-role route), D-01/D-02 (generic per-type contestant feature), D-31/D-39/D-47 (act-as reaches the nomination editor, bypasses the locks, and an admin holding `nomination.confirm` keeps a confirmed nomination confirmed). Decisions below are numbered on from Phase 208.1's.

**Scope change:** the operator folded name-change requests into this phase. ADMIN-08 is added to REQUIREMENTS.md and to Phase 209's requirements line in ROADMAP.md in the same commit as this file.

</domain>

<decisions>
## Implementation Decisions

### Resolving a requested parent (ADMIN-05)
- **D-48:** **Confirm means link or create.** For a requested name (`custom_data.requestedParentOrganization`), the admin either links the nomination to an existing parent nomination in the same election (a typo or an alias of a known party or alliance), or creates the party (or alliance) and its nomination from the requested name, which the admin may edit first, and links it. Either way the request key is cleared in the same transaction.
- **D-49:** **Reject means the nomination stands alone, unconfirmed.** The request key is cleared and the nomination keeps no parent and stays unconfirmed. Where the election's `nomination_shape` requires a parent (`validate_nomination_parent_required`), a plain reject is impossible, so the admin must link an existing parent instead. The UI offers only the actions the database will accept.
- **D-50:** **Resolving does not confirm.** Link, create or reject only clears the block. Confirming the contestant's nomination, and a newly created parent's nomination, is a separate step (D-58), so "confirmed" keeps one meaning.
- **D-51:** **Only holders of `nomination.confirm` resolve.** Project, account and global admins resolve and confirm. A project editor reaches the Pending tasks page and sees the queue read-only. This matches D-47: a project editor's edits unconfirm.

### The Pending tasks queue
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

### Correcting nominations (ADMIN-06)
- **D-56:** **A Nominations panel on the admin contestant page and act-as for editing.** The Phase 208 contestant page gains a panel listing the contestant's nominations: election, constituency, parent and its status (requested, placeholder, linked), symbol, and confirmed. "Edit nominations" opens act-as's nomination editor (208.1), so there is no second nomination editor.
- **D-57:** **The symbol is edited inline in the panel**, version-guarded and audit-logged. Contestants keep editing their own symbol as today. An admin's edit keeps a confirmed nomination confirmed (D-47), and a contestant's edit unconfirms it, so the admin reviews it again.
- **D-58:** **Confirming, one at a time and in bulk.**
  - Each nomination in the panel has confirm and unconfirm, behind a dialog that says what voters will see, as D-14 does for the entity.
  - The panel has "Confirm all" for one contestant.
  - The queue's kind 4 lists unconfirmed nominations that have no blocking request, with multi-select confirm.
  - The database refuses a confirm while a request is pending (`enforce_nomination_confirmation` rule 1), so these are never offered for a blocked row.
- **D-59:** **The lock bypass stays act-as's (D-39).** The panel's own writes (confirm, symbol) are admin writes and do not depend on `access.contestantEditing`.
- **D-60:** **Conflicts follow D-15/D-16 as they stand.** No realtime notice. Every panel and queue write carries the row versions it was built on, and a write over a newer row is refused and shown. Success criterion 2 is proved by E2E: an admin's panel confirm or symbol edit, and a queue resolution, each followed by a save from a contestant editor opened before the change, which is refused and shows the admin's version.

### Telling the contestant
- **D-61:** **The outcome shows in the app and is mailed.** The nominations view (for parent requests) and the profile (for name changes) show the outcome. A short notice mail goes to the contestant's editors in their preferred locale and the instance's brand, through Phase 203's mail path. Whether one mail covers a group resolution or each nomination is the planner's call; a contestant gets one mail per resolved request, never one per nomination.
- **D-62:** **A rejection may carry a reason, and leaves a dismissible notice.**
  - The admin may type a reason; it is optional.
  - The reason appears in the mail and in an in-app notice on the nomination (or the profile) that says the request was not accepted.
  - The notice stays until the contestant dismisses it or changes the field.
  - The reason is stored with the notice. It is not written to the audit log, whose rows carry no values (D-44).

### Name-change requests (ADMIN-08, operator addition)
- **D-63:** **Every contestant type can ask for a name change** from the profile, where names are read-only (D-34).
  - A candidate asks for a first and last name; a party asks for its name per locale and its short name.
  - The request is stored as pending, the profile shows it as pending, and the queue shows it as kind 5.
  - Approve writes the name through the admin path of D-13 (version-guarded, audit-logged) and clears the request.
  - Reject clears it, with D-62's reason and notice.
  - Both outcomes are mailed (D-61).
  - One pending request per entity; a new request replaces the old one.
  - It is generic per type, as D-01 is, so alliances and factions can slot in.

### Operator answers to research open questions (2026-12-04)
- **D-66:** **D-65's "matches exactly" for bulk Accept is the normalised name in any locale.** A request links to the project's one party whose normalised name, in any locale, equals the requested name. With no match, a party is created. With more than one, the row is refused as ambiguous and the others go ahead.
- **D-67:** **A party the admin creates is created confirmed, through a profile-fields dialog.** Accepting one request with no existing party opens a dialog that shows the party's profile fields as the contestant app's profile shows them. The dialog is built from a reusable component shared with that profile, not a second form. The requested name is prefilled under the project's default locale. Bulk Accept opens no dialog: it creates the party confirmed, with only the default-locale name.
- **D-68:** **A name change can be requested only while the name is locked because the entity is confirmed (`locked-confirmed`), and act-as shows requests read-only.** An unconfirmed entity edits its names directly once answers are unlocked. Under `locked` the request is refused.
- **D-69:** **Deleting a placeholder parent notifies and mails its child contestants.** Confirming or merging it sends nothing.
- **D-70:** **Research recommendations taken for the remaining open questions.** The panel's writes (confirm, symbol) are for `nomination.confirm` holders only; a project editor sees the panel read-only. The "plain reject impossible where a parent is required" rule is proved by pgTAP and a unit test, with no new election in the base dataset.

### Claude's Discretion
- Where pending name-change requests and the rejection notices are stored: a new table, or entity and nomination `custom_data`. They must be readable by the entity's editors and by admins, and writable as D-51 and D-63 say, enforced in the database.
- The admin can edit the created party's name before saving (D-48); D-67 settles how the created party's fields are edited.
- The queue's paging, its sort and the badge or count in the navigation, following the Phase 208 list (server-side, URL-held state, 50 rows).
- Whether a group resolution (D-53) is one database call or several, as long as it is all-or-nothing and writes one audit row per affected nomination.

</decisions>

<canonical_refs>
## Canonical References

**Downstream agents MUST read these before planning or implementing.**

### Phase scope and prior decisions
- `.planning/workstreams/contestant-production/ROADMAP.md` § Phase 209: goal, success criteria, dependencies
- `.planning/workstreams/contestant-production/REQUIREMENTS.md`: ADMIN-05, ADMIN-06, ADMIN-08
- `.planning/workstreams/contestant-production/phases/208-admin-candidate-management/208-CONTEXT.md`: D-01..D-18 (contestant screens, version guard, audit log, admin admission) and D-30..D-36 (act-as)
- `.planning/workstreams/contestant-production/phases/208.1-admin-act-as-in-the-contestant-app/208.1-CONTEXT.md`: D-37..D-47 (act-as rules, lock bypass, audit for non-editor writes, confirmation kept for `nomination.confirm` holders)
- `.planning/workstreams/contestant-production/phases/201-nomination-editor-integrity/`: NOM-09 compare-and-set and the bounded nomination write path this phase's writes go through
- `.planning/todos/pending/2026-10-08-admin-ui-first-update-the-most-crucial-admin-features.md`: § "Merged from loose end 4.9" (the queue's origin) and § "Progress note — Phase 208" (what is still owed)
- `.planning/todos/completed/2026-10-11-177-small-rulings-and-loose-ends-the-plans-left-open.md`: section 4.9, and P-03/P-04/P-08 (the cap of ten, placeholder rows, simultaneous placeholder inserts)

### Database rules this phase works within
- `apps/supabase/supabase/schema/011-validation-functions.sql`: `nomination_requests_parent`, `validate_nomination_parent_required`, `enforce_nomination_confirmation` (rule 1 blocks confirming a requested row; rule 2 the `nomination.confirm` gate)
- `apps/supabase/supabase/schema/104-nominations.sql`: `custom_data.requestedParentOrganization`, `created_by`, `confirmed`
- `apps/supabase/supabase/schema/503-entity-rpcs.sql`: `private.nomination_parent_target` (other / entity / none), `set_entity_nominations`
- `apps/supabase/supabase/schema/110-admin-audit-log.sql`, `507-admin-contestant-rpcs.sql`, `508-admin-contestant-service-rpcs.sql`: the audit writers and the Phase 208 admin RPCs to extend
- `.claude/skills/database/schema-reference.md`, `.claude/skills/database/rls-policy-map.md`: via `Skill("database")`

</canonical_refs>

<code_context>
## Existing Code Insights

### Reusable Assets
- `apps/frontend/src/routes/admin/(protected)/contestants/…`: the Phase 208 list and contestant page. The Nominations panel lands on the page, and the queue page follows the list's server-side search and paging pattern (`apps/frontend/src/lib/admin/contestants/listQuery.ts`, `columns.ts`, `labels.ts`).
- Phase 200's APG Tabs, and the confirmation dialog of D-14 on the contestant page.
- The act-as entry ("Open in Contestant App") and the nomination editor under `apps/frontend/src/routes/contestant/(protected)/[entityType=servedEntityType]/[entityId=uuid]/nominations/(edit)/`.
- The contestant's "Requested by you…" label (`contestantApp.nominations.requestedParent` in `apps/frontend/messages/*/contestantApp.nominations.json`), rendered on the nominations page: where the outcome and the rejection notice of D-62 appear.
- The contestant editors' `changed` refusal state (208-07) and `invalidate(CONTESTANT_ENTITY_DEPENDENCY)`: conflict display and refresh for D-60.
- Phase 203's locale-aware, brand-aware mail path, and Phase 208's address-change notice mail (D-10): the pattern for D-61's notice mails.

### Established Patterns
- Confirmation is a database transition, never a page rule. A resolution must clear `requestedParentOrganization` before, or in the same transaction as, any confirm.
- Every admin write goes through an RPC or a service-role route that checks the grant, and records itself in `admin_audit_log` in its own transaction, without values.
- `validate_nomination_parent_required` is a deferred constraint trigger, so a create-party-then-link resolution can insert the parent and repoint the child within one transaction.

### Integration Points
- The Admin App navigation (`apps/frontend/src/routes/admin/(protected)/+layout.svelte`): a new Pending tasks entry.
- The contestant profile: a request-name-change action next to the read-only names, which act-as also shows (D-34).
- The contestant nominations page: the outcome and the rejection notice.
- E2E: the `admin-contestants` project (or a new admin project) for the queue and panel, `perm-candidate-editing` for the conflict proof and the contestant-side notices, and refusals for a candidate, a project editor (resolve) and another project's admin.

</code_context>

<specifics>
## Specific Ideas

- A queue row for a group of requests reads like "Uusi Puolue · Eduskuntavaalit 2027 · 7 candidates", with the candidates listed and individually deselectable before the resolution is applied.
- The operator's own wording for the page: "Pending tasks or similar".

</specifics>

<deferred>
## Deferred Ideas

- A realtime notice to an open contestant editor when an admin changes its nominations (Supabase Realtime). Declined for this phase; D-60 relies on refuse-and-show.
- Bulk confirm from row checkboxes on the Phase 208 contestant list. Declined in favour of the queue's kind 4 (D-58).

### Reviewed Todos (not folded)
- `2026-11-28-contestant-preview-with-nomination.md` (GitHub #819, rendering the preview within a nomination): a Contestant App preview feature, not admin review. It stays with its own `resolves_phase`.
- `2026-10-06-172-admin-confirm-requires-editor-acceptance.md` (TOU-F01): it concerns the entity's confirmation and the terms of use, not nomination confirmation. It stays open, as Phase 208 left it.

</deferred>

---

*Phase: 209-admin-nomination-review-and-party-confirmation*
*Context gathered: 2026-12-04*
