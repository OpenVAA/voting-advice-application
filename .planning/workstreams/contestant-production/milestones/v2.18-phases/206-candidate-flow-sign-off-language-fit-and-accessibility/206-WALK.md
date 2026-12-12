---
status: walked
phase: 206
created: 2026-12-05
---

# Phase 206: the candidate flow walk

One sitting walks the candidate flow from registration to the preview, in Finnish and in English, by keyboard alone and with a screen reader, and with it every row carried to this phase from Phases 178, 179, 200, 201, 202 and 205. The flow is one table per section, in the order the flow reaches them; each row is walked four ways in one pass (fi keyboard, fi screen reader, en keyboard, en screen reader). The rows carried from elsewhere that are not a step of the flow come after it, then the two rulings, the browser-suggested password form and the native review hand-back.

## Recording

| Field | Value |
|---|---|
| Date of the sitting | 2026-12-08 (results reported by the operator) |
| Machine and OS, with version (e.g. macOS 15.2) | not recorded |
| Screen reader pass 1 (required): VoiceOver version, Safari version | not recorded |
| Screen reader pass 2 (only if a Windows machine is at hand): NVDA version, Firefox version | not recorded |
| Keyboard pass: browser and version | not recorded |
| Password manager used, with version (e.g. 1Password 8.10) | none: password part skipped (OD-206-10-1) |
| Second browser for the password-manager rows (178 UAT 1), with version | none: password part skipped (OD-206-10-1) |
| Dark theme used (yes / no; which rows) | not recorded |
| Served build: default locale of the build and of the project | not recorded; not the `fi` build (C.20 not walked) |
| Where the rows were walked (local stack per "Before the sitting", or staging for the CI1/CI2 rows) | not recorded; staging rows C.16–C.19 not walked |

VoiceOver with Safari is required: carried row 201 row 9 names that pair. NVDA with Firefox is walked only if the operator has a Windows machine; otherwise write "not walked: no Windows" once here and leave the NVDA columns out.

## How to record

- In each of the four result columns write **pass**, **fail** or **n/a**. `fi kb` / `en kb`: keyboard alone, no pointer, no screen reader. `fi SR` / `en SR`: VoiceOver with Safari (and NVDA with Firefox, if walked, in the same cell after a slash: `pass / fail`).
- A **fail** gets a note: what was heard, or where focus went, or what was seen. Quote the reader's words when they matter.
- A row that cannot be walked in this environment gets **not walked: environment** and stays a finding for the gap round; nothing is dropped silently.
- Findings are numbered afterwards as `F-01`, `F-02`, … in the findings file of the sitting plan; the Note cell can carry the number once it is given.
- Never write a password, a code, a mailed URL or a person's name into this file.

## Before the sitting

The walk runs against a local stack serving the E2E suite's project, `00000000-0000-0000-0000-0000000000e2`, with the `e2e/base` dataset, the functions' environment scoped to that project and the dev server scoped to it. Mail is read in Mailpit. The commands below were tried on the agent's box on 2026-12-05 (`evidence/206-08-setup-check.md`). Run them from the repository root, in one shell.

```bash
# 1. The stack (on the cloud box: openvaa-stack-up, which also warms the Edge Function cache)
yarn db:start

# 2. The dataset the walk registers candidates of, in the suite's project
yarn db:seed --template e2e/base --project-id 00000000-0000-0000-0000-0000000000e2

# 3. The link-request completion witness the setup script waits on (no migration creates it; a reset removes it).
#    Without a host psql: docker exec -i supabase_db_openvaa-local psql -U postgres -v ON_ERROR_STOP=1 < apps/supabase/supabase/tests/fixtures/invitation-link-witness.psql
psql postgresql://postgres:postgres@127.0.0.1:54322/postgres -v ON_ERROR_STOP=1 -f apps/supabase/supabase/tests/fixtures/invitation-link-witness.psql

# 4. The functions' environment, scoped to the suite's project, and the stack restarted so the Edge runtime reads it
sed "s/^PUBLIC_PROJECT_ID=.*/PUBLIC_PROJECT_ID=00000000-0000-0000-0000-0000000000e2/" \
  apps/supabase/supabase/functions/.env.example > apps/supabase/supabase/functions/.env
export PUBLIC_PROJECT_ID=00000000-0000-0000-0000-0000000000e2
yarn db:stop && yarn db:start        # cloud box: yarn db:stop && openvaa-stack-up

# 5. The walk's accounts and codes (prints a table: the two codes, the addresses, where each mail is)
yarn tsx tests/scripts/manual-walk-setup.ts

# 6. The dev server, scoped to the same project (the exported PUBLIC_PROJECT_ID wins over the root .env)
yarn dev
```

