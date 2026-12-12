---
phase: 208-admin-candidate-management
plan: 10
subsystem: admin-frontend
tags: [admin, frontend, svelte, e2e, axe, contestant-admin, version-guard, i18n]
requires:
  - 208-01 (admin_update_entity, admin_detach_entity_editor, admin_replace_invitation, admin_create_invitation, audit log)
  - 208-04 (admin_contestant_page, admin_link_request)
  - 208-06 (contestant-admin Edge Function)
  - 208-08 (writer methods, schemas, routes, adminApp.contestants catalogue)
  - 208-09 (list page, personas fixture, declareLightAndDarkScans(entry, on))
provides:
  - /admin/contestants/[entityType]/[entityId] contestant page (load + ten gated named actions)
  - lib/admin/contestants/localizedField.ts mergeLocalizedField
  - lib/admin/contestants/labels.ts (refusal, history-action and field label maps)
  - components AccountSummary, InvitationList, ContestantHistory, EntityFieldsForm, CopyLinkDialog (+ ContestantPage.type.ts)
  - admin entity read carries imageUrl
  - admin-contestants spec - 13 contestant-page tests and 4 scans x light and dark; adminContestantPage page object, actionPost, restAs, rpcAs, sessionContextOf, sessionCookieNameOf
affects: [208-11]
tech-stack:
  added: []
  patterns:
    - "One SubmitFunction for every form of the page: results land in one aria-live status line; a saved result calls update(), a failure leaves data and draft alone"
    - "A confirmation dialog submits a button-less hidden form through requestSubmit, so no button of the dialog sits inside the form it submits"
    - "The fields form is keyed by the entity version: a saved write reloads the data and remounts it with the stored values; a changed refusal keeps the draft and saves over the version the refusal returned"
    - "A persona every sign-in screen signs out gets a browser session by the session cookie written as @supabase/ssr writes it (sessionContextOf)"
key-files:
  created:
    - apps/frontend/src/routes/admin/(protected)/contestants/[entityType=servedEntityType]/[entityId=uuid]/+page.server.ts
    - apps/frontend/src/routes/admin/(protected)/contestants/[entityType=servedEntityType]/[entityId=uuid]/+page.svelte
    - apps/frontend/src/lib/admin/contestants/localizedField.ts
    - apps/frontend/src/lib/admin/contestants/localizedField.test.ts
    - apps/frontend/src/lib/admin/contestants/labels.ts
    - apps/frontend/src/lib/admin/contestants/components/AccountSummary.svelte
    - apps/frontend/src/lib/admin/contestants/components/AccountSummary.svelte.test.ts
    - apps/frontend/src/lib/admin/contestants/components/InvitationList.svelte
    - apps/frontend/src/lib/admin/contestants/components/ContestantHistory.svelte
    - apps/frontend/src/lib/admin/contestants/components/EntityFieldsForm.svelte
    - apps/frontend/src/lib/admin/contestants/components/EntityFieldsForm.svelte.test.ts
    - apps/frontend/src/lib/admin/contestants/components/CopyLinkDialog.svelte
    - apps/frontend/src/lib/admin/contestants/components/ContestantPage.type.ts
  modified:
    - apps/frontend/src/lib/admin/contestants/components/index.ts
    - apps/frontend/src/lib/api/adapters/supabase/adminWriter/supabaseAdminWriter.ts (+ .test.ts)
    - apps/frontend/src/lib/analytics/pageviewRoutes.ts
    - apps/frontend/src/lib/routes/routeConsistency.test.ts
    - apps/frontend/messages/{en,fi,sv,da,et,fr,lb}/adminApp.contestants.json
    - apps/frontend/src/lib/types/generated/translationKey.ts
    - tests/tests/specs/admin/admin-contestants.spec.ts
    - tests/tests/fixtures/admin/adminContestants.fixture.ts
    - tests/tests/utils/adminContestantsData.ts
