# Admin app

The Admin App, under `/admin`, holds tools for the people who run an election's VAA. It has the contestant screens, where the project's candidates and parties are looked up and their accounts fixed, and three experimental tools built on language models: argument condensation, question info generation and a jobs monitor for both.

## Access

- **Availability.** The app is shown only when the data adapter supports it and the `access.adminApp` app setting is on; otherwise its layout shows a "not supported" or "not accessible" message.
- **Login.** `/admin/login` posts to its own server action, which signs in with the shared `passwordLogin` helper (the same one the [Contestant App login](/developers-guide/contestant-app/login-and-password-reset#login) uses). The user's access token must carry one of `ADMIN_GRANTS`: an `admin` grant at `global`, `account` or `project` scope, or an `editor` grant at `project` scope. The database gives a project editor the project's edit capabilities. Any other user is signed out again. Under the form, "Forgot Password?" and "I have not set a password yet" lead to `/admin/forgot-password`, which asks for a mail whose link lands in the Admin App and leads to `/admin/email-sent`; a recovery link lands on `/admin/password-reset`, where a signed-in user sets a new password and is led to the Admin home. A link the Admin App asked for that cannot be used lands on the login page, which says so. See [Recovery in the Admin App](/developers-guide/contestant-app/login-and-password-reset#recovery-in-the-admin-app).
- **A contestant in the Admin App.** A signed-in user whose grants in this project open only the Contestant App is sent from any protected Admin App page to the Contestant App's home, still signed in. Any other user the protected load does not admit is signed out.
- **Protected pages.** The pages under the `admin/(protected)` route group pass a server load that admits a session holding one of `ADMIN_GRANTS`, before it reads anything else, and then runs the Admin App's gates: its one gate asks a user with no password to choose one, in the shared set-password view, before any page is shown. A user who also holds an entity editor grant is admitted, so such a user uses both apps. A request whose page data reads no session goes to the login page. A failed read of the user's data signs nobody out: when no session is left, as after a sign-out elsewhere, it goes to the login page, and otherwise it shows the error page. Any other user is signed out and returned to the login page, and when that sign-out fails, the error page is shown, unless in the browser no session is left, which returns them to the login page.
- **Log out.** The header's Log out signs the user out and returns them to the login page. A sign-out that worked removes the Contestant App's drafts from the browser, as one made in another tab does; one that failed keeps them. See [Logout](/developers-guide/contestant-app/login-and-password-reset#logout).
- **Actions and endpoints.** Each tool's form action, and each `/api/admin/jobs/**` endpoint, verifies the session with the auth server and then checks the admin role again before doing any work.

The database's row-level security decides what an admin may read or write (see [Authentication and authorisation](/developers-guide/backend/authentication)). The Admin App has no editor for app settings or app customization; those are changed in the database.

## Contestants

`/admin/contestants` lists the project's contestants, and `/admin/contestants/<entityType>/<entityId>` opens one of them. Both are reached from the Admin home and the admin menu. They are for the holders of `project.edit_entities` on the project, a project admin and a project editor alike; a candidate, and an admin of another project, are refused the pages, every action on them and the database functions behind them.

- **The list.** A Candidates tab and a Parties tab, 50 rows a page, searched, filtered and paged on the server. The search matches the names in every stored locale, the election symbols, the external id, the accounts' real addresses and their masked identifiers. The filters narrow by account state (none, invited, signed in, made by the identity provider), by confirmation, by election and by constituency. The address bar holds the tab, the search, the filters and the page, so a list can be linked to. Each row shows the account state, whether the contestant is confirmed, its first address (with `+n` for more), its masked identifier, its external id and one nomination cell per election.
- **The account fixes.** The contestant page shows each account's support summary: the address and whether it is confirmed, whether a password is set, the sign-in method, the last sign-in and the language. From it an admin changes an address, which is confirmed at once and announced to both addresses by a notice mail (see [Email](/developers-guide/backend/email#the-address-change-notice)); mails a Contestant App sign-in link, or copies one after a warning that it signs in whoever opens it; reveals an identity-provider account's full identifier; removes an account's access to the contestant and invites a new address; and re-issues an unclaimed invitation to a changed address. A link is sent or copied under the same per-address throttle as the links a contestant asks for. The account operations run in the [`contestant-admin`](/developers-guide/backend/edge-functions#contestant-admin) Edge Function, which alone reads the auth users and the identifiers.
- **The entity fields.** The names (per locale for a party, keeping the locales not edited), the portrait and the confirmation. Clearing or setting the confirmation goes through a dialog that says what voters will see.
- **The version guard.** Every entity write carries the `updated_at` the page read. A save over a row written since is refused with `OV007`; the page says so and reloads, so every form shows the current row and carries its version, and the admin makes the change again over it. The contestant's own saves are guarded the same way, so an admin's change and a contestant's draft never overwrite one another silently: the side that saves second is told the row changed and saves again. A contestant sees an admin's change on their next navigation inside the entity, without a reload.
- **The history.** Each write and each privileged read (an address change, a link, a reveal, a detach, an invitation, a field save, a confirmation) is a row of `admin_audit_log`, which names the acting admin and the column names written, never their values. The page shows the contestant's history with the acting admin's address.

## Tools

The home page, `/admin`, links to the contestants and to the tools. A fourth link, factor analysis, is shown disabled and has no page.

Both generation tools run as jobs. Starting one records a job, runs it on the server with the admin's own session and stores the generated results in the questions' `custom_data`. They call OpenAI through `@openvaa/llm`, with the API key from the `LLM_OPENAI_API_KEY` server variable; without it a job fails.

### Argument condensation

`/admin/argument-condensation` condenses the comments candidates wrote with their answers to a question into short lists of arguments, such as the arguments for and against. The admin chooses an election and the questions, or all opinion questions applicable to the election. The work is done by the [`@openvaa/argument-condensation`](https://github.com/OpenVAA/voting-advice-application/tree/main/packages/argument-condensation) package.

### Question info

`/admin/question-info` generates background for questions: definitions of the terms a question uses, info sections, or both. The admin chooses an election, the questions, the language and the operations, and may add section topics, custom instructions and context for the questions. The work is done by the [`@openvaa/question-info`](https://github.com/OpenVAA/voting-advice-application/tree/main/packages/question-info) package.

### Jobs

`/admin/jobs` shows the running and finished jobs with their progress and messages, and lets the admin abort one job or all of them. The list of running jobs is kept in the frontend server's memory, so it is lost when the server restarts and is not shared between server instances. Each finished, failed or aborted job is also written to the `admin_jobs` table.

## Packages

- [`@openvaa/llm`](https://github.com/OpenVAA/voting-advice-application/tree/main/packages/llm): the language-model wrapper both tools use.
- [`@openvaa/argument-condensation`](https://github.com/OpenVAA/voting-advice-application/tree/main/packages/argument-condensation): condensing arguments.
- [`@openvaa/question-info`](https://github.com/OpenVAA/voting-advice-application/tree/main/packages/question-info): generating question info.

Each package's README describes its own design.
