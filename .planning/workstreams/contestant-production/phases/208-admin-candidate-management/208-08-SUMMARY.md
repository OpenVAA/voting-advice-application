---
phase: 208-admin-candidate-management
plan: 08
subsystem: admin-frontend-contracts
tags: [admin, frontend, zod, i18n, routes, contestant-admin, adapter]
requires:
  - 208-01 (admin_update_entity, admin_detach_entity_editor, admin_replace_invitation, admin_create_invitation)
  - 208-05 (the shared entity image upload helper, the OV007 contract)
  - 208-06 (the contestant-admin Edge Function and its answer envelope)
provides:
  - app-shared contestantAdminResult.schema.ts (envelope, six result schemas, RPC reply and entity row schemas, refusal/account-state/audit-action lists)
  - SupabaseAdminWriter listContestants, getContestantAccount, revealIdentifier, changeAddress, sendSignInLink, copySignInLink, getContestantEntity, updateEntity, uploadEntityImage, detachEditor, replaceInvitation, createInvitation
  - lib/admin/contestants/listQuery.ts parseContestantListQuery / serializeContestantListQuery
  - lib/admin/contestants/columns.ts CONTESTANT_COLUMNS / contestantColumns
  - ROUTE.AdminAppContestants, ROUTE.AdminAppContestant
  - adminApp.contestants namespace in seven locales
  - project-scoped-queries guard entry for contestant-admin
affects: [208-09, 208-10, 208-11]
tech-stack:
  added: []
  patterns:
    - "contestant-admin answers validated in two steps: the concrete envelope schema, then the operation's own result schema (no generic zod inference, no casts)"
    - "Every writer outcome is a type-discriminated union; failures log only the call, the SQLSTATE and the refused paths"
key-files:
  created:
    - packages/app-shared/src/data/schemas/contestantAdminResult.schema.ts
    - packages/app-shared/src/data/schemas/contestantAdminResult.schema.test.ts
    - apps/frontend/src/lib/admin/contestants/listQuery.ts
    - apps/frontend/src/lib/admin/contestants/listQuery.test.ts
    - apps/frontend/src/lib/admin/contestants/columns.ts
    - apps/frontend/src/lib/admin/contestants/columns.test.ts
    - apps/frontend/messages/{en,fi,sv,da,et,fr,lb}/adminApp.contestants.json
  modified:
    - packages/app-shared/src/data/schemas/index.ts
    - apps/frontend/src/lib/api/adapters/supabase/adminWriter/supabaseAdminWriter.ts
    - apps/frontend/src/lib/api/adapters/supabase/adminWriter/supabaseAdminWriter.test.ts
    - apps/frontend/src/lib/routes/route.ts
    - apps/frontend/src/lib/routes/routeConsistency.test.ts
    - apps/frontend/src/lib/types/generated/translationKey.ts
    - apps/frontend/project.inlang/settings.json
    - scripts/assert-project-scoped-queries.mjs
decisions:
  - "URL keys: tab (candidate default | organization), q, state (none | invited | signed-in | identity-provider), confirmed (yes | no), election, constituency (lower-case uuids), page (1..10000). Page size 50 stays in the Edge Function. serialize returns '?…' and '?' alone at all defaults"
  - "Column map: Record<EntityType, ReadonlyArray<ContestantFieldColumn>> with candidate/organization filled and alliance/faction empty; columns name, state, confirmed, email, identifier, externalId (only when a row has one), then one nomination column per election by sort_order (null last, ties by id), or only the filtered election's; each nomination column carries parentLabel party (candidate) or alliance (organization)"
  - "Writer outcome shapes: contestant-admin methods return ContestantAdminOutcome<T> = { type: 'ok', …T } | { type: 'refused', reason } | { type: 'failure', status? }; list → { page }, account → { summary }, reveal → { value }, change-address → { email, noticeFailed }, send-link → { mail }, copy-link → { mail, link }"
  - "updateEntity / uploadEntityImage → saved { version, changed } | changed (OV007) | forbidden (42501) | failure; getContestantEntity → ok { entity with version = exact updated_at } | not-found | failure; detachEditor → ok | not-found (P0002) | forbidden | invalid | failure; replaceInvitation → ok { invitationId, code } | forbidden | invalid | failure; createInvitation → ok { invitationId } | duplicate (23505) | forbidden | invalid | failure"
  - "An invocation error is a failure, never a throw; its HTTP status is read from the client's Response context when present"
  - "Routes are carried in routeConsistency's KNOWN_UNBUILT_PROTECTED_ROUTES until plans 09 and 10 add the directories; the register's rot check forces each row out when its directory lands"
  - "ContestantListQuery is declared in listQuery.ts (the frontend's no-restricted-imports rule bars lib/admin from importing the adapter); it is structurally the writer's ListContestantsOptions without locale"
