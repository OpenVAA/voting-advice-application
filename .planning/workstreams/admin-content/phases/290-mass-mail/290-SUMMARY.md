---
phase: 290
status: complete
requirements-completed: [USER-04, USER-05, USER-06, USER-07]
requirements-open: []
---
# Phase 290 summary: Mass Mail

Started on the coordinator's go-ahead (2026-12-24), not the operator's own; it waits for the operator's review. On the branch, no pull request, nothing deployed, local test mail only.

**Delivered**
- **Write a mail** in the contestants list, for the selected contestants or for everybody a search finds, and a **Mass mail** page with the project's mailings.
- A text per project language with buttons for a person's own details, a count by language, any recipient's copy as a preview, a test copy to the admin, and a dialog that states the exact count.
- Sending in batches of 25 that the database drives through a new Edge Function, `mass-mail`; progress, Stop, Continue, and a list of who did not get the mail and why.
- A daily limit per project, `MASS_MAIL_DAILY_LIMIT` (10 000 by default), shared with `send-email` and set by the Terraform input `mass_mail_daily_limit`.
- Migration 00057.

**Behaviour changes**
- `send-email` answers 429 when its mails do not fit the project's daily limit; it had no limit.
- Rows of the contestants list can be selected even when no other bulk action is offered.

**Success criteria** (local stack, real edge runtime, local test mail server)
1. An admin filtered to "none answered", wrote English and Finnish, got the test copy, and sent; 500 mails reached 500 different people, each in their language.
2. The browser was closed with about 125 sent; all 500 were sent 24 s after the start. With the worker killed mid batch, its 25 people were listed as "not known" and the rest went on after Continue; nobody got a second copy.
3. The dialog said 501; one person answered a question meanwhile, nothing was sent, and the page said the group is now 500.
4. An invited person without an account got the mail with the link to the register page; `{{account.email}}` was refused for the group.

**Limits to know**
- When a batch crashes or the mail server is out of reach, sending stands still until an admin presses Continue, offered after 5 minutes.
- When the mail server fails in the middle of a batch, up to 25 people are listed as failed or not known and are not mailed again by that mailing.
- A deployment must deploy the new function and may want a limit below its mail provider's quota.
- The texts other than English are the author's and need a reader.

**Checks**
- Frontend unit tests: 18639 passed (one menu test failed in the full run because it listed the menu's pages without Mass mail; corrected and passed when run again). Edge Functions: 2425 passed. Shared package: 955 passed. Infrastructure: 1150 passed (one failed until the settings page listed the new secret). pgTAP: 119 files, 5507 tests, PASS. Build, `yarn lint:check`, `yarn db:lint:sql` and `yarn check:voter-bundle` pass. The Terraform tests were not run: no `terraform` in the cloud environment.
- Browser tests: `admin-contestants` 50 passed, `admin-a11y-scan` 24 passed. New specs wait for the milestone's end.
- axe found nothing on any state of the mail pages, on desktop and at phone width.
