# Phase 275: discussion points

**Phase:** 275 Admin Flows Across Hosts (workstream `multi-tenant`, v2.23)
**Written:** 2026-12-23
**Answered:** 2026-12-23 by the operator: every ★, D1 to D9.
**How to answer:** tick a box only to overrule the ★. An item you leave alone takes the ★.

**Already decided (2026-12-23):** both flows are fixed before the close. The central host claims invitations at sign-in, and links go to the right host.

"Central host" is where the Admin App runs. "Project host" is where one project's Voter and Contestant Apps run. All of this concerns host mode; single mode stays as it is.

---

## Acting as a contestant

### D1. How the admin gets a session on the project's host

Sessions are not shared between hosts. New finding: the sign-in page on a project's host refuses anyone who holds only admin grants, so signing in again does not work today either.

- [x] ★ **Sign in once more, on the project's host.** Its sign-in page also admits an administrator of that project, then returns them to the contestant they came for. An administrator who arrives without a contestant to act as is sent back to the Admin App. One extra sign-in per project and browser.
- [ ] **One-time handover.** The Admin App passes a short-lived, single-use token, and the admin is signed in without a second password. Smoother, but it is a new way to create a session: more code, a migration and a security review.
- [ ] **Edit on the central host.** Serve the act-as pages there too. The largest change, because those pages take their project from the host.

### D2. When the project has no verified host

- [x] ★ **Show the two buttons disabled, with a line saying why.**
- [ ] Hide the buttons.

### D3. Where the link opens

- [x] ★ **Same tab**, as in single mode. "Exit" leads back to the contestant's page in the Admin App.
- [ ] A new tab.

### D4. Signing out

Signing out ends the session on that host only, so an admin who signed in on two hosts stays signed in on the other.

- [x] ★ **Accept it.** Say so in the act-as banner's help text and in the Admin App docs.
- [ ] **Signing out ends the admin's sessions everywhere**, their other browsers included.

### D5. The Voter App button on the central sign-in page

No project is chosen there, so the button has nowhere to lead.

- [x] ★ **Hide it on the central host.**
- [ ] Keep it, leading to the deployment's own website (a new setting).

---

## Invited administrators

### D6. How an invited person with no account gets in

- [x] ★ **"No password yet?" on the central sign-in page.** It mails a sign-in link to an address holding an open project admin or project editor invitation. The page answers the same whether or not the address is known. Needs one migration.
- [ ] **Mail the invitation when it is created.** Changes today's rule that an invitation sends nothing.

### D7. What a sign-in on the central host claims

- [x] ★ **Every open project admin and project editor invitation for the confirmed address, in all projects that are not archived.** Contestant invitations are left for the project's own host.
- [ ] Only the project the link names. The link then carries a project, and someone invited to two projects claims them one at a time.

---

## Scope and proof

### D8. The audit's small findings

- [x] ★ **Include the two small ones:** let downstream pages use the call that refreshes a project's locales, and correct the comment that says a failed support notice is retried.
- [ ] Also retry failed support notices. Needs a scheduled job.
- [ ] Leave all of them as debt.

### D9. Tests

- [x] ★ **One new opt-in host-mode project covering both flows**, seen failing first, added to CI's opt-in job. The full suite runs once at the end, in CI.
- [ ] A throwaway test only, deleted afterwards.

---

## Hard to reverse

The ★ of D6 and D7 adds one migration. The one-time handover in D1 adds a way to create a session. The rest can be changed later.

---

## For the next merge into `feat/v2.18-contestant-production`

That branch merged this one on 2026-12-20, before Phases 272 to 274.

- **Support form:** it has its own version (`fa1d5ddf32`: a select for the reason, and the same `vaa-control-edge`). Take that branch's `SupportForm.svelte`, its tests and its fixture. The operator approved the screenshots of this branch's form on 2026-12-23, knowing it has changed there.
- **Migrations:** they are numbered differently there, up to `00052`. This phase's migration is `00047` here and takes a new number at the merge.
- **Sign-in pages:** `routes/admin/login/+page.svelte` and `routes/contestant/login/+page.svelte` were restyled there. Keep this phase's changes to them small.
