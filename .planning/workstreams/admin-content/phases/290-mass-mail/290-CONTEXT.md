# Phase 290 context: Mass mail

**Goal:** an admin mails a filtered group in every language, sees who got it, and nobody gets it twice. Requirements USER-04 to USER-07. Started on the coordinator's go-ahead (2026-12-24), not the operator's own, so the phase waits for the operator's review. Same branch, local test mail only, no pull request, nothing deployed.

## Decisions
- **D-01 The database drives the sending.** Each batch asks for the next one through `pg_net`, as the support notice does, so no browser and no scheduler is needed. The request carries only the mailing's id.
- **D-02 At most once comes before every copy arriving.** A person is marked before the mail is tried and is never tried again when the outcome is unclear; the page lists them as "not known".
- **D-03 The recipients are fixed at the start.** Until then a group given by a search is counted again each time, and the start is refused when it is not the group the admin confirmed.
- **D-04 One limit per project for all mails to many,** set by the deployment (`MASS_MAIL_DAILY_LIMIT`, 10 000 by default), shared with `send-email`, test copies included.
- **D-05 A mail that would lack a name is not sent.** Such people are counted before the start.
- **D-06 A mail starts from the contestants list,** whose filters (Phase 289) name the group.
- **D-07 Administrators' own accounts are left out** (A2); invited people without an account are mailed (A4).