decisions:
  - "Named actions saveFields, setConfirmed, uploadImage, detach, createInvitation, replaceInvitation, changeAddress, sendLink, copyLink, reveal; each opens with `const denied = await requireAdminAction(event); if (denied) return denied;` before request.formData()"
  - "Answers: saved -> { type: 'saved', version }; other writes -> { type: 'done', notice, code? }; copyLink -> { type: 'link', link }; reveal -> { type: 'revealed', userId, value }; OV007 -> fail(409, { type: 'changed', current }); refusals -> fail(422, { type: 'refused', reason }) with reason a contestant-admin refusal or invalid / duplicate; forbidden (RPC 42501, function 401/403) -> fail(403); bad input -> fail(400); failure -> fail(500, 'Internal server error'). Logs carry fixed text and the call name only"
  - "saveFields reads the entity fresh, refuses changed (409, no write) when its version differs from the submitted one, merges <column>.<locale> inputs through mergeLocalizedField, sends only columns whose merged value differs, and refuses an organization name with no locale left (400); an emptied short name is null"
  - "uploadImage is version-guarded like every entity write: hidden expectedVersion in the portrait form, uploadEntityImage(type, id, file, expectedVersion), changed -> 409 exactly as saveFields; accepted types jpeg/png/webp/gif/avif up to 5 MiB"
  - "The copied link comes back once in the copyLink answer (fetched by the dialog with deserialize), is shown only after the warning is passed, lives in the dialog's state alone and is dropped on close; closing after a link re-reads the page data so the history shows the copy"
  - "An organization with several accounts lists each account with its own summary and controls; detach takes the (entity, user) pair; after a detach focus moves to the new-invitation address"
  - "History shows the acting admin's address (history.actor) or 'by an administrator' when the actor is gone"
  - "Space reserved beside the title (an empty min-h-12 min-w-12 box, admin-contestant-title-actions) for Phase 208.1's 'Open in Contestant App'; no control added"
  - "TOU-F01 (.planning/todos/pending/2026-10-06-172-admin-confirm-requires-editor-acceptance.md) is out of scope: the todo stays open"
  - "The load returns { contestant: { type, entity, summary }, locales } or { contestant: null[, failed] }; no nominations are shown on the page (the account summary carries none and the list already shows them)"
  - "The admin entity read gives the portrait's public address (imageUrl), since routes and lib/admin may not import the adapter's storage URL helper"
  - "AdminAppContestant joins PAGEVIEW_ROUTES with entityType only (never entityId) and leaves KNOWN_UNBUILT_PROTECTED_ROUTES"
metrics:
  duration: "~55 min"
  completed: 2026-12-03
  tasks: 4
  files: 31
---

# Phase 208 Plan 10: Admin contestant page Summary

An admin now opens a contestant from the list and resolves a support case on one page. The page shows each account's support summary (address and whether it is confirmed, password, sign-in method, last sign-in, language, masked identifier), the invitations with their state, and a history naming the acting admin. From it the admin renames the contestant (per locale for a localized name, without losing the other locales), replaces the portrait, sets or clears the confirmation behind a dialog that says what voters will see, changes an address, sends or copies a Contestant App sign-in link, reveals an identity-provider identifier, removes an account's access and invites a new address, and reissues an unclaimed invitation to a changed address. Every entity write is version-guarded, the portrait included; a save over a newer row is refused, the page shows the current values and keeps the draft. A candidate and another project's admin are refused the page, every action (403) and the admin write functions.

## What was built

**Task 1** (RED `74686c2c0`, GREEN `b9fc53482`)
- `mergeLocalizedField(stored, submitted, locales)`: a submitted non-empty text (trimmed) sets its locale, an empty one removes it, a key not submitted or outside `locales` is kept; result `null` when no locale is left. 12 unit tests, `__proto__` and prototype reads included.
- `+page.server.ts`: the load and the ten actions as decided. Parsing: canonical uuids for user and invitation ids, addresses under the Edge Function's own rules, names non-empty and at most 200, per-locale inputs only for `staticSettings.supportedLocales` and at most 200, `confirmed` only `true`/`false`, the image a `File` of an accepted type and size, `expectedVersion` present and non-blank. The entity type param is narrowed by the route matcher's guard, with no cast.
- The `AdminAppContestant` row left `routeConsistency.test.ts`'s register, and the route joined `PAGEVIEW_ROUTES` with `{ entityType }` only (both 208-09 hand-offs).