metrics:
  duration: "~70 min"
  completed: 2026-12-03
  tasks: 2
  files: 25
---

# Phase 208 Plan 08: Admin contestant contracts Summary

The two admin pages now have every contract they build on. The admin writer reaches all six `contestant-admin` operations, each with `project_id: this.projectId`, plus the four admin write RPCs, the entity read through the admin's own RLS and the version-guarded image upload. Every answer is zod-validated into a `type`-discriminated union. The address bar parses to a whitelisted list query and serializes back to it. A per-type column map covers candidates and parties, and has typed but unserved slots for alliances and factions. The route constants exist, and so does the `adminApp.contestants` namespace in all seven locales.

## What was built

**Task 1** (RED `374445c02`, GREEN `dba69317a`)
- `packages/app-shared/src/data/schemas/contestantAdminResult.schema.ts`:
  - `ContestantAdminEnvelopeSchema` (`{ ok: true, result }` | `{ ok: false, refused }`).
  - `CONTESTANT_ADMIN_RESULT_SCHEMAS`, one strict schema per operation.
  - `AdminEntityUpdateReplySchema`, `AdminInvitationReplySchema`, `AdminCandidateRowSchema`, `AdminOrganizationRowSchema`.
  - `CONTESTANT_ADMIN_REFUSALS`, `CONTESTANT_ACCOUNT_STATES`, `CONTESTANT_AUDIT_ACTIONS` (the 14 values of the audit log's check constraint), and the inferred types.
  - The schemas follow the SQL rather than the contract's comments where the two differ. `masked_identifier` is nullable, because the SQL wraps it in `NULLIF(…, '')`. `sort_order`, `election_symbol`, `parent_name` and `constituency_name` are nullable.
- Writer: the twelve methods listed under `provides`, each with TSDoc.
  - `#invokeContestantAdmin(operation, resultSchema, fields)` spreads the fields first and then sets `operation` and `project_id`, so no field can name another project.
  - `getContestantEntity` uses two concrete `scopedFrom('candidates' | 'organizations')` branches with `.eq('id', id).maybeSingle()`.
  - `uploadEntityImage(type, id, file, expectedVersion: string)` uploads through `utils/entityImageUpload.ts` and then calls `updateEntity(…, { image: { path } }, expectedVersion)`. When the outcome is not `saved`, it removes the uploaded object, best effort.
- Guard: `PROJECT_SCOPED_EDGE_FUNCTIONS['contestant-admin'] = 'requires a project term'`, with a doc sentence. This is 208-06's hand-off, and the entry was not there before this plan.

**Task 2** (RED `14866ba8e`, GREEN `4c219f6cd`)
- `listQuery.ts`:
  - Hostile input drops to its default: an unknown `tab`, a non-decimal or < 1 `page`, an unknown `state` or `confirmed`, a non-uuid id, and inherited names such as `constructor` and `__proto__`.
  - `q` is trimmed, cut to 200 characters and dropped when blank. `page` is clamped to 10000, and uuids are lower-cased.
- `columns.ts`: implements the column map as decided above.
- Routes: `AdminAppContestants` and `AdminAppContestant` (`…/contestants/[entityType=servedEntityType]/[entityId=uuid]`).
- Catalogues: 153 keys × 7 locales, registered alphabetically in `pathPattern`. `TranslationKey` was regenerated.

### The `adminApp.contestants` key list (for plans 09 and 10)

- **List page:** `title`, `intro`; `tabs.{label,candidate,organization}`; `search.{label,placeholder,submit}`; `filters.{label,state,confirmed,election,constituency,any,apply,clear}`; `states.{none,invited,signedIn,identityProvider}`; `confirmed.{yes,no}`.
- **Columns and cells:** `columns.{name,state,confirmed,email,identifier,externalId,party,alliance,nominationsRegion}`; `emailMore` (`+{count}`); `nomination.count` (plural on `count`); `nomination.{none,symbol,unconfirmed}`.
- **Pager and list states:** `pager.{label,previous,next,pageOf}`; `pager.total` (plural on `total`); `empty`, `noResults`, `loadFailed`.
- **Contestant page:** `page.{back,loadFailed,notFound}`; `summary.{title,accounts,invitations,history,noAccounts,noInvitations,noHistory}`.
- **Accounts and invitations:** `account.{email,noEmail,emailConfirmed,emailUnconfirmed,passwordSet,passwordNotSet,signInMethod,lastSignIn,neverSignedIn,locale,identifier,privileged}`; `account.methods.{email,identityProvider}`; `invitation.kinds.{email,code}`; `invitation.states.{open,claimed,expired}`; `invitation.{created,expires,noExpiry}`.
- **Fields and actions:** `fields.{firstName,lastName,name,shortName,image,externalId}`; `actions.{edit,save,saveAgain,cancel,reveal,hide,changeAddress,sendLink,copyLink,copy,detach,confirm,unconfirm,createInvitation,replaceInvitation,uploadImage,removeImage}`.
- **Dialogs:**
  - `dialogs.copyLink.{title,body,label}`. The body says the link equals a password, with `{contestant}`.
  - `dialogs.detach.{title,body}`, where the body takes `{person}` and `{contestant}`.
  - `dialogs.confirm.{title,body}` and `dialogs.unconfirm.{title,body}`, which say what voters will see.
  - `dialogs.changeAddress.{title,body,label}`, `dialogs.createInvitation.{title,body,label}`, `dialogs.replaceInvitation.{title,body}`.
- **Refusals and messages:**
  - `refusals.{taken,placeholder,privileged,throttled,noAddress,notFound,forbidden,invalid,duplicate,failure}`. The `ContestantAdminRefusal` `no-address` maps to `noAddress` and `not-found` to `notFound`.
  - `changed`.
  - `history.{actor,unknownActor,fields}`.
  - `history.actions.*`, one per audit action, in camelCase: `entityUpdate`, `entityConfirm`, `entityUnconfirm`, `entityImage`, `addressChange`, `linkSend`, `linkCopy`, `invitationReissue`, `invitationAddress`, `invitationCreate`, `editorDetach`, `identifierReveal`, `answersWrite`, `nominationsWrite`.
  - `notices.{saved,addressChanged,addressChangedNoticeFailed,linkSent,linkCopied,detached,invitationCreated,invitationReplaced,codeShown}`.
- The catalogues hold no hyphenated keys, so the pages map the hyphenated values (`signed-in`, `identity-provider`, `no-address`, `not-found`, `entity.update`, …) through a `Record`.
- No message names the identity provider. "Strong identification" is used instead, so no new override key is needed for it.
- fi and sv join Phase 206's native review. da, et, fr and lb are complete but machine-quality.

## Gates (commands as run)

- Task 1 verify: `yarn build --filter=@openvaa/app-shared`; app-shared `yarn vitest run src/data/schemas`, 88 passed; frontend `yarn vitest run src/lib/api/adapters/supabase/adminWriter`, 38 passed (16 before, 22 new); `node scripts/assert-project-scoped-queries.mjs`, 0 violations with 3 Edge Function invocations examined; `node scripts/assert-adapter-casts.mjs`, 0 violations.
- Task 1 greps:
  - `grep -c "invoke('contestant-admin'"` = 1. Its body carries `project_id: this.projectId`, and the guard passes.
  - The log grep `log\.[a-z]+\(.*(link|email|identifier)` = 0.
  - `uploadEntityImage(` has the signature `(type, id, file, expectedVersion: string)`. The tests assert `p_expected_version: VERSION` and `OV007 → { type: 'changed' }` with the uploaded path removed.
- Task 2 verify: `yarn vitest run src/lib/admin src/lib/routes src/lib/i18n`, 32 files and 3015 tests passed; `yarn assert:i18n-catalog-namespaces`, 0 violations; `grep -c AdminAppContestant route.ts` = 2; `grep -c adminApp.contestants.json settings.json` = 1; 7 catalogue files.
- Plan verification:
  - Whole frontend `yarn vitest run`: 378 files passed and 1 skipped; 10567 tests passed and 33 skipped.
  - app-shared whole suite: 242 passed.
  - `yarn workspace @openvaa/frontend check`: 0 errors and 0 warnings.
  - `TURBO_ENV_MODE=loose yarn lint:check`: exit 0. The only warnings are pre-existing: dev-seed ×15, `IdentityProviderGate.svelte.test.ts:605` and `headerLogout.fixture.ts:348`.
- Comment hygiene: `git diff f3c2040fa -- apps packages scripts | grep -E '^\+.*(Phase [0-9]|D-[0-9]{2}|ADMIN-[0-9]|\.planning/|…)'` prints nothing (count 0). See deviation 4.

## E2E

None, as decided: nothing this plan adds is served until plan 09 renders it. The routes have no directories, the writer methods have no caller and the catalogues have no consumer. The test-count delta is +0 for every project, so the latest covering run, `208-07-perm-closed-project-2`, stays at 878/878. Plan 09's and plan 10's runs are this plan's browser proof. Before they start, `git log --oneline 9c5e4e06a..HEAD -- <this plan's files>` should list only their own commits.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 3 - Blocking] Route constants without directories fail `routeConsistency` C2**
- **Found during:** Task 2
- **Issue:** C2 requires every protected `ROUTE` entry to have a directory on disk, and the pages are plans 09's and 10's.
- **Fix:** Both keys were added to `KNOWN_UNBUILT_PROTECTED_ROUTES` with their reasons. The register's own rot check fails when a directory appears, so plans 09 and 10 must delete their row in the same commit as the page. That test file was not in the plan's file list.
- **Commit:** `4c219f6cd`

**2. [Rule 3 - Blocking] Generic zod inference did not type `{ ok, result }` per operation**
- **Found during:** Task 1, at `svelte-check`
- **Issue:** A generic `contestantAdminAnswerSchema(operation)` that indexed the result map by a type parameter did not narrow on `ok`.
- **Fix:** The answer is validated in two steps: the concrete `ContestantAdminEnvelopeSchema`, then the operation's `z.ZodType<TResult>`, which the writer passes in. There are no casts. The RED schema test's helper was reshaped to the same two steps, and its cases are unchanged.
- **Commit:** `dba69317a`

**3. [Rule 3 - Blocking] `TranslationKey` regeneration and the `no-restricted-imports` adapter rule**
- `apps/frontend/src/lib/types/generated/translationKey.ts` was regenerated (`yarn generate:translation-key-type`) and committed, because the column map's labels are `TranslationKey`s.
- `listQuery.ts` cannot import a type from the adapter, so `ContestantListQuery` is declared there with the same shape as the writer's options.
- **Commit:** `4c219f6cd`

**4. Hygiene-grep false positive**
- A sample registration code `ABCD-1234` in two tests matched `D-[0-9]{2}`. It became `K7QP-3M9R`.
- **Commit:** `9c5e4e06a`

**5. French strings equal to English**
- `translations.test.ts` refuses a locale string that equals the base locale's. Five fr strings matched (Alliance, Image, Confirmation, Pages, Invitations), so they were reworded rather than allow-listed.

## Hand-offs

- **Plan 09:**
  - Delete the `AdminAppContestants` row from `KNOWN_UNBUILT_PROTECTED_ROUTES` in `routeConsistency.test.ts` when the page directory lands.
  - `listContestants(parseContestantListQuery(url.searchParams))` takes the parsed query as it is; add `locale` if names should sort in the page locale.
  - Pass `contestantColumns(tab, { elections: page.elections, electionFilter: query.filters.election, anyExternalId: page.rows.some((r) => r.external_id) })`.
- **Plan 10:**
  - Delete the `AdminAppContestant` row in the same way.
  - Map the hyphenated refusal and audit values to the camelCase keys.
  - `replaceInvitation(id, { email?, expiresAt? })` returns `code` once.
- **Plan 11:** the full run's expected total is 878 plus the deltas of plans 09 and 10. This plan adds +0.

## Known Stubs

None. Nothing renders yet; the catalogues and routes are consumed by plans 09 and 10.

## Threat Flags

None beyond the register.
- **T-208-33:** the whitelist, the uuid checks, the clamp and the bounded `q`, with hostile-input unit tests, inherited names included.
- **T-208-34:** writer logs carry only the call, the SQLSTATE, the HTTP status and the refused paths. Sentinel tests assert that no address or link reaches a record, and the grep criterion is 0.

## TDD Gate Compliance

- Task 1: RED `374445c02` (22 writer tests failing and the schema module missing), then GREEN `dba69317a`.
- Task 2: RED `14866ba8e` (both modules missing), then GREEN `4c219f6cd`.

## Self-Check: PASSED

- All created files exist: the schema and its test, `listQuery.ts`/`.test.ts`, `columns.ts`/`.test.ts`, and 7 × `adminApp.contestants.json`.
- Commits `374445c02`, `dba69317a`, `14866ba8e`, `4c219f6cd` and `9c5e4e06a` are present on `feat/v2.18-contestant-production`.