- **Check before walking:** the page source of http://localhost:5173 has `data-project-id="00000000-0000-0000-0000-0000000000e2"` on `<body>`. Another id means the server serves the default project, which has no elections.
- **Mail:** Mailpit at http://127.0.0.1:54324. Search by recipient; the script's table names the recipient of each mail.
- **What the script prepared** (`tests/scripts/manual-walk-setup.ts`; every address begins `manual-walk-` and ends `@test.openvaa.local`):

| Use | Address | What |
|---|---|---|
| Code registration, fi pass (section 2) | type `manual-walk-code-fi@test.openvaa.local` | the first printed code (candidate `test-e2e-base-ca-registration`) |
| Code registration, en pass (section 2) | type `manual-walk-code-en@test.openvaa.local` | the second printed code (candidate `test-e2e-base-ca-recovery`) |
| Email registration (section 3) and the invitation mail (section 4) | `manual-walk-invited@test.openvaa.local` | an open invitation; its sign-in mail is already in Mailpit, and the one-mail-a-minute slot is free again |
| The passwordless project-scope user (row 5.6, 178 UAT 9) | `manual-walk-passwordless@test.openvaa.local` | an account with no password and no grant; its sign-in mail is in Mailpit |
| Sign-in, profile, answers, preview, log out (sections 7-11 when not continuing from a registration) | `manual-walk-candidate@test.openvaa.local` | the editor of `test-e2e-base-ca-scan-used`, terms of use accepted and no password yet; the walk sets one through "Forgot password?" on the sign-in screen, mail in Mailpit |

- Mailed sign-in and reset mails are valid for one hour. To get fresh ones, run step 5 again: it removes everything of the earlier preparation first.
- A code registration in the walk must use the address the table gives (or any address beginning `manual-walk-`), so that the teardown finds the account.
- **CI1 and CI2 rows (179 UAT 1, 2, 4):** they need the identity provider's test environment, which on a local stack only the E2E wrapper prepares, inside a run. Walk them on **staging, with the provider's test identities**. If staging does not carry the provider's test environment at the sitting, record each such row as **not walked: environment**; it becomes a finding for the gap round.
- **Optional 202-05 row:** walked only if the sitting serves the `fi` build (see the carried rows).

**After the sitting:**

```bash
yarn tsx tests/scripts/manual-walk-setup.ts --teardown   # prints what it removed
yarn tsx tests/scripts/manual-walk-setup.ts --check      # exit 0: nothing of the walk remains
rm apps/supabase/supabase/functions/.env                  # only if it was made for the walk
```

## The flow

### 1. Login screen, register, registration mode selector

| # | Step | Expected | fi kb | fi SR | en kb | en SR | Note | Source |
|---|---|---|---|---|---|---|---|---|
| 1.1 | Open the Contestant App's login screen (`/contestant/login`, with the pass's locale prefix where the build uses one); Tab through it | Every control reached in a visual order; each announced with its name and role; focus visible on each | pass | pass | pass | pass | | 178 UAT 3 |
| 1.2 | Activate "register" | The registration screen opens; focus moves to its heading, which is announced | pass | pass | pass | pass | | 178 UAT 3 |
| 1.3 | Reach the registration mode selector by Tab; move between modes with the arrow keys | A radio group with its label: one tab stop for the group, arrows move the choice, the chosen mode is announced as selected | pass | pass | pass | pass | | 178 UAT 3 |
| 1.4 | Choose each mode in turn | Only the chosen mode's panel is present; the other panels are neither reachable by Tab nor read by the screen reader | pass | pass | pass | pass | | 178 UAT 3 |

### 2. Code registration

