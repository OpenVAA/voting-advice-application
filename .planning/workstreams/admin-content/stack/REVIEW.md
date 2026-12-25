# Review of the v2.24 stack, and its fixes

The findings are in the review comments of #997 to #1010; each pull request also has a comment on its fixes.

## The operator's decisions (2026-12-24)

"Accept all recommendations except 4 no 5 the lang available."

1. **Announcements are mailings** (#997 DB-7). An announcement is a mailing of kind `announcement` with a fixed text and shares the recipients, batches, daily limit and "nobody twice" rule. The separate claim table and function are gone.
2. **`send-email` is removed** (#999 BEH-1), with `resolve_email_variables` (migration `00068`).
3. **The unused actions menu and popover are removed** (#1000 CNC-1). CORE-06 now names pickers and date fields only.
4. **A nomination is confirmed only under a confirmed parent** (2026-12-25, replacing the ruling that a candidate of an unconfirmed party is merely hidden). Confirming under an unconfirmed parent is refused, with an offer to confirm the parent too; a parent that loses its confirmation takes along those under it, and an administrator is told how many; a party cannot edit its nomination while it has confirmed candidates (migration `00067`).
5. **A reworded text is shown in a language the project has it in.** The order: the asked language, the project's default, the first offered language that has one, then the shipped text. The page marks the language where the text has an element of its own.

## What a deployment must do

- Rename the Edge Functions' `MASS_MAIL_DAILY_LIMIT` to `DAILY_MAIL_ALLOWANCE`, and Terraform's `mass_mail_daily_limit` to `daily_mail_allowance`.
- Deploy the frontend and the functions together: `mailing-start` now requires the confirmed number of recipients.
- Delete the deployed `send-email` function by hand.
- Confirm the parties and their nominations before upgrading: migration `00067` removes the confirmation of every nomination under an unconfirmed one, and those then have to be confirmed again.

## Left as known

- A person nominated under a party and under its faction is counted once in the party's list and the alliance's number, but both nominations are in the list of all candidates.
- An admin cannot keep the shipped text in one language while another is reworded.
- The new texts in the six languages other than English need a native reader.

## Checks

Build, typecheck, lint and formatting are clean; 5,653 pgTAP tests, all unit tests and 56 integration tests pass.

- **Before the confirmation rule and the merge with v2.18:** the full browser run (`v224-fixed` on `3caee8b84`) gave 1,431 passes and 1 failure, which stopped the 4 tests after it. The failure was in a test; it is fixed, and its whole file (14 tests) then passed.
- **After them:** targeted browser runs, all green: the contestants, pending tasks and project setup pages of the Admin App, the Contestant App's nominations and editing, the voters' lists, the closed project, the content and front pages, branding, and identity-provider sign-in. The first 540 tests of a full run, stopped for time, also passed. The full suite was not repeated.
