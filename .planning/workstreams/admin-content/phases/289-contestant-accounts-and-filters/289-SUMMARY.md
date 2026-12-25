---
phase: 289
status: complete
requirements-completed: [USER-01, USER-02, USER-03]
requirements-open: []
---
# Phase 289 summary: Contestant Accounts and Filters

Started on the coordinator's go-ahead (2026-12-24), not the operator's own; it waits for the operator's review. On the branch, no pull request, nothing deployed, local test mail only.

**Delivered**
- "Send password reset" and "Send sign-in link", each with a copy button, on a contestant's page and from each row of the list. An open email invitation gets the sign-in link only. The history says which link it was.
- New list filters: last sign-in, has nominations, required information missing, opinion questions unanswered (some, or all) and, for candidates, party. The earlier ones stay.
- `private.contestant_question_counts` counts the questions by the Contestant App home page's rule. One set of cases runs through both.
- Migration 00056.

**Behaviour changes**
- An account with a password used to get a password link from the one "sign-in link" button. The button now sends what it says; a `contestant-admin` request that names no kind still gets a password link.
- The buttons of the contestant's page stand in one row.

**Success criteria**
1. In a browser, both mails from the list, the reset mail from the page, both copied links and an invitation's mail were made; the reset opens the new-password page, and signing in with the new password works; the sign-in link signs in.
2. On demo data scoped at random by election, constituency, type, round and draft, the database and the home page's own functions agreed for all 335 contestants (81 distinct results). The comparison is not kept; the shared cases are.
3. With 5 028 candidates on the local stack the whole page answers in 0.26 to 0.69 s under every filter, alone and together.

**Deviations**
- The required-information filter ignores the setting that locks answers for the missing name, and a text counts when written in any locale the project offers.
- The guard `assert-rpc-return-nullability` read a private function's one-line declaration as unreadable; it now passes over it, as its rule says.
- The texts other than English are the author's and need a reader.

**Checks**
- Frontend unit tests: 18405 passed. Edge Functions: 2361 passed. Shared package: 951 passed. pgTAP: 118 files, 5457 tests, PASS. Build, `yarn lint:check`, `yarn db:lint:sql` and `yarn check:voter-bundle` pass.
- Browser tests: `admin-a11y-scan` 24 passed. `admin-contestants` 49 passed and 1 failed: it expected the copied sign-in link to open the new-password page. It was corrected to expect the signed-in home and passed when run again. New specs wait for the milestone's end.
- axe found nothing on the list, the dialog, the copied link, a refusal and the contestant's page, or on the list and the dialog at phone width.