**Task 2** (RED `b7430a58b`, GREEN `8aec5a18f`)
- `AccountSummary`, `InvitationList`, `ContestantHistory`, `EntityFieldsForm`, `CopyLinkDialog`, `ContestantPage.type.ts`, `labels.ts` (hyphenated refusal and dotted audit values mapped to the camelCase keys through own-key guards).
- The page: Details (fields form keyed by version, portrait form with its own hidden version, confirm toggle through `ButtonWithConfirmation`), Accounts, Invitations, History, one `role="status"` `aria-live` line. Context: only `t` and `getRoute` destructured; `ctx.locale` read in place.
- No ad-hoc modal: every dialog is `Modal` / `ConfirmationModal` (`<dialog` grep over the components: 0).
- Six new catalogue keys in all seven locales: `summary.entity`, `fields.localized`, `fields.noImage`, `dialogs.copyLink.show`, `dialogs.replaceInvitation.label`, `currentValues`. `TranslationKey` regenerated.
- The writer's admin entity read gained `imageUrl` (one new writer test).
- 11 component tests.

**Tasks 3 and 4** (`fd822c54e`, then `621ffa82e`, `1653e0505`)
- Data module: `PAGE_TEST_IDS`, `accountFieldTestId`, `fieldInputTestId`, `PLACEHOLDER_DOMAIN_ADDRESS`, `ADDRESS_CHANGE_NOTICE_SUBJECT`.
- Fixture: `createAdminContestantPage` page object (`adminContestantPage` test fixture), state steps `bumpEntityVersion`, `setEntityConfirmed`, `invitationsOf`, `mailsTo`, and `contestantPageAddress`, `actionPost`, `restAs`, `rpcAs`, `sessionContextOf`, `sessionCookieNameOf`. (`storedEntity` is the existing `readEntity`.)
- Spec: the describe "the contestant page" (not serial; personas made and removed around each test, reserved rows restored after each) with 13 tests and 4 scans x light and dark, the scans declared through the spec's own `test`.

## E2E (commands as run; DB check `tests/e2e-runs/208-db-check.sh`)

- **Covering-commit checks:** `git log --oneline 74686c2c0^..HEAD -- apps` lists only this plan's four code commits; plans 01, 04, 08 and 09 files carry no later commit besides this plan's (the writer change is `8aec5a18f`).
- **Trial (not evidence):** `tests/e2e-runs/208-10-trial-1`, HEAD `fd822c54e`: 36 passed, 1 failed. The rename case read the Contestant App home greeting, which stays stale after an in-entity navigation (deferred item below). Fixed in the test.
- **Red:** `LAST=8aec5a18f flock -o "$HOME/.openvaa-e2e-v2.lock" bash tests/e2e-runs/208-10-red.sh`, run dir `208-10-red`, HEAD `621ffa82e`.
  - The script sets `F` = the two route files, `localizedField.ts`, `labels.ts` and the seven component files (index included), traps `git restore --source=HEAD --worktree -- "${F[@]}"`, reverse-applies `git diff 74686c2c0^ $LAST -- F`, runs the DB check, then `tests/scripts/e2e-run.sh --run-dir … --no-db-reset --no-watch --project admin-contestants --grep 'dataset:|open:|fields:|confirm:|version:|address:|link:|reveal:|detach:|invitation:|refusal: a candidate and another project.s admin are refused the contestant page|admin-contestant-'`.
  - Exit 1: **21 failed, 4 passed.** Failed: all 13 new tests and all 8 scan entries. Passed: both `dataset:` tests, base setup and teardown. No void marker. Afterwards `git status --porcelain -- apps packages tests` printed nothing.
  - A first attempt exited 2 on a quoting error in the script before anything ran.
