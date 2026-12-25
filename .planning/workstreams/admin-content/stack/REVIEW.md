# Review of the v2.24 stack, and its fixes

The findings are in the review comments of #997 to #1010; each pull request also has a comment on its fixes.

## The operator's decisions (2026-12-24)

"Accept all recommendations except 4 no 5 the lang available."

1. **Announcements are mailings** (#997 DB-7). An announcement is a mailing of kind `announcement` with a fixed text and shares the recipients, batches, daily limit and "nobody twice" rule. The separate claim table and function are gone.
2. **`send-email` is removed** (#999 BEH-1), with `resolve_email_variables` (migration `00064`).
3. **The unused actions menu and popover are removed** (#1000 CNC-1). CORE-06 now names pickers and date fields only.
4. **A candidate whose party is not confirmed is hidden from voters**, against the recommendation. A nomination is public only when it, its entity and everything above it are confirmed (migration `00063`). The admin texts, warnings and the official list follow.
5. **A reworded text is shown in a language the project has it in.** The order: the asked language, the project's default, the first offered language that has one, then the shipped text. The page marks the language where the text has an element of its own.

## What a deployment must do

- Rename the Edge Functions' `MASS_MAIL_DAILY_LIMIT` to `DAILY_MAIL_ALLOWANCE`, and Terraform's `mass_mail_daily_limit` to `daily_mail_allowance`.
- Deploy the frontend and the functions together: `mailing-start` now requires the confirmed number of recipients.
- Delete the deployed `send-email` function by hand.
- Confirm the parties before upgrading, or their candidates disappear from the results.

## Left as known

- Anonymous reads of candidates take up to about twice as long as before in a project with 5,200 nominations (0.27 to 0.85 s against 0.16 to 0.4 s), the cost of decision 4.
- A person nominated under a party and under its faction is counted once in the party's list and the alliance's number, but both nominations are in the list of all candidates.
- An admin cannot keep the shipped text in one language while another is reworded.
- The new texts in the six languages other than English need a native reader.

## Checks

Build, typecheck, lint and formatting are clean; 5,599 pgTAP tests, all unit tests and 56 integration tests pass. The full browser run gave 1,431 passes and 1 failure, which stopped the 4 tests after it. The failing test had picked an announcement left in the database by an earlier run; that test is fixed, and its whole file (14 tests) then passed. The full suite was not repeated after that change to the test. The full run is `v224-fixed` on `3caee8b84`.
