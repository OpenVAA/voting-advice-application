# Requirements: v2.24 Admin App — Complete

**Defined:** 2026-12-23
**Workstream:** `admin-content` (branch `claude/project-thread-qscwke`)
**Base:** the tip of the v2.23 multi-tenant review stack, `ship/v2.23-13-planning` at `05604c81f` (PR #982; its tree equals `feat/multi-tenant-foundations` at `1c2d0f0ad`). Chosen by the operator on 2026-12-23.
**Core value:** A reliable, well-tested VAA framework that developers can confidently extend, customize, and deploy for real elections.

**Goal:** an administrator sets up and runs a whole election project in the Admin App. No routine task needs Supabase Studio, a seed script or a hand-written import.

**Operator rulings, 2026-12-23:**

- **R1 Base:** on top of multi-tenant v2.23.
- **R2 The admin PRs are included:** #962–#969 were merged into `akita-ship-wip` at `1fe3f8ec2`, which is an ancestor of the base, and the tree of `feat/admin-content-editing` equals that commit's.
- **R3 Reuse first:** build on reusable, generalised components as far as possible; refactoring existing ones is allowed where they do not support what is needed.
- **R4 A headless library is adopted:** `bits-ui` or similar. This replaces v2.21's ruling D4 and Phase 240's decision "none".

**Source:** the operator's request of 2026-12-23, checked against the tree at the base. No separate research was run: v2.21 built and measured the patterns this milestone repeats.

## What the tree already has

| Asked for | Already there | Missing |
|---|---|---|
| Elections, constituencies, groups | Tables, RLS (`project.edit_structure`), `bulk_import` with both link kinds | Every screen; removing a link (`bulk_import` never removes one) |
| Organizations, candidates | List, search, field and image editing, account summary, nominations panel, reply to pending requests | Creating and deleting; confirming from the page |
| Alliances, factions | Tables, RLS, `bulk_import`; parties created from a pending request | Every other screen |
| Import and export | The versioned question format, the JSON/CSV/XLSX readers and writers, the browser-built preview, the all-or-nothing commit | The same for every other collection |
| App settings | `StoredSettingsSchema`, a deep merge, per-project settings (v2.23) | A screen |
| Project settings | Columns and typed writer methods for locales, features, status and admin contact (v2.23) | A screen |
| Translation overrides | Storage in `app_settings.customization.translationOverrides`, applied at run time | A screen |
| Predefined nominations | `create_invitations` takes nominations; `set_entity_nominations`; `admin_nomination_actions` | A screen that writes them for an entity |
| Email or registration code | `create_invitations` (both kinds); one email invitation from the contestant page | Codes in the Admin App; many at once; a mail that announces an invitation |
| Reset password, resend link | Send and copy a link on the contestant page (a recovery link for an account, a sign-in link for an open invitation) | Doing it for many; naming the action so that an admin recognises it |
| Filter and mass mail | `send-email` renders and sends per locale with a dry run; list filters on account state, confirmation, election, constituency | Any caller in the app; a filter on unanswered questions; people without an account |
| Official nomination list | `admin_nomination_actions` confirms and merges in batches | The whole tool |

## v2.24 Requirements

### Shared collection tooling (CORE)

- [x] **CORE-01**: One interchange core (parse, table form, external-id references, coded errors, locale handling) serves every collection. Questions run on it with their format v1 files unchanged.
- [x] **CORE-02**: One import flow (choose a file, preview, resolve, commit) and one export dialog serve every collection. The question pages use them with no change in behaviour.
- [ ] **CORE-03**: One list pattern (search, filters, sort, paging, selection, bulk actions) and one editor pattern (localized fields, image, error summary, sticky save, unsaved-changes guard) serve every collection page.
- [x] **CORE-04**: A save that carries a stale version of a row is refused as a conflict in every collection, as it is for questions.
- [x] **CORE-05**: The Admin App's navigation and front page group the new pages so that an administrator finds each in one step, and a page the caller may not use is not offered.
- [x] **CORE-06**: The Admin App's searchable pickers, menus, popovers and date fields are kit components built on `bits-ui`, styled with DaisyUI semantic colours. No page imports the library itself, and none of it reaches the voter's download.
- [ ] **CORE-07**: A component that nearly fits is generalised in place and its users moved to it. No page keeps a near-copy, and today's duplicated pickers, action bars and field forms are merged.
- [x] **CORE-08**: Adding a collection means describing it (fields, references, columns, permission), not writing new pages, parsers or dialogs. A page adds code only for what is particular to it.

### Elections, constituency groups and constituencies (STRUCT)

- [x] **STRUCT-01**: An admin lists, creates, edits and deletes elections: every localized field, dates, round, nomination shape and constituency groups.
- [x] **STRUCT-02**: An admin lists, creates, edits and deletes constituency groups, and sets which constituencies belong to each.
- [x] **STRUCT-03**: An admin lists, creates, edits and deletes constituencies, with parent and keywords. A parent that would close a cycle is refused.
- [x] **STRUCT-04**: Deleting any of the three first names what goes with it (nominations, links, question scopes) and asks for a typed confirmation when nominations or answers would be lost.
- [x] **STRUCT-05**: A change that would leave stored nominations invalid (nomination shape, a removed group or constituency) is refused or listed before the save, never applied silently.

### Organizations, candidates, alliances and factions (ENT)

- [x] **ENT-01**: An admin creates an organization, candidate, alliance or faction in the Admin App, and edits every stored field, the image and the info answers.
- [x] **ENT-02**: An admin confirms and unconfirms an entity, with what becomes visible to voters stated first.
- [x] **ENT-03**: An admin deletes an entity after seeing which answers, nominations, accounts and invitations go with it.
- [x] **ENT-04**: Alliances and factions have list and edit pages like organizations', and an alliance's member organizations and a faction's organization are visible there.
- [x] **ENT-05**: Changes an admin makes to a contestant's data are recorded in the admin audit log as today's are.

### Predefined nominations and invitations (NOM)

- [x] **NOM-01**: An admin adds, edits and removes an entity's nominations (election, constituency, round, parent, symbol, confirmed) from the entity's page, under the election's nomination shape.
- [x] **NOM-02**: An admin invites an entity by email or by registration code when creating it or later. A code is shown once, can be copied, and can be replaced by a new one.
- [x] **NOM-03**: An admin invites many selected entities at once. The generated codes are downloaded as a file, and the page says that they cannot be shown again.
- [x] **NOM-04**: Only the registration modes the project allows for the entity type are offered.
- [x] **NOM-05**: An admin can mail an announcement to invited people. It names the application and where to ask for a link, and carries no sign-in token.

### Import and export (IO)

- [x] **IO-01**: An admin exports and imports elections, constituency groups and constituencies as JSON, CSV or XLSX keyed by external ids, links included.
- [x] **IO-02**: An admin exports and imports organizations, alliances, factions and candidates, with their nominations and optionally their info and opinion answers.
- [x] **IO-03**: A candidate or organization import can carry an email address or a request for a code per row, and creates the invitations in the same transaction as the entities.
- [x] **IO-04**: Every import shows created, changed, unchanged and refused rows before anything is written, and commits all or nothing.
- [x] **IO-05**: An export never holds a registration code, a personal identifier or an account's address unless the admin asks for addresses.
- [x] **IO-06**: A whole project's content (all collections in one JSON file) can be exported and imported into another project.
- [x] **IO-07**: An import of 5 000 candidates with nominations completes, or is refused with a stated limit. It never times out half way.
- [x] **IO-08**: Each collection's import and export can be called from server code with an explicit project, not only from a page's action, so that a downstream can compose them (asked for by the `vaa-saas` planning, 2026-12-23).

### App and project settings (SET)

- [x] **SET-01**: An admin edits every app setting in grouped forms with labels and help in their own language, sees the default beside a changed value, and can return one to its default.
- [x] **SET-02**: Only stored differences from the defaults are written, checked by `StoredSettingsSchema`. A stored key the editor does not know survives a save.
- [x] **SET-03**: Settings that contradict each other or the project's data (an empty results section, a minimum answer count above the number of questions) are reported before the save.
- [x] **SET-04**: An admin edits the project's name, languages, default language and admin contact, and opens or closes the project to voters, with the effect of each stated. What only an account administrator may change is shown but not offered.
- [x] **SET-05**: Two admins editing different settings do not overwrite each other.

### Translation overrides (TRANS)

- [x] **TRANS-01**: An admin searches the application's texts by key or by content, sees the shipped text in every project language, and overrides or restores each.
- [x] **TRANS-02**: An override that lacks a parameter the shipped text uses, or breaks its format, is refused with the reason.
- [x] **TRANS-03**: Overrides are exported and imported as a table with one column per language.
- [x] **TRANS-04**: An override whose key the application no longer has is listed and can be removed.

### Contestant user management and mail (USER)

- [ ] **USER-01**: From a contestant's page or the list, an admin sends a password reset link or a sign-in link, or copies it to send by hand. The action is named by what the recipient will get.
- [ ] **USER-02**: An admin filters contestants by: account state, last sign-in, confirmed, has nominations, required info missing, unanswered opinion questions (any, or none answered), election, constituency and party.
- [ ] **USER-03**: "Unanswered" means what the Contestant App means by it: only questions the entity's own nominations, type and categories bring in, drafts left out. One rule decides both.
- [ ] **USER-04**: An admin writes a mail in every project language, with variables, previews it as a chosen recipient, sends a test to themselves, and then sends it to a filtered or selected group after confirming the count.
- [ ] **USER-05**: People who are invited but have no account can be mailed too.
- [ ] **USER-06**: A mass mail runs in batches, shows progress, survives a closed browser, sends each person at most one copy, and reports each failure. It is recorded in the audit log without addresses.
- [ ] **USER-07**: Only a caller with the permission `send-email` asks for can send, and the daily or per-project limit the deployment sets is enforced and shown.

### Official nomination list (LIST)

- [ ] **LIST-01**: An admin uploads the official list (CSV or XLSX: candidate identifier, constituency, nominating party, and optionally the election symbol), maps its columns and says which kind of identifier it holds: personal identity code (the default), birth date, or another one (A6).
- [ ] **LIST-02**: Each row is matched to stored data and shown as: already confirmed, can be confirmed, differs (what differs), missing nomination, unknown candidate, unknown constituency or party, or duplicate.
- [ ] **LIST-03**: The admin confirms, adds or corrects nominations in bulk from that result. Nothing is written before they do, and each written batch is all or nothing.
- [ ] **LIST-04**: Stored nominations that the official list does not have are listed separately, and are only ever changed by an explicit choice.
- [ ] **LIST-05**: Uploading the same list again changes nothing.
- [ ] **LIST-06**: The bank sign-in keeps the identity code and the birth date, readable, in a `private` table that only the server reads, never in the access token, a log, an export or a public read. An admin's look-up of one is recorded in the audit log, they are deleted with the account, and the privacy texts and the guides that now say they are not stored are changed. A candidate who signed in before is matched after their next sign-in, and until then is listed as having no identifier.
- [ ] **LIST-07**: The matching is flexible (operator, 2026-12-24), since lists come in different formats. The admin picks one or more columns to match by (identity code, birth date, name, constituency, party, election symbol, external id). Values are normalised before they are compared: date and identity code notations, spacing, capitals, Unicode forms and the order of names. An exact match on a unique key can be confirmed in bulk; any other shows its likely candidates for a person to choose. The mapping is remembered for the next list.

### Close (CLOSE)

- [ ] **CLOSE-01**: Every new page passes the WCAG 2.1 AA axe gate in light and dark, works by keyboard alone and at 320 px, and ships in all seven locales.
- [ ] **CLOSE-02**: The new features' tests join the canonical E2E suite, and one full run is green.
- [ ] **CLOSE-03**: The publishers' guide explains setting up an election in the Admin App from an empty project to a confirmed official list. The developers' guide covers adding a collection.
- [ ] **CLOSE-04**: An E2E test builds a project from nothing in the Admin App alone and a voter gets results from it.

## Assumptions for the operator

Each stands at its ★ unless you overrule it.

- **A1 Factions** are not in your list but are a stored collection. ★ Included, on the same pages as alliances. Alternative: import and export only.
- **A2 Administrators' own accounts** (inviting and removing project admins and editors). v2.23 built the writer methods and no page. ★ Left out: your list is about contestants, and the `vaa-saas` plan being written now takes this page. A deployment without `vaa-saas` then has no such page. Alternative: one more page in Phase 289.
- **A3 Registration codes** are stored only as hashes. ★ Kept so: shown or downloaded once, replaced when lost. Alternative: store them readable, which weakens the sign-in.
- **A4 Mass mail reaches invited people without an account.** ★ Yes; they are the ones reminders are most often for.
- **A5 The settings editor is forms**, one group per page section. ★ No raw JSON field. Branding, posters and content pages stay in v2.20's own editor.
- **A6 "Identifiers" in the official list** (corrected by the operator, 2026-12-24): the main identifier is the one the bank sign-in gives. By default that is the personal identity code or the birth date, and it may be another one, so the admin says which kind a list holds. The bank sign-in now stores only the provider's pseudonym (`sub`) and discards the identity code and the birth date (`identity-callback/appMetadata.ts`), so LIST-06 comes first. They are kept as they are, readable, in a protected table that only the server reads (operator, 2026-12-24). Assumed beside it: a birth date is not unique, so it matches only together with the name; the external id, and name plus constituency confirmed by a person, serve candidates without a bank identity.
- **A7 Candidates in the official list but not in the project** are reported. ★ They can be created from the list by an explicit choice, unconfirmed.
- **A8 A nomination missing from the official list** ★ is only flagged. Alternative: offer "unconfirm all of these" as a bulk action.

## Boundary with `vaa-saas` (downstream)

This milestone works inside one project. `vaa-saas` plans everything across projects: switcher, project list and creation, status and features, customer accounts, project admins and editors, subdomains, combined queues.

## Future Requirements

- Audit trail of structure, question and settings edits (extends `admin_audit_log`)
- Using the Contestant App as a contestant from the Admin App, beyond what v2.23 offers
- Scheduled mails and automatic reminders
- Reading and exporting voter feedback in the Admin App
- Global contestants and shared election definitions (v2.23 Future)
- A translation matrix across all content

## Out of Scope

| Feature | Reason |
|---|---|
| Setting a user's password for them | An admin should never know it; the link does the job |
| Partial import | All or nothing is the rule since v2.21 |
| Editable external ids | Immutable by trigger; references across files depend on them |
| Branding, posters, content pages | v2.20 built them (`feat/voter-production-readiness`) |
| Creating projects, domains, project status | Account-level; v2.23's RPCs, a downstream's screens |

## Traceability

| Requirements | Phase |
|---|---|
| CORE-03, CORE-05, CORE-06, CORE-07 | 280 |
| CORE-01, CORE-02, CORE-04, CORE-08 | 281 |
| STRUCT-01..05 | 282 |
| ENT-01..05 | 283 |
| NOM-01..05 | 284 |
| IO-01, IO-04 | 285 |
| IO-02, IO-03, IO-05, IO-06, IO-07, IO-08 | 286 |
| SET-01..05 | 287 |
| TRANS-01..04 | 288 |
| USER-01..03 | 289 |
| USER-04..07 | 290 |
| LIST-01..07 | 291 |
| CLOSE-01..04 | 292 |

58 requirements, each in one phase.