- **Green 1:** `flock -o "$HOME/.openvaa-e2e-v2.lock" bash -c 'bash tests/e2e-runs/208-db-check.sh && tests/scripts/e2e-run.sh --run-dir tests/e2e-runs/208-10-admin-contestants --no-db-reset --no-watch --project admin-contestants'`, HEAD `621ffa82e`: exit 1, 36 passed, 1 failed. The rename case now opened the preview, which the menu offers disabled until every opinion question is answered. The test was rewritten to read the profile's first name (`1653e0505`).
- **Red for the rewritten test:** `LAST=8aec5a18f RUN_DIR=tests/e2e-runs/208-10-red-rename GREP='dataset:|fields: an admin renames' flock -o … bash tests/e2e-runs/208-10-red.sh`: exit 1, 1 failed (the admin page's details not found, after the candidate's profile steps passed), 4 passed; tree clean afterwards.
- **Green 2:** the same command as green 1 with run dir `208-10-admin-contestants-2`, HEAD `1653e0505`. Exit 0, **37 passed** (35 tests, setup and teardown), 0 failed, 0 did not run, no void marker, restore ok.
- **Assumptions proven:** A1 (a copied link is single-use): the link test opens the copied recovery link, which lands on the Contestant App's password page, and the second opening lands on the login with the link-failed notice. A2 (an address change): the address test sees the new address confirmed at once, the notice in both mailboxes, a refused sign-in with the old address and a sign-in with the new one.

## Test-count deltas

- Baseline `merge-kit3-full` 872; 208-02 +2, 208-07 +4, 208-09 +12 → 890 (`208-09-perm-closed-project`).
- This plan: `admin-contestants` 14 → 35 tests (**+21**: 13 tests, 4 scans × light and dark). Every other project +0. Expected full-run total for plan 11: **911**.
- Title pins (`the contestant page › …`):
  - `open: a row opens the contestant page with its support summary and history`
  - `fields: an admin renames the contestant and the contestant sees it on the next in-entity navigation`
  - `fields: an admin replaces the portrait, and a stale upload is refused`
  - `confirm: confirmed is set and cleared through a dialog that says what voters will see`
  - `version: an admin save over a newer row is refused, shows the current values and keeps the draft`
  - `address: a changed address is confirmed at once, both addresses get a notice, and only the new one signs in`
  - `address: a taken and a placeholder-domain address are refused`
  - `link: a copied link is shown after the warning, opens the Contestant App once and fails the second time`
  - `link: a send right after a copy is refused by the shared throttle`
  - `reveal: the identity-provider account's identifier is masked until revealed, and the reveal is in the history`
  - `detach: detaching names the person and the contestant, the detached user's answer write is refused, and a new address is invited`
  - `invitation: an unclaimed invitation is re-issued to a changed address`
  - `refusal: a candidate and another project's admin are refused the contestant page, its actions (403) and the admin RPCs`
  - `axe accessibility scan — admin-contestant-{page,confirm-dialog,copy-link-dialog,detach-dialog}` and each with ` (dark)`

## Gates

- `cd apps/frontend && yarn vitest run`: green (after `yarn paraglide:compile` for the new keys, which the compiled-messages test needed).
- `yarn workspace @openvaa/frontend check`: 0 errors, 0 warnings.
- `TURBO_ENV_MODE=loose yarn lint:check`: exit 0; the only warnings are the pre-existing dev-seed ×15, `IdentityProviderGate.svelte.test.ts:605` and `headerLogout.fixture.ts:348`.
- `yarn assert:a11y-scan-wiring` 0, `yarn assert:i18n-catalog-namespaces` 0, `yarn assert:no-session-in-loads` 0 violations; `yarn typecheck:tests` exit 0; `cd tests && npx eslint` on the spec, fixture and data module exit 0.
- `yarn format:check` names 8 files, none of them this plan's (pre-existing).
- Acceptance greps on `+page.server.ts`: `const denied = await requireAdminAction` 10; `uploadEntityImage\([^)]*expectedVersion` 1; `mergeLocalizedField(` 2; `log\.[a-z]+\(.*(link|email|value)` 0. Component greps: `<dialog` 0; reactive-accessor destructures 0.
- Comment hygiene: `git diff 939f80ae6 -- apps tests | grep -E '<plan pattern>'` prints nothing.

