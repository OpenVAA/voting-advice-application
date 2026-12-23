# Phase 275: context

**Goal:** in host mode, the Admin App's flows that cross hosts work as they do in single mode (RES-07, ACC-08).
**Decisions:** `275-DISCUSSION-POINTS.md`, D1 to D9, every ★ taken by the operator on 2026-12-23. They are locked.
**Source of the gaps:** B1 and B2 of `../../v2.23-MILESTONE-AUDIT.md`.

## Facts the plans rest on (read in the code on 2026-12-23)

- **F1.** `lib/routes/hostRoutes.ts` serves `/admin` on the central host only and `/contestant` and the voter routes on project hosts only. `projectResolutionHandle.ts` answers a bare 404 for the other class.
- **F2.** `buildRoute` returns a path. `oidcRedirectUri.ts` shows how another host's origin is built: the request's scheme and port, and `centralHostOf(resolution)`.
- **F3.** Cookies are host-only. `routes/contestant/login/email/+page.server.ts` admits `CONTESTANT_GRANTS` only, so `admitSession` signs an administrator out on a project host. The chain `ContestantAppLogin?redirectTo` → `ContestantAppLoginEmail?redirectTo` → the action's `safeRedirectTarget` already returns a visitor to the path they asked for.
- **F4.** `routes/contestant/(protected)/+layout.server.ts` already decides act-as from `getProjectGrants`, and redirects an admin-only user to `AdminAppContestants` and a refused act-as to `AdminAppContestant`, both as paths.
- **F5.** `public.project_domains` is readable only with `project.edit_project_settings`, which a project editor lacks. `public.project_primary_host(uuid)` answers the right host (verified, not archived) and is the service role's alone.
- **F6.** With no project, `passwordLoginAction.ts` (`projectlessAdmission`) and `mailedLink.ts` (`NOTHING_CLAIMED`) claim nothing. `claimAndRefresh` reissues the session after a claim, so the token then lists the new grant.
- **F7.** `public.claim_invitations(uuid)` (last defined in `00040`) claims every open invitation of one project, entity ones included, so it cannot be looped for D7.
- **F8.** `public.admin_recovery_link_request(text)` (`00046`) never answers `sign-in`, and `centralRecovery.ts` drops any answer but `recovery`. `mintAccountLink` and `renderSignInMail` already handle a sign-in link for the Admin App, and create the passwordless user.
- **F9.** Both "Forgot password?" and "No password yet?" on the admin sign-in page lead to the same forgot-password page. After a sign-in link, the Admin App's set-password gate asks for a password.
- **F10.** The next migration here is `00047`. `apps/supabase/supabase/schema/` holds the declarative copy of each function.

## Rules for every plan

- A test is seen failing before its fix. No E2E run beside another heavy job. E2E is targeted; the one full run is CI's at the end.
- Single mode must not change: each frontend change has a unit case showing the same path as today.
- A link to another host is built on the server from the configuration or the database, never from a request value other than scheme and port.
- Comments follow `CLAUDE.md` § Comment Hygiene. User-facing text goes through `t()` in every locale.
- `SupportForm.svelte` is not touched, and both sign-in pages change as little as possible (see the merge notes in the discussion points).
- Commits are atomic, `<type>(275-NN)`, with `[db]` or `[package]` where they apply.

## Plan check (2026-12-23)

An independent check found two blockers and five warnings. Those that change the code were confirmed in the source and are in the plans:

- **The closed Contestant App (plan 04, test 7).** Its maintenance page also hides the sign-in form, so an administrator could not act as a contestant on a project host while it is closed; single mode allows that. In host mode the form is shown to a visitor whose `redirectTo` names a contestant's page. The narrower condition is ours: the check proposed showing the form to everyone.
- **F4 was incomplete (plan 04, test 8).** The entity layout's not-found redirect and the confirm page's Cancel also lead to an Admin App path.
- **SvelteKit refuses a cross-origin redirect** without an `external` list (plan 04).
- **The project is named only in host mode** (plan 04), so single mode's paths stay.
- **The banner's line (D4)** says that the session on this site remains after Exit, since Log out is hidden while acting.
- **The projectless writer** needs the `client` form (plan 03).

It found no hole in the claim, the mails, the admission of administrators on a project host or the exposed primary host.