| # | Step | Expected | fi kb | fi SR | en kb | en SR | Note | Source |
|---|---|---|---|---|---|---|---|---|
| 2.1 | Code mode: type the printed code (fi pass: the first; en pass: the second); Continue | The address step opens; focus on its heading; the candidate's name is shown where the design shows it | pass | pass | pass | pass | | 178 UAT 3 |
| 2.2 | Type the address the table gives, and a different one in the confirmation field; Continue | The error is announced (`role="alert"`); each field in error is described by its error; focus moves to the first field in error | pass | pass | pass | pass | | 178 UAT 3 |
| 2.3 | Correct the confirmation; Continue | The error is gone and no longer read; the flow moves on to the "email sent" screen | pass | pass | pass | pass | | 178 UAT 3 |

### 3. Email sent

| # | Step | Expected | fi kb | fi SR | en kb | en SR | Note | Source |
|---|---|---|---|---|---|---|---|---|
| 3.1 | On "email sent", Tab to "Send again" while the countdown runs | "Send again" stays a tab stop and is announced as unavailable (dimmed / disabled) with the time left; the countdown does not flood the reader | pass | pass | pass | pass | | 178 UAT 3 |
| 3.2 | Wait 65 s by a real clock from the first mail, then "Send again" | A second mail arrives in Mailpit; the screen does not show the "asked again too soon" sentence (the server's interval is 60 s) | pass | pass | pass | pass | | 178 UAT 6 |
| 3.3 | Activate "Use another email address" | The address step returns, focus on its heading or first field; the earlier address is not silently kept | pass | pass | pass | pass | | 178 UAT 3 |
| 3.4 | Email mode (address `manual-walk-invited@…`): type the address; send | The same "email sent" screen and behaviour as 3.1 | pass | pass | pass | pass | | 178 UAT 3 |

### 4. The mailed link and the confirm page

| # | Step | Expected | fi kb | fi SR | en kb | en SR | Note | Source |
|---|---|---|---|---|---|---|---|---|
| 4.1 | Open the newest mail for the address in Mailpit; open its link | The confirm page (`/auth/confirm`) opens and verifies nothing yet: its heading is announced, and Continue is the one action | pass | pass | pass | pass | | 178 UAT 7 |
| 4.2 | Activate Continue | The link is verified only now; the app the link was asked from opens (Contestant App), focus on the new screen's heading | pass | pass | pass | pass | | 178 UAT 7 |
| 4.3 | Open the same link a second time | A clear, announced message that the link is used or expired, with a way on; no stack trace, no blank page | pass | pass | pass | pass | | 178 UAT 7 |

### 5. Set-password gate

| # | Step | Expected | fi kb | fi SR | en kb | en SR | Note | Source |
|---|---|---|---|---|---|---|---|---|
| 5.1 | The gate opens after the confirm page | Focus on the gate's heading; the account's address is announced with its label | pass | pass | pass | pass | | 178 UAT 3 |
| 5.2 | Type a password that breaks a rule (e.g. eight lower-case letters); save | The error is announced and focus moves to it or the field; the rule checklist says which rules fail | pass | pass | pass | pass | | 178 UAT 3 |
| 5.3 | Let the browser or the password manager suggest a password; save | Record the suggestion's **shape** in the browser-suggested password form below; the save succeeds or its refusal is recorded there | skipped (OD-206-10-1: password part) | skipped (OD-206-10-1: password part) | skipped (OD-206-10-1: password part) | skipped (OD-206-10-1: password part) | re-marked 2026-12-12: the operator confirmed the password part was skipped | 178 UAT 1 |
| 5.4 | Save a valid password | The gate closes; the next screen (terms of use) opens with focus on its heading | pass | pass | pass | pass | | 178 UAT 3 |
| 5.5 | The password manager offers to save the new password | It offers to save it under the account's address (not the code, not empty) | skipped (OD-206-10-1: password part) | skipped (OD-206-10-1: password part) | skipped (OD-206-10-1: password part) | skipped (OD-206-10-1: password part) | re-marked 2026-12-12: the operator confirmed the password part was skipped | 178 UAT 1 |
| 5.6 | Passwordless project-scope user: open the sign-in mail of `manual-walk-passwordless@…`, Continue on the confirm page | The set-password view of the Contestant App opens and names the account; save a valid password; the gate passes | pass | pass | pass | pass | | 178 UAT 9 |
| 5.7 | That user: reload the page, then open another protected URL | The gate is not shown again: the next load does not read `password_set` false after the save | pass | pass | pass | pass | | 178 UAT 9 |
| 5.8 | That user: keep the tab open through the rest of the sitting, then reload | Note whether the stored link session lasted the whole sitting | pass | pass | pass | pass | | 178 UAT 9 |

### 6. Terms of use, then home

| # | Step | Expected | fi kb | fi SR | en kb | en SR | Note | Source |
|---|---|---|---|---|---|---|---|---|
| 6.1 | Terms-of-use gate: read, accept by keyboard | The terms are reachable and read; the accept control is labelled; accepting opens the home with focus on its heading | pass | pass | pass | pass | | 178 UAT 3 |
| 6.2 | Home: the task list, under VoiceOver with Safari | Announced as a list with its item count; each task's state (done, locked, to do) is read | pass | pass | pass | pass | | 201 row 9 |

### 7. Nominations

| # | Step | Expected | fi kb | fi SR | en kb | en SR | Note | Source |
|---|---|---|---|---|---|---|---|---|
| 7.1 | Define a nomination: election, constituency, parent, details, save; keyboard alone | Every step completed without the pointer; focus lands on each step's heading | pass | pass | pass | pass | | 201 row 4 |
| 7.2 | Parent step: choose Other and type a name | The Other field is reachable and labelled; the typed name is kept when moving on | pass | pass | pass | pass | | 201 row 4 |
| 7.3 | Remove a nomination, then keep it again | Both by keyboard; the state change is visible and announced | pass | pass | pass | pass | | 201 row 4 |
| 7.4 | Press the main button with a card unfinished | Refused with an announced message that names what is missing; focus goes to it or to the card | pass | pass | pass | pass | | 201 row 4 |
| 7.5 | What the screen reader announces for the parent group | The group's label and the selected parent; note the words | pass | pass | pass | pass | | 201 row 4 |
| 7.6 | What the screen reader announces for Remove and Keep | Each names the nomination it acts on; the changed state is read | pass | pass | pass | pass | | 201 row 5 |
| 7.7 | What the screen reader announces for the details step's message region | The message is read once when it appears, not repeated on every change | pass | pass | pass | pass | | 201 row 6 |
| 7.8 | What the screen reader announces for the editor as a whole | The editor's heading, steps and progress make sense in order | pass | pass | pass | pass | | 201 row 7 |
| 7.9 | With the pointer, choose a parent; then press Tab | Focus continues from the chosen row (not from the top of the page) | pass | pass | pass | pass | | 201 row 5 |
| 7.10 | The chosen row's fill, light theme and dark theme | The chosen row can be told from the others in both themes | pass | pass | pass | pass | | 201 row 5 |
| 7.11 | The nominations view's list and the details step's cards, under VoiceOver with Safari | The list is read as a list; each card's heading and state are read | pass | pass | pass | pass | | 201 row 9 |
| 7.12 | Make the nomination details editor dirty; navigate away (a link, Back) | The browser's native `window.confirm` of PreventNavigation appears; it is reachable and answerable by keyboard, and its text is read by the screen reader; Cancel keeps the edits, OK leaves | pass | pass | pass | pass | | P200-c |

### 8. Profile

| # | Step | Expected | fi kb | fi SR | en kb | en SR | Note | Source |
|---|---|---|---|---|---|---|---|---|
| 8.1 | Edit a field and wait for the autosave | The autosave status line is voiced (saving, saved) without stealing focus | pass | pass | pass | pass | | 205 |
| 8.2 | Move an item where the profile allows reordering | The move announcement is voiced with the new position | pass | pass | pass | pass | | 205 |
| 8.3 | Make the profile dirty; navigate away | The native `window.confirm` of PreventNavigation, by keyboard and screen reader, as 7.12 | pass | pass | pass | pass | | P200-c |

### 9. Answers

| # | Step | Expected | fi kb | fi SR | en kb | en SR | Note | Source |
|---|---|---|---|---|---|---|---|---|
| 9.1 | The question list | Read as a list; each question's answered state is read | pass | pass | pass | pass | | 178 UAT 3 |
| 9.2 | One question: answer it by keyboard, add a comment | The answer options are a group with the question as label; the chosen option is read; save is announced | pass | pass | pass | pass | | 178 UAT 3 |
| 9.3 | The "all" view | Every question reachable in order; the answers are read with their questions | pass | pass | pass | pass | | 178 UAT 3 |
| 9.4 | Make a question dirty; navigate away | The native `window.confirm` of PreventNavigation, by keyboard and screen reader, as 7.12 | pass | pass | pass | pass | | P200-c |

### 10. Preview

| # | Step | Expected | fi kb | fi SR | en kb | en SR | Note | Source |
|---|---|---|---|---|---|---|---|---|
| 10.1 | Open the preview | Focus on its heading; the candidate's card and answers are read in order; the way back is reachable | pass | pass | pass | pass | | 178 UAT 3 |

### 11. Settings, log out, sign in again

| # | Step | Expected | fi kb | fi SR | en kb | en SR | Note | Source |
|---|---|---|---|---|---|---|---|---|
| 11.1 | Settings: reach every control | Each labelled and reachable; the password change uses the same rules and checklist as the gate | pass | pass | pass | pass | | 178 UAT 3 |
| 11.2 | Log out with unsaved changes somewhere (e.g. a dirty profile field) | The logout modal states the unsaved changes; focus is trapped in it; Escape and Cancel return focus to the opener | pass | pass | pass | pass | | 178 UAT 3 |
| 11.3 | Log out with nothing unsaved | The modal (or direct logout) leads to the login screen, focus on its heading | pass | pass | pass | pass | | 178 UAT 3 |
| 11.4 | Sign in again: the sign-in screen's tab order | Address, password, sign in, forgot password, register, in a visual order; nothing skipped or repeated | pass | pass | pass | pass | | 178 UAT 3 |
| 11.5 | The password manager fills the sign-in screen from the saved account | The address and password fields are filled; nothing is offered on a code field | skipped (OD-206-10-1: password part) | skipped (OD-206-10-1: password part) | skipped (OD-206-10-1: password part) | skipped (OD-206-10-1: password part) | re-marked 2026-12-12: the operator confirmed the password part was skipped | 178 UAT 1 |

## Carried rows not in the flow

| # | Step | Expected | fi kb | fi SR | en kb | en SR | Note | Source |
|---|---|---|---|---|---|---|---|---|
| C.1 | The control edge (`--control-edge-color`) on inputs, selects and checkboxes, light and dark theme, on a shaded page (e.g. the profile) and an unshaded page (e.g. registration) | The edge is visible and acceptable in all four combinations (operator's judgement) | n/a | n/a | pass (acceptable in all four) | n/a | write the judgement in `en kb` | P200-a |
| C.2 | Look at the four regenerated `visual-regression` baselines: `tests/tests/specs/visual/__screenshots__/visual-regression.spec.ts/{voter-results-desktop,voter-results-mobile,contestant-preview-desktop,contestant-preview-mobile}.png` (regenerated by plan 09) | Each looks right; anything odd is a finding | n/a | n/a | pass | n/a | | P200-b |
| C.3 | The voter's election page with an election name longer than 320 px, at 320 px width | The name wraps; nothing is clipped or overflows | pass | n/a | pass | n/a | needs an election whose name is that long; the dataset's are not: rename one in the local project's admin or Studio for this row, and put it back | 201 row 11 |
| C.4 | Stated limit: the nominations view's seventh state (no facts in the page data) cannot be reached, because a layout above shows an error view in its place | Accepted as a stated limit, or not | n/a | n/a | accept | n/a | accept / reject in `en kb` | 201 limit-7 |
| C.5 | Stated limit: the transient rebuild frame after a `changed` refusal is not scanned; only its loading face is | Accepted as a stated limit, or not | n/a | n/a | accept | n/a | accept / reject in `en kb` | 201 limit-rebuild |
| C.6 | The wording of the `changed` message where the election or constituency step shows it after a forwarded refusal ("They are shown here as they are now"), en | Acceptable English; fi and sv are judged in the review sheets | n/a | n/a | pass | n/a | | 201 changed-wording |
| C.7 | Password managers, two browsers: sign in from a saved account | Each manager pairs the saved account with the sign-in screen | skipped (operator decision: password part) | n/a | skipped (operator decision: password part) | n/a | browser 1 in `kb` columns, browser 2 in the note | 178 UAT 1 |
| C.8 | Password managers, two browsers: save on the set-password view and on the reset page | Saved under the account's address, not under a code or empty | skipped (operator decision: password part) | n/a | skipped (operator decision: password part) | n/a | | 178 UAT 1 |
| C.9 | Password managers, two browsers: the code-reuse sign-in | The fill offers the account; nothing is offered on the code field | skipped (operator decision: password part) | n/a | skipped (operator decision: password part) | n/a | | 178 UAT 1 |
| C.10 | `ErrorMessage inline` under start-aligned labels | Its centring under a start-aligned label is acceptable | n/a | n/a | pass | n/a | | 178 UAT 8 |
| C.11 | The forgot-password link | Announced as a button today; see Ruling 2 | n/a | pass | n/a | pass | announced as a button; changed by Ruling 2, F-01 | 178 UAT 8 |
| C.12 | The code sign-in's long refusal sentence | Readable and acceptable at phone and desktop width | pass | n/a | pass | n/a | | 178 UAT 8 |
| C.13 | The login screen's footer placement | Acceptable at phone and desktop width | pass | n/a | pass | n/a | | 178 UAT 8 |
| C.14 | The reset page's support button | Acceptable, reachable and labelled | pass | pass | pass | pass | | 178 UAT 8 |
| C.15 | E, D1 and D2: no document title for the moment before they leave with nothing held | The missing title for that moment is acceptable (or a finding) | n/a | pass | n/a | pass | | 178 UAT 8 |
| C.16 | The selector's identity-provider panel at phone width | Laid out without overflow; acceptable (staging) | not walked: environment | not walked: environment | not walked: environment | not walked: environment | staging F-02 Carried to 207-09. | 178 UAT 8 |
| C.17 | CI2 in its three classes (cancelled, retry, noRetry), light and dark theme, phone and desktop width | One anchor per surface, no overflow, readable contrast; the contact-support text is a link (179 UAT 1's change) | not walked: environment | not walked: environment | not walked: environment | not walked: environment | staging; "not walked: environment" if staging lacks the provider's test environment F-02 Carried to 207-09. | 179 UAT 1 |
| C.18 | CI1 in its five variants, light and dark theme, phone and desktop width | One anchor per surface, no overflow, readable contrast; the party option reads "A party or constituency association" / "Puolue tai valitsijayhdistys" (179 UAT 2's change) | not walked: environment | not walked: environment | not walked: environment | not walked: environment | staging; as C.17 F-02 Carried to 207-09. | 179 UAT 2 |
| C.19 | CI1 with a pending address: press "Use a different address" by mistake | The one-way switch is acceptable, with Log out or a new address as the way out (was pass at 179 UAT; reconfirm) | not walked: environment | not walked: environment | not walked: environment | not walked: environment | staging; as C.17 F-02 Carried to 207-09. | 179 UAT 4 |
| C.20 | Optional: the served `projects.default_locale` column walk en → fi → sv (set the column in Studio, wait 60 s, reload) | The served default locale and an election name's fallback follow the column | n/a | n/a | not walked: environment | n/a | only if the sitting serves the `fi` build; otherwise "not walked: environment" F-03 Carried to 207-09. | 202-05 |

## Rulings

Two open questions, each with the agent's recommendation. Write the operator's answer on its line; nothing is applied before the gap round.

### Ruling 1: `role="status"` on the constituency step's "no election here" sentence (201 row 8)

**Question:** Should the constituency step's "no election here" sentence (`constituencies/+page.svelte`, rendered when `noElectionHeld`) keep `role="status"`, and should the election step's static hint (`HINT_ID`, `contestant-nomination-elections-hint`) stay without one?

**Recommended answer:** keep both as they are.

**Why:** the sentence appears in response to a choice, while Continue, which it describes, is disabled and takes no focus, so a polite status announcement is how a screen reader user learns of it. The election step's hint is present at load and tied to the list by `aria-describedby`, so a live role would add nothing and could announce it twice.

**Alternatives:** make the sentence `role="alert"` (assertive; interrupts, too strong for an explanation); give the hint `role="status"` as well (announces a static text on load); drop the role from the sentence and move focus to it (moves focus away from the choice just made).

**Operator's answer:** keep both as they are (the recommendation). No finding.

**How to reverse:** a change is one attribute in `constituencies/+page.svelte` or `elections/+page.svelte`, made in the gap round with its role pinned by a test.

### Ruling 2: should a `Button` with an `href` be announced as a button? (201 row 10, 178 UAT 8)

**Question:** `Button.svelte` sets `role="button"` on both branches, the `<button>` and the `<a>`. So every `Button` with an `href` that navigates, such as the forgot-password link, is announced as a button. Should it be?

**Recommended answer:** no. An `<a href>` that navigates is a link (WCAG 4.1.2 name, role, value; the ARIA Authoring Practices separate links, which navigate, from buttons, which act). Drop `role="button"` on the `<a>` branch, keeping it only where a link acts as a button; apply it in the gap round with a test of the role per branch, not before, because it changes every `href` Button in the app.

**Why:** a screen reader user expects Enter to follow a link and Space to press a button, and lists links and buttons separately in the rotor; a navigating control announced as a button sends them to the wrong list and the wrong key.

**Alternatives:** keep `role="button"` on every branch (consistent visual-and-spoken role, but wrong for navigation); decide per call site (more work, the same end state for most).

**Operator's answer:** no (the recommendation): drop `role="button"` on the `<a>` branch in the gap round, with a role test per branch. Finding F-01.

**How to reverse:** restore `role="button"` on the `<a>` branch of `Button.svelte` and the role test's expectation for that branch.

## Browser-suggested passwords

**Record the shape only, never the password.** No suggestion is written down, copied or kept. For each browser and manager, on both the set-password view (gate) and the reset page, let it suggest a password and record what the suggestion is made of.

| Source and version | OS and version | Surface | Length | Lower | Upper | Digit | Symbol | Symbol characters seen | Accepted by the form | Note |
|---|---|---|---|---|---|---|---|---|---|---|
| Chrome | | set-password | | | | | | | | not used: password part skipped by operator decision (OD-206-10-1) |
| Chrome | | reset | | | | | | | | not used: password part skipped by operator decision (OD-206-10-1) |
| Firefox | | set-password | | | | | | | | not used: password part skipped by operator decision (OD-206-10-1) |
| Firefox | | reset | | | | | | | | not used: password part skipped by operator decision (OD-206-10-1) |
| Safari | | set-password | | | | | | | | not used: password part skipped by operator decision (OD-206-10-1) |
| Safari | | reset | | | | | | | | not used: password part skipped by operator decision (OD-206-10-1) |
| (password manager) | | set-password | | | | | | | | not used: password part skipped by operator decision (OD-206-10-1) |
| (password manager) | | reset | | | | | | | | not used: password part skipped by operator decision (OD-206-10-1) |

- Write the source as `<name> <version> (<OS> <version>)`, e.g. `Chrome 131 (macOS 15)`; the browser's name first. Lower / Upper / Digit / Symbol: yes or no. "Symbol characters seen": the distinct non-letter, non-digit characters, e.g. `-`.
- A source that offered nothing, or a manager not used, gets "no suggestion" or "not used" in the note.
- The agent turns each row into a `SuggestionShape` (`apps/frontend/src/lib/utils/password-validation/passwordSuggestionShapes.ts`): an accepted shape becomes a `RECORDED_SHAPES` row with this source string and the sitting's date, and every source and surface gets one `SITTING` outcome. A shape the form refuses becomes a finding, fixed in the gap round. The recommended fix (not locked): a long suggestion passes without the character-class rules.

## Native review hand-back

- The sheets are in `206-review/` in this directory (written by plan 06), one per reviewed language.
- Bring back: the two returned CSV files, the date of the review, and the reviewers' roles (e.g. "native Finnish speaker, translator"). Never their names.
- The sitting plan applies the returned sheets.
