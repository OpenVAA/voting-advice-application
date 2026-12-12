# Phase 209 — deferred items

## 209-01: a lost Sign in click in `admin-account-flows` (observed once, not caused by 209-01, root cause not found)

- **Run:** `tests/e2e-runs/209-01-perm-closed-project` (first covering run of 209-01, tree at `5b2a6ee3d`), wrapper exit 1, non-void: 392 passed, 1 failed, 533 did not run (the failure's dependants).
- **Test:** `[admin-account-flows] admin-account-flows.spec.ts:161` "a project admin who forgot the password resets it in the Admin App and signs in with the new one", at its last step: `adminLoginPage.login(email, CHOSEN_PASSWORD)` then `expectAdminHome()` timed out on `/admin/login`.
- **What the trace shows** (`tests/playwright-results/admin-account-flows-the-Ad-7ffb2-d-signs-in-with-the-new-one-admin-account-flows/trace.zip`, kept in the run's artifacts): after the refused old-password POST (400) and a fresh `page.goto('/admin/login')`, both fields were filled before hydration; Playwright's click waited about 3 s for the submit button to become enabled (the page's script had loaded), found it visible, enabled and stable, and performed the click. No request followed: no `POST /admin/login` in the trace's network log or in the dev server log, no native navigation, no console error, and the button never entered its loading state (the `use:enhance` submit callback did not run). The DOM snapshots before and after the click show the button enabled.
- **Not 209-01's change:** 209-01 changes no frontend file; the failure is client-side, before any request reaches the server or the database.
- **Reproduction attempts:** `--project admin-account-flows` alone (`209-01-admin-account-flows-1`) 27/27 green; 26 scripted attempts against a dev server (fill before hydration, then click; the refused-then-retry sequence; the page module, the login icon module and `loginError` each delayed by 3 s) all posted. The second covering run, `209-01-perm-closed-project-2`, was 926/926 green with every per-project count equal to `208.1-full`.
- **Leading hypothesis (unproven):** the button was disabled again for a moment between Playwright's enabled check and the dispatched click (86 ms apart, under the 3-worker load), so the browser dropped the click on a disabled submit button. What would flip `canSubmit` back is not identified.
- **Needed:** a root-cause fix under the project's no-flaky rule. Candidates to examine: what can reset the login page's `email` or `password` state after hydration (the `Input` email kind's `onMount` commit and the password kind's getter/setter binding), and whether `adminLoginPage.login` should assert the posted request rather than only the click.
  status: acknowledged

## 209-16: the Pending tasks search placeholder promises a constituency search

- `adminApp.pendingTasks.search.placeholder` reads "Name, party or constituency" (en; the other six catalogues say the same), but `admin_pending_tasks` matches only the requested names and their key, the contestants' names, the parties' names and a name request's names (`509-admin-nomination-review-rpcs.sql`, the `haystack` columns). A search by a constituency name finds nothing.
- **Needed:** either reword the placeholder in the seven catalogues ("Name or party") or add the members' constituency names to the haystack, with a pgTAP case in `73-admin-pending-tasks`. Not done in 209-16, which changes no code (see `209-OPERATOR-DECISIONS.md` § 209-16).
  status: acknowledged
