# Phase 366: closed apps open to administrators, and the Preview button

Status: built 2027-01-01. Source: spike 058, `BUILD-OUTLINE.md` step 7, and the operator's asks of 11:28Z, 11:46Z and 11:50Z.

## Built

1. The fact `preview` in the root server load (`lib/server/preview/readPreview.ts`, shape in `lib/preview/preview.ts`): `null`, or `{ by: 'grant', voterAppOpen, adminHref }` for a caller with a session and an Admin App grant in the project. `voterAppOpen` is the database's answer for a visitor without a session (`project_open_for_voters`, writer `isOpenForVoters`). Phases 367 and 368 add `by: 'testAccount'` and `by: 'link'`.
2. Maintenance no longer blocks a previewer or the administrators' sign-in page (`isAdminSignInPage`, `lib/routes/loginRedirectTarget.ts`). The Voter App and a closed Contestant App already opened to a grant holder; the database decides what they read.
3. The Preview button (`lib/layouts/preview`): floats over the Voter and Contestant Apps while the public cannot see the app; drags along either side edge, with arrow keys and a "move to the other side" control as stand-ins; opens a card that says why the app is closed to others, why this visitor sees it, and links back to the Admin App. Messages in the namespace `preview`, seven languages.
4. `/preview` (`ROUTE.Preview`, tenant host): sends a caller with a session to the Voter App and one without to the sign-in page administrators use on that host (`redirectTo=preview`). Admin Home shows "Open the Voter App" while the project is not open to everybody.
5. No database change.

## Left, my choice

- An administrator who owes a second factor has no grants counted, so gets no preview on a project's own host until the code is given there: the same limit as acting as a contestant.
- The view-controller work adds `preview` to its facts when it lands; told in its thread.

## Checks

- Unit: full run passes (27 tasks); new tests of the fact, the reason, the place logic, the button (9), the endpoint, the sign-in rule and the loads.
- svelte-check 0 errors 0 warnings; `yarn lint:check` passes; tests typecheck passes.
- Browser: throwaway spec in `admin-contestants`, 3 passed (under maintenance the administrator sees the Voter App with the button, the card, move and Escape; an anonymous visitor sees the maintenance page and no button; `/preview` without a session goes to sign-in; no button when open). `admin-a11y-scan` 42 passed. `admin-access` pulls a 1,285-test chain that does not fit one cloud command: 710 ran, none failed, before the time limit; not counted as a run.