## Deviations from Plan

1. **[Rule 3] Adapter types are not importable from routes or `lib/admin`.** The `no-restricted-imports` rule bans `#lib/api/adapters` type imports too. The page server infers the writer's types from `ReturnType<typeof createAdminWriter>`, and the components use a structural `ContestantEntityView` in `ContestantPage.type.ts`.
2. **[Rule 3] Portrait address.** The admin entity read returns `imageUrl` (writer and its test, outside the file list), since the storage URL helper lives in the adapter. Commit `8aec5a18f`.
3. **[Rule 1] Buttons inside forms.** `Button` renders a `<button>` with no `type`, so a `ButtonWithConfirmation` (or its dialog) inside a form would submit it. Detach and confirm use a hidden, button-less form submitted with `requestSubmit` from the confirmation.
4. **New modules outside the list:** `labels.ts` (label maps shared by the page and three components) and `ContestantPage.type.ts`.
5. **Six new catalogue keys** (listed above), with `TranslationKey` regenerated.
6. **Tasks 3 and 4 share one test commit** (`fd822c54e`): the spec, fixture and data module were written together; the red and green runs cover both tasks' titles as planned.
7. **The rename case reads the profile, not the home greeting or the preview.** The greeting and the menu's entity heading read the user-level entity list, which an in-entity navigation does not reload (deferred). The preview is closed until every opinion question is answered. The profile reads the entity data the navigation refreshes; the test proves the old name first, one menu navigation, the new name, and no reload (a window mark survives).
8. **The other project's admin gets a session by cookie.** Every sign-in screen signs that admin out, so `sessionContextOf` writes the session cookie as `@supabase/ssr` does, from a password grant; the candidate uses the same helper. Both are refused all ten actions with 403, the page, and the four admin write functions with 42501. The controls: the project's admin's detach of an unknown user answers 422 past the gate, and the RPC answers P0002.
9. **Nominations are not shown on the contestant page.** The account summary carries none, and the list shows them; the load returns no nominations.

## Deferred Issues

- Logged in `deferred-items.md` (From 208-10): the Contestant App's home greeting and menu heading keep a renamed entity's old name until a full load, because the in-entity refresh reruns only the entity-level load. A Contestant App follow-up to FIX-05.
- TOU-F01 stays open (out of scope by decision).

## Hand-offs

- **Plan 11:** the full run expects **911** (890 + 21). `tests/e2e-runs/208-10-red.sh` takes `LAST`, `RUN_DIR` and `GREP`.
- **Phase 208.1:** the space beside the title is `admin-contestant-title-actions`.

## Known Stubs

None. The reserved title box is intentional (Phase 208.1).

## Threat Flags

None beyond the register.
- T-208-39: gate first in all ten actions (grep 10); E2E posts every action as both outsiders (403) and calls the four RPCs (42501).
- T-208-40: explicit parsing as listed under Task 1.
- T-208-41: the link and the identifier are returned in one answer, never logged; the link is held in the dialog's state and dropped on close.
- T-208-42 / 42b: hidden versions on the fields, confirm and portrait forms; stale portrait upload proven in E2E; the merge proven by unit tests and the stored-row check.
- T-208-43: SvelteKit's origin check stays on; the tests send the app origin.

## TDD Gate Compliance

- Task 1: RED `74686c2c0` (module missing), GREEN `b9fc53482`.
- Task 2: RED `b7430a58b` (components missing, 11 failing), GREEN `8aec5a18f`.

## Self-Check: PASSED

- Files exist: both route files, `localizedField.ts`/`.test.ts`, `labels.ts`, the five components, `ContestantPage.type.ts`, both component tests.
- Commits on the branch: `74686c2c0`, `b9fc53482`, `b7430a58b`, `8aec5a18f`, `fd822c54e`, `621ffa82e`, `1653e0505`.
- Run dirs exist: `208-10-red` (exit 1 as designed), `208-10-red-rename` (exit 1 as designed), `208-10-admin-contestants-2` (exit 0).
