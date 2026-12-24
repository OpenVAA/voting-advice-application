---
phase: 284
status: complete
requirements-completed: [NOM-01, NOM-02, NOM-03, NOM-04, NOM-05]
requirements-open: [CORE-03]
---
# Phase 284 summary: Predefined Nominations and Invitations

Started on the coordinator's go-ahead (2026-12-24), not on the operator's own; every change is on the branch and can be reverted. No real mail was sent: every message went to the local test mailbox.

**Delivered**
- **Database (284-01):** migration `00052` and `516-admin-nomination-rpcs.sql`. Save and delete a nomination, codes for up to 1000 contestants a call, create a contestant with its nomination and invitation in one step, and the audience and the claim of an announcement. Refusals `OV016` and `OV017`. pgTAP `99f`.
- **Announcement (284-02):** `contestant-admin` has an `announce` operation and a sixth link mail in seven languages, whose link opens the page where a sign-in link is asked for. A project can override its sentences.
- **Admin App (284-03):** a dialog adds, edits and removes nominations of candidates, parties, alliances and factions. The form that adds a contestant takes its first nomination and its invitation. The contestant list selects rows, or every match, makes codes as an XLSX file and announces invitations.
- **Round, docs (284-04):** the election round, shown where an election has several. The Admin App, email and Edge Function guides and the database and component skills.

**Deviations**
- An invitation by email still mails nothing by itself; the announcement or a sign-in link does.
- The announcement also goes to an address that has an account but an open invitation. It leaves out contestants without an open invitation by email.
- A project editor may now add, edit and remove nominations. Confirming stays with the holders of `nomination.confirm`.
- The panel draws one nomination afresh after a write, not the whole panel, so an open dialog survives. Two expectations of `admin-nomination-review` changed with this: the redraw it waits for, and that a project editor sees the panel read-only.
- CORE-03 stays open: row selection is on the contestant list only, and the described collections have no filters besides the search.

**Changes to shared files**
- `NominationsPanel`, `ContestantHistory` (leaves row ids out), `createRowSelection` (`selectPage`), `CollectionEditor` (an `extra` part), the audit action list of `@openvaa/app-shared`.
- New message namespaces `adminApp.nominations` and `adminApp.invitations` in seven languages. The translations other than English are the author's and need a reader.

**Checks**
- pgTAP 5350 passed on a freshly reset database; database lint clean; schema and migrations equal.
- `yarn lint:check`, typecheck, the frontend build and `yarn check:voter-bundle` pass. `yarn test:unit` passed in full at `4a8734e40`; after the later changes the Admin App's, the adapter's, the translations' and app-shared's tests were run again and passed.
- A browser run with a script that is not kept: a candidate created with a nomination and an email invitation signed in and found the nomination; the same with a code, whose replaced predecessor was refused; 327 codes for 330 selected candidates in one file, none readable in a dump of the database; an announcement of 30 mails to 30 addresses, with no token.
- axe on the new, code, contestant, list and alliance pages and the dialogs, at 1280 px: no violations. No sideways scroll at 390 px.
- Browser tests: `admin-contestants` 50 and `admin-a11y-scan` 24 passed at `e1db3f0ff`. `admin-nomination-review` passed 46 of 50 there; its 4 failures were the two changed expectations above, and at `626130038` the group they are in passed, 24 with its setup. The full suite and new specs wait for the milestone's end.
