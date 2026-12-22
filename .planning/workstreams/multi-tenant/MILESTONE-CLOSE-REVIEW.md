# Multi-Tenant Foundations: reviews before the milestone close

Written 2026-12-22. Every review the phases left for you, in one place. Each point offers options; the one marked ★ is recommended and wins unless you tick another. **Tick a box only to overrule.** Add a note under any point if you like.

Paths below are relative to `.planning/workstreams/multi-tenant/phases/`.

**Already settled, no decision needed:**

- **Reply-To wiring** (`270-VERIFICATION.md`): the handoff says no Supabase root passes `mail_reply_to`. That is out of date: `64d7739bef` (2026-12-20) wired all three roots. Only the value is unset, see R-02.
- **Admin App recovery link on the central host** (`270-VERIFICATION.md`): covered by `central-recovery` in host mode, 6/6. Its test resets the password through the mailed link and signs the admin in.
- **Phase 261**, global contestant users: you ruled on it on 2026-12-13. **Phase 260**: its priorities were built in Phase 267. **Phase 269** Q1: you confirmed it on 2026-12-17.
- **Phase 273**, the two CLAUDE.md sentences: applied in `35c89b3b5`.
- **The operator rounds** (`*-OPERATOR-ROUND.md`): by their own rule, an unticked item stands at its ★. Phase 270.1's round has no ticks at all, so its two most consequential answers are repeated here as R-04 and R-05.

---

**Operator, 2026-12-22: all open points as recommended (★).** R-11 and R-12 were ruled on separately; see each.

---

## A. The close itself

### R-01 Which version number?

`v2.22` belongs to the archived "Faster Tests, CI Tooling and Low-Attention Debt". Closing under it would overwrite that milestone's roadmap archive.

- [ ] ★ **`v2.23`.** Not used in the planning files of the 60 most recently updated branches. The number changes first in ROADMAP, REQUIREMENTS, STATE and PROJECT.
- [ ] Keep `v2.22` in the text and archive by hand under `v2.22-multi-tenant-*`.
- [ ] Another number: ______

### R-02 The deployment's default Reply-To

A project with no contact of its own sends mail with the deployment's default Reply-To, `mail_reply_to`. No tracked root sets it, so today such mail has no Reply-To.

- [ ] ★ **Accept the wiring, and add "set `mail_reply_to` on staging" to the hosted applies of Phase 264.** It needs an address from you at that point.
- [ ] Accept, and leave it unset on staging.
- [ ] Make the input required, so that no deployment can omit it.

### R-03 Run a milestone audit before closing?

- [ ] ★ **Yes, after your answers here are applied.** v2.21 had one. It would check requirements and links between phases, and be written under the new number.
- [ ] No, close on the phase verifications and the 1199/1199 full run.

## B. Behaviour people will notice

### R-04 Who can read support tickets?

Project editors can list, resolve and delete tickets as well as administrators, so they see the reply addresses people type. The publishers' guide and the privacy text say so. (270.1, Q5)

- [ ] ★ **Accept.** No change to the permission matrix.
- [ ] Administrators only. This adds new permissions and a migration, so the milestone would not close yet.

### R-05 A support ticket when nobody has opted in

Notices go to project admins who opted in, and to the project's explicit contact. With neither, no mail is sent; the ticket waits on the Support page marked as having no recipient. (270.1, Q6)

- [ ] ★ **Accept.** A project's tickets never go to someone outside it.
- [ ] Fall back to the deployment's default contact (R-02).

### R-06 What remains of a ticket after 180 days

After a ticket has been resolved for 180 days, its message, reply address, account link and other personal details are erased. The reference, category, status, times and "was the reply address verified" remain. (270.1-14)

- [ ] ★ **Accept.**
- [ ] Also erase the "verified" mark.

### R-07 Bot check on the support form

A submission without a fill time counts as a bot: it is answered as a success, but no ticket is stored. Our form always sends the time, so only other clients are affected. (270.1-01)

- [ ] ★ **Accept.**
- [ ] Store tickets that omit the fill time.

### R-08 Admin password recovery on the central host

Each address can be sent 20 links a day. Two consequences: a mail that fails to send still uses one of the 20, and a stranger can use up someone's 20 by asking repeatedly, at most once a minute. The second is already true of recovery on a project's own site. (272-08, 272-09)

- [ ] ★ **Accept both.**
- [ ] Give the slot back when the mail fails. This needs a migration.

## C. Look and wording

### R-09 Visual check of the support form and the downstream Admin pages

Nobody has looked at these on a phone and a desktop: the support form at its entry points, and the example downstream Admin page with its menu entry and project selection, in light and dark. (270.1 item 2, 271 item 3)

- [ ] ★ **Claude takes the screenshots and you look through them.** It resets this checkout's local database.
- [ ] I'll look at them myself in a running app.
- [ ] Carry it as a Known Gap.

### R-10 Support form translations

I read all seven locales of `support.json`. I found one inconsistency: Swedish uses both "Kontakta support" and "Kontakta supporten". No native speaker is recorded as having reviewed the Danish, Estonian, French, Luxembourgish or Swedish texts.

- [ ] ★ **Use "Kontakta supporten" in both places, and carry a native review as a Known Gap.**
- [ ] Accept the texts as they are, with no gap recorded.
- [ ] Hold the close until native speakers have read them.

## D. Checks and tooling

### R-11 No CI job runs the five opt-in E2E projects

`downstream-fixture`, `central-bank-id`, `central-recovery`, `two-project-isolation` and `edge-host-mode` run only by hand. A change could break host mode or project isolation without CI noticing.

- [ ] ★ **Carry it as debt, with a todo for the next milestone.**
- [x] Add the CI jobs before the close.

**Operator, 2026-12-22: add them now if the runs are not long.** Added as one job, `e2e-opt-in`, in `b8368b1532`. Observed in CI run 51060921242: green, 40 of 40 tests, 9 min 31 s, beside the main E2E job.

### R-12 The sender-name rule exists in three copies

SQL, `@openvaa/app-shared` and the Edge Functions each hold it, because the functions cannot import the package. Each copy has tests, but I found none that compares the three. (270-02)

- [ ] ★ **Accept, and file a todo for one shared list of test cases.**
- [x] Add that test before the close.
- [ ] Accept as is.

**Operator, 2026-12-22: add the integrity test.** Added in `fddcf2562d`: `mailSenderNameRule.test.ts` compares the three copies on every character of the Basic Multilingual Plane and at the length bounds. They agree.

### R-13 The hosted probe fails small projects

`rows.read-whole` proves that reads go past the 1000-row page, so a project with 1000 or fewer nominations always fails it. The workaround, `--check hosts.project`, is documented. (272-13)

- [ ] ★ **Accept the documented limitation.**
- [ ] Report "not applicable" for small projects instead of a failure, before the close.

### R-14 A failed clean-up after a host-mode E2E run

If the run cannot drop its database helper, it warns but keeps its exit status. The next ordinary run drops the helper. (270-08)

- [ ] ★ **Accept.**
- [ ] Make it fail the run with status 9. A one-line change.

## E. Everything else

### R-15 The remaining executor choices

Implementation details, test structure, docs wording and commit layout. The phases recorded each one as reversible. I read the lists and raised above the ones I thought you might want to change. The full lists are in "Pending operator review" of:

| Phase | File |
|---|---|
| 268 | `268-13-SUMMARY.md` |
| 269 | `269-05-SUMMARY.md` |
| 270 | `270-10-SUMMARY.md` |
| 270.1 | `270.1-14-SUMMARY.md` |
| 271 | `271-12-SUMMARY.md` |
| 272 | `272-16-SUMMARY.md` |
| 273 | `273-06-SUMMARY.md` |
| 274 | `274-07-SUMMARY.md` |

Five of them, from Phase 271, are judgement calls made while merging:

- Support shows on the Admin home as well as in the menu.
- Argument condensation offers the project's own languages.
- An imported row is named from whichever language has text.
- The upload-size exemptions are keyed by the new project-aware routes.
- Refusals in the RPC calls are limited to `forbidden` and `invalid`.

Options:

- [ ] ★ **Accept them all.**
- [ ] Accept all except: ______
- [ ] Go through them one by one before the close.

---

## Known Gaps whatever you answer

- **Translations:** no native speaker is recorded as having reviewed the Danish, Estonian, French, Luxembourgish or Swedish support texts (R-10).
- **Requirements:** STATIC-04/05 wait for v2.20's branding work. INFRA-01/02/03 wait for the hosted applies (`264-HUMAN-UAT.md`).
- **Hosted checks:**
  - bank-ID sign-in through the central callback, the hosted smoke and the load run (`272-HUMAN-UAT.md` 1–3)
  - the v2.21 upgrade on staging (`274-HUMAN-UAT.md` 1)
  - the log queries (`270-VERIFICATION.md`)
  - a support notice on a hosted deployment and in a real mail client (`270.1-VERIFICATION.md`)
