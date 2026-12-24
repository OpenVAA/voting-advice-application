# Support tickets: audit of feedback and contact support, and a proposed phase

Date: 2026-12-14. Branch `feat/multi-tenant-foundations` (workstream `multi-tenant`, v2.22). Nothing was changed in the tree. The audit is a static reading. One thing was executed: a Node copy of `getEmailUrl`, to confirm finding F-02. Every claim about code cites `path:line` in this tree.

Severity scale: **Critical** means it defeats an operator requirement or loses data, **High** means a user-visible failure or a data or privacy defect with a plausible trigger, **Medium** means a defect or a WCAG 2.1 AA gap with a bounded effect, **Low** means hygiene, wording or dead code.

---

## 1. Feedback and contact support audit

### 1.1 The surface as it is

**Feedback (voters, contestants, admins).**

- `FeedbackModal` is mounted once in the root layout (`apps/frontend/src/routes/+layout.svelte:33`, `:230-233`, `:267-268`). The voter and contestant navigation open it (`VoterNav.svelte:97-98`, `ContestantNav.svelte:204-206`). `FeedbackPopup` is pushed by `startFeedbackPopupCountdown` (`appContext.svelte.ts:319-333`).
- `Feedback.svelte` has a 0–5 star rating, a textarea and two buttons. `submit()` (`Feedback.svelte:104-128`) calls `ctx.sendFeedback`, which builds a fresh `SupabaseFeedbackWriter` in the browser (`appContext.svelte.ts:310-314`, `lib/api/feedbackWriter.ts:12-14`).
- `UniversalFeedbackWriter.postFeedback` (`universalFeedbackWriter.ts:12-19`) fills in `date`, `url = window.location.href` and `userAgent`. `SupabaseFeedbackWriter._postFeedback` (`supabaseFeedbackWriter.ts:22-33`) inserts directly into `public.feedback` through PostgREST with the publishable key, scoped to the adapter's project. It **throws** on error and never returns a non-success result.
- **Storage.** `public.feedback` (`107-feedback.sql:78-95`) has `project_id` (nullable, ON DELETE SET NULL), `rating`, `description`, a client-supplied `date`, `url`, `user_agent` and `created_at`. A CHECK requires a rating or a description. There is no user, entity, locale, app or status column.
- **Write gates.**
  - The RLS policies `anon_insert_feedback` and `authenticated_insert_feedback` are `WITH CHECK (true)` (`302-rls.sql:1501-1508`).
  - `enforce_feedback_project` refuses a NULL or archived project (`107-feedback.sql:173-204`).
  - `check_feedback_rate_limit` admits 5 inserts per 5 minutes per client-address bucket (`107-feedback.sql:102-158`). The bucket is keyed through `private.feedback_client_ip`, which uses `client_address_bucket` (`109-deployment-settings.sql:87`) when `behind_cloudflare` is true.
  - pgTAP 34, 35 and 61 cover the project guard and the rate-limit key and retention.
- **Read.** `admin_select_feedback` and `admin_delete_feedback` (`302-rls.sql:1513-1542`) require `feedback.read` or `feedback.manage`. The matrix gives both to global, account and project admins **and project editors** (`301-auth-functions.sql:147-226`). **No Admin App page reads feedback.** No route under `apps/frontend/src/routes/admin/(protected)/` refers to it, so feedback is readable only through Studio or SQL.
- **`/api/feedback`** (`routes/api/feedback/+server.ts:9-16`) uses the *server* feedback writer, which exists only when `staticSettings.dataAdapter.type === 'local'` (`lib/server/api/feedbackWriter.ts:8-16`). The shipped type is `'supabase'` (`staticSettings.ts:12-13`), so the route answers 500 "No server feedback writer available". Nothing calls it: `ApiRouteDataFeedbackWriter` (`apiRouteFeedbackWriter.ts:6-13`) is never constructed.
- **Fallback when sending fails.** The form switches to `status = 'error'` and shows `feedback.error.message`, then a `mailto:` built by `getEmailUrl` with `body: description` (`Feedback.svelte:150-156`, `:213-227`). It goes to `appSettings.admin.email`. Today that is the static `admin.email` (`staticSettings.ts:4-6`, shipped as the placeholder `first.last@openvaa.org`). The modal also shows this address in the default state (`Feedback.svelte:206-211`).
- **Tests.**
  - Unit: `supabaseFeedbackWriter.test.ts` only. There is no `Feedback.svelte` test and no `getEmailUrl` test.
  - E2E: `voter-journey.spec.ts:1633-1690` (open, cancel keeps state, send, reset), `voter-journey-mobile`, `contestant-journey` and `perm-show-feedback-survey` (popup). The fixture `feedbackDialog.fixture.ts` isolates the rate-limit bucket per request.
  - **No test drives the error path or the `mailto:` fallback, and no axe scan opens the feedback modal or popup.**

**Contact support (Contestant App, account screens, Admin App sign-in screens).**

- `ContactSupport.svelte` renders a button, or a sentence with an inline link. It leads to the Help page's `#support` anchor (`action='help'`, Contestant App only), or to a `mailto:` to `ctx.appSettings.admin.email` with a fixed subject and no body except `getEmailUrl`'s metadata (`ContactSupport.svelte:79-98`).
- **Uses:**
  - `contestant/help/+page.svelte:46` (email)
  - `EmailSentPanel.svelte:115` (sentence; contestant and admin `email-sent`)
  - `PasswordResetScreen.svelte:66`
  - `ReadFailure.svelte:91`
  - `NotEditableNote.svelte:66`
  - `NothingToEdit.svelte:73`
  - the profile page's locked-name note (`(nominated)/profile/+page.svelte:494-499`, email)
  - `nominations/+page.svelte:490`
  - `register/identity-provider/error/+page.svelte:93`, `:113-117`
- **Not used** on `contestant/login` (only a Help link, `login/+page.svelte:199`), on the root error page (`routes/+error.svelte`, which offers no support at all), or anywhere in the Voter App (voters only have the feedback modal).
- **Tests:** `ContactSupport.svelte.test.ts` (link targets, sentence sanitising) and fixtures in five contestant specs. `contestant-a11y.spec.ts:197` asserts a `mailto:` href.

### 1.2 Findings

| ID | Sev. | Where | Finding | Recommendation |
|----|------|-------|---------|----------------|
| F-01 | **Critical** (vs. the new requirement) | `267-OPERATOR-ROUND.md:24-30` (Q2 ★), `267-03-PLAN.md` must-haves, `267-08-PLAN.md:24`, `:41`, REQUIREMENTS `STATIC-01` (`:172-178`) and `EDGE-03` (`:82`), ROADMAP 267 criteria 3–4 (`:179-180`) | Phase 267 as planned (not yet executed) treats an admin's opt-in as consent to be **published**. `project_admin_contact` answers the first opted-in admin as `email` and the rest as `copyTo` to `anon`. `Feedback.svelte` shows `admin.email` as text (`:206-211`, `:221-224`), and both components put the opted-in admins in `cc=` of the `mailto:`. `account_access_mail_settings.adminContact` becomes the mail **Reply-To** (EDGE-03), which every recipient sees. The operator now requires that an opted-in admin's address is never shown to users. | Amend 267 **before it executes** (its operator round is still open). The opt-in means "send me support-ticket notifications". The anon-visible contact, the `mailto:` target and the Reply-To are the explicit project contact, else the static `admin.email`, and never an opted-in admin. Drop `copyTo` from the browser settings. See § 2.11. |
| F-02 | **High** | `lib/utils/email.ts:34-40` | `getEmailUrl` **loops forever** when the subject plus the metadata (URL and user agent) alone exceed 1900 encoded characters. Once the body has been trimmed to `''`, `substring(0, -10)` stays `''` and `mailto.length > 1900` never becomes false. Reproduced in Node with a 1,800-character `location.href`. The error fallback and every `ContactSupport` compute it eagerly (`Feedback.svelte:207`, `:222`; `ContactSupport.svelte:79`), so a long URL freezes the tab exactly where support is offered. | Budget the parts: the message first, then compact context, then drop metadata, and return a `{ href, truncated }` result. Add unit tests that cover a long URL, multi-byte text and the exact limit. |
| F-03 | **High** | `Feedback.svelte:150-156`, `:174`, `:196`; `email.ts:35`; `messages/*/feedback.json` `error.emailIntro` | The fallback **loses what the user gave**, although the copy says "Any feedback you already wrote is automatically included in the email": (a) the **rating is never put in the body**; (b) the body is **silently truncated** (≈1,700 ASCII characters, and only ≈280 for text in `ä`-heavy or non-Latin scripts, measured, because each such character encodes to 6+ bytes); (c) blank lines and indentation are collapsed (`/(\n *)+/g`); (d) in the error state the textarea is `disabled`, so in most browsers the text cannot be selected or copied for a user with no mail client. | Make it `readonly` rather than `disabled`. Add a "Copy message" button. Put the rating in the body. Never truncate silently: say so and offer the copy. Fix the copy text in all 7 locales. |
| F-04 | **Medium** | `Feedback.svelte:104-108` | `submit()` falls through after `onCancel`: with `status` `'sent'` or `'error'`, pressing the main button ("Thanks…"/"Close") closes the modal **and sends the feedback again**. In the popup the same happens through `FeedbackPopup.svelte:44-47` (`canSubmit` stays true after sending). This produces duplicate rows, and a hidden retry in the error case. | `return` after `onCancel`. Make retry an explicit action. Add a unit test that counts writer calls. |
| F-05 | **Medium** | `Feedback.svelte:109-127`; `supabaseFeedbackWriter.ts:30` | The writer **throws** on error, but `submit()` only `.then`s it. The rejection is unhandled (the client error reporter catches it as a `rejection`), and the user sees the error only after the 5 s `ERROR_TIMEOUT`. On the failure path the timeout is not cleared, so `onError` fires twice. A success after 5 s flips `error` back to `sent` after the user may already have mailed the text. (`feedbackDialog.fixture.ts` documents the 5 s stall as a known flake cause.) | Use `try/await/catch`, with one state machine and a timeout that is cleared on every settlement. Add a unit test. |
| F-06 | **Medium** (probable; not observed at runtime) | `Feedback.svelte:159`, `:232-250`; `Button.svelte:239-248` | The `<form>` has no `onsubmit`, and `Button` renders `<button>` with **no `type`**, so Send and Cancel are submit buttons. With HTML semantics, a click submits a GET form to the current URL with `?rating=N` (the radio is named `rating`, `Feedback.svelte:173`). SvelteKit treats that as a client-side navigation, which **replaces the page's query string**. | Use `<form onsubmit={preventDefault}>` and `type="button"` on Cancel. Add an E2E assertion that `page.url()` is unchanged after sending. Run it first to confirm the finding. |
| F-07 | **Medium** (WCAG 4.1.3) | `Feedback.svelte:205-227`, `:238-244` | The sending, sent and error states are conveyed only by the button's changing label and a `<p>` that appears. There is no `role="status"`/`aria-live` region, and focus stays on a button whose name changes to "Close". | Add a polite status region, plus `role="alert"` for the error. Move focus to the error message with its recovery actions. |
| F-08 | **Medium** (WCAG 3.3.2 / 1.3.1) | `Feedback.svelte:193-202` | The textarea is labelled by `aria-label` and a placeholder only, with no visible label. It also has no `maxlength` or counter. | Add a visible `<label>` and `maxlength` with a live counter, matching the database cap (F-10). |
| F-09 | **Medium** (privacy) | `universalFeedbackWriter.ts:15`; `email.ts:26-27`; `ContactSupport.svelte:79-88` | The **full `location.href`**, query and fragment included, is stored in `feedback.url` and written into every `mailto:` body. The modal is global, so it is open on `/auth/*`, contestant and OIDC pages, whose URLs can carry one-time tokens or codes. The client error reporter deliberately never reads the URL (`clientErrors/reporter.ts:10`). | Record the **route id** and typed ids instead of the URL, the same vocabulary the client error reporter uses. |
| F-10 | **Medium** (abuse) | `107-feedback.sql:78-95`; `302-rls.sql:1501-1508` | Nothing caps the length of `description`, `url` or `user_agent`. `rating` is unchecked (the comment at `:81` says so), and `date` is client-chosen. An anonymous caller can store PostgREST-body-sized rows, 5 per bucket per 5 minutes, across rotating IPv6 /64s. No per-project ceiling exists. | Add CHECKs (`rating BETWEEN 1 AND 5`, a description of at most 4,000 characters, a url of at most 2,048, a user agent of at most 512) and a per-project hourly ceiling. Set `date` from the server, or clamp it. |
| F-11 | **Medium** | `routes/admin/(protected)/` (no feedback page) | Feedback is **write-only** from the product's point of view: admins and editors hold `feedback.read`, but no Admin App surface lists it. | Out of this phase's core, but the support queue (§ 2) should leave room for a read-only feedback view (Q12). |
| F-12 | **Medium** | `ContactSupport.svelte:79-88` | The support `mailto:` carries **no context**: no project, entity, app, locale, error or ticket reference, only Date, URL and UA. Support must ask back, and a user who cannot sign in has nothing to quote. | This is the reason for the phase. The form carries the context (§ 2.10). |
| F-13 | **Medium** | `routes/+error.svelte:23-33`; `contestant/login/+page.svelte:199` | The root **error page offers no way to reach support**. The contestant login offers only the Help page, which has the email at the bottom. Users who need support most (an app error, or unable to sign in) have the longest path to it. | Put the support form's entry point on `+error.svelte`, on the contestant and admin login and forgot-password screens, and in the Voter App's navigation. |
| F-14 | **Medium** (tests) | `tests/tests/specs/a11y/*`; no `Feedback.svelte.test.ts`, no `email.test.ts` | There is no axe scan of the feedback modal or popup in any state, no E2E test of the failure path, and no unit test of `getEmailUrl`. F-02 to F-06 would all have been caught. | Add component and unit tests, an E2E test with `page.route(..., abort)`, and an axe scan of the open dialog in its default and error states. |
| F-15 | **Low** (WCAG 2.4.6 / 4.1.2) | `FeedbackPopup.svelte:54` | The popup dialog's accessible name is `t('privacy.title')` ("Privacy"), not feedback. | Use `feedback.popupTitle` (or `feedback.title`) as the title. |
| F-16 | **Low** (l10n, multi-tenant) | `messages/*/feedback.json:13` | `popupTitle` hard-codes the app name ("the Election Compass", "vaalikoneesta", …) instead of `{appName}`/`dynamic.appName`, so every project's popup names the same product. | Interpolate the project's app name. |
| F-17 | **Low** | `Feedback.svelte:210`, `:223`; `ContactSupport.svelte:110` | `target="_blank"` on `mailto:` leaves an empty tab in some browsers and gives no "opens in new window" cue. | Drop `target` on `mailto:` links. |
| F-18 | **Low** | `ContactSupport.svelte:79-88` | The `mailto:` is a `$derived` with no dependency on the location, so the `Date:` and `URL:` lines are frozen at first read and go stale after a client-side navigation. Outside the Contestant App the subject names the **Admin App** (`t('adminApp.login.appSubtitle')`) whatever the app is. | Compute the link at click time. Name the app from `appType`. |
| F-19 | **Low** (dead code, local-mode DoS) | `routes/api/feedback/+server.ts`; `apiRouteFeedbackWriter.ts`; `localServerFeedbackWriter.ts:5-11`; `localServerAdapter.ts:47-62` | The route is dead in the shipped adapter. In `local` mode it writes any JSON body, with no limit and no rate limit, to a new file on disk. SRV-1 on `akita-ship-wip` deletes static-file mode. | Delete the route and the API-route writer with SRV-1, or in this phase if SRV-1 has landed. |
| F-20 | **Low** | `staticSettings.ts:4-6` | The shipped `admin.email` is the placeholder `first.last@openvaa.org`. A deployment that does not override it sends every fallback mail to a non-existent address. | Have the startup or config check warn when the placeholder is served. |
| F-21 | **Low** | `appContext.svelte.ts` / `Feedback.svelte:107` | `setFeedbackStatus('received')` is written before the send succeeds, so a failed send also suppresses the popup for good. This is acceptable, but it is undocumented. | Document it, or write it only on success. |

**What is good and should be kept.**

- The rate-limit design, including the trusted `cf-connecting-ip` rule shared with `access_caller_take`.
- The archived-project guard.
- Address-free RLS with no anon SELECT.
- Cancel keeps the typed state, and E2E pins that.
- Testid-anchored fixtures.
- `EmailSentPanel`'s escaping and sanitising.
- `ContactSupport`'s sentence mode with sanitised translation HTML.

### 1.3 Recommendations in short

1. Amend Phase 267's opt-in semantics now (F-01). This decides whether the new phase is possible as the operator wants it.
2. Fix `getEmailUrl` (F-02, F-03) and the feedback form's state machine (F-04 to F-08) inside the new phase. They are the same code the support form will reuse, so fixing them twice is waste.
3. Stop sending full URLs (F-09) and cap the feedback columns (F-10). Both belong in the support phase's single migration.
4. Add the missing tests (F-14) as part of the phase's negative controls.

---

## 2. Proposed phase: support tickets

### 2.1 Placement

★ **Phase 270.1: Support Tickets**, inserted after 270 (decimal insertion as used before, e.g. 157.2 and 165.1). Phase 274 adds it to its "Depends on", and Phase 273's two-project spec gains one ticket assertion. The milestone's requirement count goes from 47 to 57 (SUP 10). The alternative, Phase 275, would leave the sign-off phase not last. See Q1.

### 2.2 Goal

A voter, a contestant (signed in or not) and an admin can ask for help from inside the app without leaving it. The request becomes a support ticket that carries who, where and what went wrong, and project admins work through tickets as they do pending tasks. The admins who opted in are told by mail without their address ever reaching a user. When the app itself is failing, the user's typed message is never lost: it survives a reload and is carried into the fallback email.

### 2.3 Requirements (draft, REQUIREMENTS.md style)

### Support tickets (SUP)

- [ ] **SUP-01**: A support ticket is stored per project, written only through one RPC that the anonymous and the signed-in roles may call, and refused for an archived project:
  - the server sets the project, the time, the status `open` and, for a signed-in caller, the user (`auth.uid()`). It never takes them from the body;
  - an entity is recorded only when the caller holds a grant on it, and is dropped otherwise;
  - the client's context (SUP-08) is validated against a closed vocabulary and capped in size;
  - no API role can read or write the table directly.
- [ ] **SUP-02**: An anonymous write cannot be used to flood the queue, the admins' mailboxes or third parties:
  - a per-caller limit keyed by `private.client_address_bucket`;
  - a per-project hourly ceiling;
  - length caps;
  - a honeypot field and a minimum fill time;
  - no mail is ever sent to an address the user typed;
  - no answer says whether a typed address has an account.
- [ ] **SUP-03**: Admins handle tickets as they handle pending tasks:
  - `admin_support_tickets(p_project_id, …)` and `admin_support_tickets_across(p_project_ids, …)` answer one page oldest first with the pending-task envelope (`rows`, `total`, the working set, `may_resolve`), gated on `feedback.read`;
  - one resolve RPC closes, reopens or marks spam in bulk under `feedback.manage`, comparing a row version;
  - every resolve is audited without an address;
  - the admin writer has typed methods and typed refusals;
  - the Admin App has one single-project Support page built from the pending-tasks components. Any multi-project view stays downstream.
- [ ] **SUP-04**: When a ticket is filed, every project admin who has opted in, and the project's explicit contact if set, receives one notification mail with the ticket's details and a link to it in the Admin App:
  - each recipient gets their own message;
  - the mail is sent from the deployment sender with the project's display name;
  - it is sent at most once per ticket;
  - a project with no recipient sends nothing, and the ticket waits in the queue.
- [ ] **SUP-05**: An opted-in admin's address never reaches a user:
  - not in the settings, an RPC answer, the page HTML, a `mailto:` link, a form response, or a header of any mail sent to anyone else;
  - the `mailto:` fallback goes only to the project's explicit contact or the static `admin.email`.
- [ ] **SUP-06**: One support form replaces the `mailto:` as the primary action of every contact-support entry point. It is added to the error page, the contestant and admin sign-in, forgot-password and email-sent screens, and the Voter App's navigation:
  - it works anonymously and signed in;
  - it shows the user the context it will send;
  - it answers with a ticket reference;
  - it passes the WCAG 2.1 AA axe gate in each state;
  - it ships in all seven locales.
- [ ] **SUP-07**: The user never has to retype their message:
  - the draft is kept per project in session storage until a ticket is filed;
  - when filing fails or times out, the text stays editable and selectable, with a retry, a copy button, and a `mailto:` whose body starts with the message and ends with a compact context;
  - truncation is never silent;
  - the `mailto:` builder always terminates;
  - the form works on the error page and when the app's data could not be read.
- [ ] **SUP-08**: A ticket's context is a closed vocabulary (§ 2.10):
  - it never holds the page's full URL or query, a cookie or token, a voter's answers or matches, or an IP address;
  - client errors are attached only in the client error reporter's scrubbed form.
- [ ] **SUP-09**: Ticket personal data has a stated lifetime:
  - the message, the reply address, the user agent and the context of a resolved ticket are erased after the retention period;
  - holders of `feedback.manage` can delete a ticket;
  - the privacy text says what a ticket holds and for how long.
- [ ] **SUP-10**: The feedback form's defects found by the audit are fixed:
  - a press after sending does not send again;
  - a failed send is reported at once, in a live region;
  - sending does not navigate;
  - the error state keeps the text copyable and includes the rating in the fallback;
  - the popup has its own accessible name;
  - the feedback columns are capped;
  - feedback no longer stores the full URL;
  - the dead `/api/feedback` route is gone once SRV-1 is on the base.

### 2.4 Success criteria (ROADMAP style)

**Success Criteria** (what must be TRUE):

1. **Filing and recording.**
   - An anonymous voter and a signed-in contestant each file a ticket from the support form. It appears in the Admin App's Support page with its project, app, route id, locale, build and category, and for the contestant with the user and the entity.
   - pgTAP shows that a user id in the body is ignored and that an entity the caller holds no grant on is not recorded. Each check is seen failing with its guard removed.
2. **Write limits.**
   - Past the per-caller limit, past the per-project ceiling, with an over-long message or into an archived project, the RPC answers a coded refusal and writes nothing.
   - `anon` and `authenticated` can neither insert into nor select from the table directly.
   - pgTAP covers each case, and the limit is seen failing when removed.
3. **Notification.**
   - Filing a ticket in a project with two opted-in admins, one admin who has not opted in and one revoked admin delivers exactly two messages in Mailpit, each with a single recipient and the ticket's details.
   - A second delivery attempt for the same ticket sends nothing.
   - A ticket in a project with no recipient sends nothing and stays open.
4. **No address leak.**
   - Read as `anon` and as the reporter, these hold no opted-in admin's address: the settings, every RPC answer, the form's response, the HTML of the Voter App, the contestant login and Help pages and the error page, every `mailto:` href, and the headers of the notification mail.
   - The test is seen failing against a planted resolver that publishes the opt-in.
5. **The message survives failure.** With the ticket write blocked (aborted, 500, and slower than the timeout):
   - the typed text stays in the form and can be selected;
   - retry files it once;
   - Copy copies exactly the text;
   - the `mailto:` goes to the explicit contact or the static `admin.email`, and its body begins with the typed text;
   - a reload keeps the draft;
   - a message longer than the link's budget is announced as shortened, with the copy offered;
   - a `getEmailUrl` call with a 3,000-character URL returns, and the unit test is seen hanging or red before the fix.
6. **The queue.**
   - The Support page lists, searches, pages, and bulk-resolves tickets.
   - A user without `feedback.read` is refused, and one without `feedback.manage` sees no action.
   - `admin_support_tickets_across` is pinned equal to the per-project call for one project.
   - Every resolve leaves an address-free audit row.
7. **Entry points and quality.**
   - The support form is reachable from the error page, the contestant and admin sign-in and email-sent screens, the Help page and the Voter App's navigation.
   - Every new string exists in all seven locales.
   - The axe gate passes on the form's default, sent and error states.
   - The feedback fixes of SUP-10 each have a test seen failing before the fix.
8. **Two projects.** A ticket filed in one project is invisible in the other's queue and notifies only its own admins. That assertion is added to Phase 273's spec, or, if 273 has closed, to this phase's own two-project pgTAP.

The phase closes on a green full E2E run.

### 2.5 Dependencies

- **Phase 265** (request-scoped project): the support writer, like the feedback writer (RES-02 names it), must take the request's project. RES-02's list gains "support writer".
- **Phase 266**: the pending-task envelope and its `_across` sibling, the wider audit log (`private.audit_append`, the action constraint), and the admin writer's typed-refusal pattern.
- **Phase 267**: `private.admin_contact_opt_ins`, `set_admin_contact_opt_in` and the opt-in revocation trigger (A13). These must first be **amended** (§ 2.11). The explicit contact (`settings.admin.email`, Q4 of 267) and `mail.senderName` come from 267 too.
- **Phase 268** (soft): the notification mail's locale is drawn from the project's locale subset.
- **Phase 270**: the Edge Functions serve every project, the sender display name and the per-project logging (OBS-01). The notification function is written on the shared mailer and settings reader that 270 makes per project.
- **The `akita-ship-wip` rebase**: 267-RESEARCH Finding 4 records that the base rewrites every Edge Function file (`account-access/index.ts` +50/-156, its `sendMail` moving to a new `_shared/mailer.ts`; a new `_shared/mailSettings.ts` becomes the single reader of `account_access_mail_settings`). A new function written before the rebase would be written against code that is about to disappear. SRV-1 on the same base deletes the dead `/api/feedback` writer (F-19).
- **Wave split inside the phase.** The database, the RPCs, the queue page, the form and the fallback (SUP-01 to 03 and 05 to 10) need only 265, 266 and 267. They can be planned and built while 270 runs. SUP-04's Edge Function is the last wave and waits for 270 and the rebase. One migration, numbered at merge in wave order.

### 2.6 Who sends the notification

The candidates:

- **The frontend server sends the mail.** ✗ It has no SMTP configuration (`apps/frontend/src/env.ts` declares no `SMTP_*`), and ruling 4 (one shared sender, EDGE-03) puts mail in the Edge Functions. Adding SMTP secrets to the frontend would create a second sender.
- **The browser calls an Edge Function that writes with the service role and mails** (the `account-access` shape). This is possible, but it breaks the standing rule "writes go through the caller's own session, never the service role". It makes the ticket only as durable as the function. It also adds an anonymous entry point to a function family the base is rewriting.
- ★ **The browser files the ticket through a PostgREST RPC under its own session, and an `AFTER INSERT` trigger enqueues a `pg_net` call to a new server-to-server Edge Function `support-notify`, authenticated by the secret key.**
  - The precedent is the storage-cleanup triggers, which already read `supabase_url` and `secret_key` from private settings (`400-storage.sql:12-34`), locally and when deployed.
  - The function claims the ticket with `UPDATE … SET notified_at = now() WHERE id = $1 AND notified_at IS NULL RETURNING …`, which makes delivery idempotent.
  - It reads the recipients through one service-role-only definer function: opted-in admins joined to a live `(project, admin)` grant with a confirmed, non-placeholder address, plus the explicit contact.
  - It sends one message per recipient with no Reply-To other than Q8's, and logs the project id (OBS-01).
  - The ticket is durable even if mail fails. A failed notification leaves `notified_at` null, and the queue shows it.
  - Nothing anonymous can call `support-notify`.

### 2.7 What to reuse from feedback, and whether to share a table

**Reuse:**

- The rate-limit rule: `client_address_bucket` and `behind_cloudflare`. ★ Generalise `private.feedback_rate_limits` into a keyed limiter (`feedback:` or `support:` prefixes) instead of copying it.
- The archived-project guard pattern.
- The adapter-writer shape: a fresh `SupabaseSupportWriter` per request, beside `SupabaseFeedbackWriter`.
- The status state machine and the fallback block of `Feedback.svelte`, extracted after the SUP-10 fixes into a shared `SendFallback` piece, together with the fixed `getEmailUrl`.
- The E2E rate-limit isolation fixture.
- `ContactSupport`, which keeps its props (sentence, button, Help link). Its email action opens the form instead of a `mailto:`.

**Separate table** (★, Q3). Feedback is an anonymous, immutable rating that nobody answers. A ticket has a lifecycle (open, resolved or spam), a reporter who may be identified and a reply address, notification state, and a retention rule. Merging them would put personal data and a status on the rating rows, and would make the anonymous feedback policy carry ticket semantics. They share the limiter and the permissions, not the table.

**Permissions** (★, Q5). Reuse `feedback.read` (list) and `feedback.manage` (resolve, delete). The R2b ruling forbids touching the matrix, and these two are the only "user messages" permissions. Note the consequence: project **editors** hold both (`301-auth-functions.sql:225-226`), so editors can see tickets, reply addresses included.

### 2.8 Anonymous and signed-in reporters

- **Voter (always anonymous).**
  - The fields are a category, the message, and an optional "email me the answer" address, stated as used only to reply.
  - No account is linked.
  - The context holds the selected elections and constituencies but never answers or matches.
- **Contestant, signed in.**
  - The server sets `reporter_user_id`.
  - The entity is taken from the client (`selectedEntity`) but kept only if the caller holds a grant on it.
  - The reply address is prefilled with the account's address and can be edited. ★ It becomes the notification's Reply-To only when it equals the account's confirmed address (Q8).
- **Contestant who cannot sign in** (the main case).
  - The form is anonymous, with "the address you use to sign in" as the reply address.
  - ★ The server **never** links it to an account, and never answers differently whether the address exists. Linking would let anyone file "as" a candidate and would be an existence oracle.
  - The admin sees it marked *unverified* and looks the person up themselves.
  - The context carries what the failing screen knows: the identity provider's error class, which email-sent wording was shown, and the read-failure kind.
- **Admin who cannot sign in.** The same anonymous path, reached from the Admin App's sign-in and email-sent screens. Tickets go to the project's opted-in admins, which may include the reporter's peers.
- **No account mail to the reporter** (★, Q9). A confirmation sent to a typed address would turn the form into a mail cannon aimed at third parties. The answer is the on-screen ticket reference, a short non-sequential code shown alongside the uuid.

### 2.9 Abuse protection for an anonymous write

- **Per caller.** N tickets (★ 3) per 10 minutes per `client_address_bucket` per project, through the generalised limiter. An IPv6 address is bucketed by its /64.
- **Per project.** A ceiling (★ 30 per hour) above which the RPC refuses with a coded "try again later" and the form switches to its fallback. This protects the queue and the admins from one bot behind many addresses. Notification mail has its own ceiling (★ 10 per project per hour). Beyond it, tickets still land, and one "N more tickets are waiting" digest is sent when the window ends, or nothing is sent (Q7).
- **Shape.**
  - The message is 1 to 4,000 characters, the category is an enum, the reply address is at most 254 characters with a format check, and the context JSON is at most 4 KB with closed keys.
  - Control characters are stripped.
  - The notification puts user text only in the body as plain text (HTML-escaped in the HTML part). No user text goes into a header, and the subject is a template plus the ticket code.
- **Bots.** A hidden honeypot field, and a minimum time between the form opening and filing (★ 3 s). The RPC answers a refused bot exactly as it answers success, without writing, so the bot learns nothing. There is no CAPTCHA upstream (★, Q10). A Turnstile or hCaptcha seam is a Future Requirement.
- **No oracle.** There are no existence answers about projects, addresses or accounts. An unknown or archived project gets one refusal code.
- **Mail to third parties.** None (§ 2.8).

### 2.10 The proposed context

**Set by the server:**

- `id`
- `project_id`
- `created_at`
- `status`
- `reporter_user_id` (`auth.uid()`; ON DELETE SET NULL)
- `entity_type` and `entity_id`, when verified
- `notified_at`
- `resolved_at`
- `resolved_by`
- `resolution_note`
- `version`

**From the client, validated:**

| Field | Shape | Why |
|-------|-------|-----|
| `category` | enum: `sign-in`, `registration`, `profile`, `nominations`, `results`, `technical-error`, `accessibility`, `other` | triage |
| `message` | 1–4,000 chars | the request |
| `reply_email` | optional, format-checked | the answer |
| `app` | `voter` / `contestant` / `admin` | triage |
| `route_id` | SvelteKit route id, the client error reporter's pattern | where, without tokens |
| `locale` | one of the project's locales | reply language |
| `build` | `BUILD_PATTERN`; plus static `appVersion.version` | which release |
| `user_agent` | ≤ 512 chars | browser issues |
| `viewport` | `w×h` integers | layout issues |
| `client_time` | ISO timestamp (shown beside the server time, never trusted) | clock skew |
| `election_ids`, `constituency_ids` | ≤ 5 uuids each, the voter's or contestant's selection | data issues |
| `error_status` | the error page's status (400–599) | app errors |
| `failure` | closed enum: read-failure kind, the identity-provider error class, the email-sent wording | the failing screen |
| `client_errors` | ≤ 5 reports in the `clientErrorReport.ts` vocabulary (type, redacted engine message, route id, ≤ 5 same-origin frames), from the page's reporter | "the app is suffering from errors" |
| `signed_in`, `has_password` | booleans | sign-in triage |

**Never included:**

- the full URL, query or fragment (tokens on `/auth/confirm`, OIDC `code` and `state`);
- cookies or session tokens;
- **a voter's answers, matches or filters** (political opinions, a special category under GDPR Art. 9);
- analytics or visit ids;
- the IP address (only the limiter's transient bucket holds it);
- application-composed error messages (the scrubber's rule);
- the opted-in recipients.

The form shows this list to the user under "Details sent with your message" (GDPR Art. 13 transparency).

### 2.11 Amendments this phase needs elsewhere

1. **Phase 267 (before it executes; its operator round is still open).**
   - Flip Q2's ★ to "opt-in = receive support-ticket notifications, never published".
   - `private.project_admin_contact` answers only the explicit contact to every non-service caller.
   - `copyTo` and the `cc=` of 267-08 are dropped.
   - The leak test's planted fault becomes "a resolver that publishes an opted-in admin".
   - Opt-in storage, `set_admin_contact_opt_in`, the revocation trigger and the audit action all stay as planned.
   - ROADMAP 267 criterion 3 reads "explicit setting, else static `admin.email`", and criterion 4 reads "an opted-in admin's address reaches no client".
2. **STATIC-01.**
   - Replace step 2 and the "copied to every opted-in project admin" sentence with: "Project admins who opt in are notified of support tickets (SUP-04); their address is never published."
   - The resolved contact is the explicit setting, else the static `admin.email`.
3. **EDGE-03.** The Reply-To is the explicit contact, else the static `admin.email`, **never an opted-in admin** (a Reply-To header is displayed to every recipient).
4. **RES-02.** Its adapter list gains the support writer.
5. **Phase 273.** Its spec gains the two-project ticket assertion (criterion 8).
6. **Phase 274.** Its "Depends on" gains 270.1. CLOSE-01's skills list gains `components` (the form) and `database` (the ticket table).

### 2.12 Open questions (★ = recommended)

- **Q1. Number and place.**
  - ★ 270.1 (inserted after 270, before 271–274).
  - Alternatively 275, with 274 renumbered or left not-last.
- **Q2. What an opt-in means** (the conflict with 267's Q2 ★).
  - ★ One consent, "notify me of tickets", never published. 267 is amended before it runs (§ 2.11).
  - Alternatively, two consents, "publish me" and "notify me". This is more flexible, but it contradicts the operator's "address never displayed".
- **Q3. One table with feedback?**
  - ★ Separate `public.support_tickets`, sharing the limiter, the permissions and the form machinery.
  - Alternatively, `feedback` gains `kind`, a status and a reporter. That means fewer objects but mixed privacy classes.
- **Q4. The queue.**
  - ★ A separate RPC pair with the pending-task envelope, and a Support page built from the pending-tasks components (AdminTable, BulkActionBar, RowActions). The upstream gets a single-project page, and the combined view is downstream.
  - Alternatively, a `support` kind inside `admin_pending_tasks` and `_across`. It would show in one list, but it changes a pair pinned equal by pgTAP 87 and mixes two authorities (`project.edit_entities` and `nomination.confirm` versus `feedback.read`).
- **Q5. Permission.**
  - ★ `feedback.read` and `feedback.manage`, which needs no matrix change (R2b). Editors see tickets.
  - Alternatively, new `support.*` enum values, which touches the matrix and is ruled out by R2b.
- **Q6. Transport.**
  - ★ An RPC write, then a `pg_net` trigger, then `support-notify` (§ 2.6).
  - Alternatively, the browser calls an anonymous Edge Function that writes with the service role.
- **Q7. Who is notified, and when no one has opted in.**
  - ★ Opted-in project admins plus the explicit contact. With none, no mail is sent, the ticket waits, and the Admin App home shows the open count. Beyond the mail ceiling, one digest is sent.
  - Alternatively, fall back to the static `admin.email`, the deployment operator, who would then receive every project's tickets.
- **Q8. Reply-To on the notification.**
  - ★ The account's confirmed address for a signed-in reporter. A typed address is shown in the body marked unverified, with no Reply-To.
  - Alternatively, always the typed address (convenient, but a phishing aid).
- **Q9. A confirmation mail to the reporter.**
  - ★ None. The on-screen reference is enough.
  - Alternatively, only to a signed-in reporter's confirmed address.
- **Q10. CAPTCHA.**
  - ★ None upstream: limits, honeypot and minimum fill time. A CAPTCHA seam becomes a Future Requirement.
  - Alternatively, Turnstile now, which needs a per-deployment secret and is a third-party script on voter pages.
- **Q11. Retention.**
  - ★ The personal fields of resolved tickets are erased 180 days after resolution, by a lazy purge on each new ticket's insert (the precedent is `feedback_rate_limits`' cleanup) plus an operator-callable purge. Open tickets are kept.
  - Alternatively, a scheduled job (no `pg_cron` in the stack today), or a per-project setting.
- **Q12. Feedback in the Admin App.**
  - ★ Out of scope. The feedback modal's email paragraph links to the support form instead of showing an address. A read-only feedback list becomes a Future Requirement (F-11).
  - Alternatively, a Feedback tab on the Support page.
- **Q13. Where the draft lives.**
  - ★ `sessionStorage`, keyed by project. It survives a reload and a return from the mail app in the same tab, it is cleared on filing, and it is not kept on shared devices across sessions.
  - Alternatively, `localStorage` with an expiry.
- **Q14. "My tickets" for a signed-in contestant.**
  - ★ No, not in this phase.
- **Q15. Answering from the Admin App (two-way messages).**
  - ★ No. Admins reply by mail. The ticket keeps a resolution note.
- **Q16. The notification's locale.**
  - ★ The project's default locale, within 268's subset.
  - Alternatively, each recipient's stored preferred locale.
- **Q17. Should the explicit project contact also be on `ContactSupport`'s `mailto:` fallback when 267 stores none?**
  - ★ Yes: the explicit contact, else the static `admin.email` (the operator's stated rule). F-20's warning makes a placeholder visible.

### 2.13 Plan sketch (for the planner; not binding)

1. **Database (wave 1, after 267).**
   - The table, the filing RPC, the generalised limiter and the feedback CHECKs.
   - The queue and resolve RPCs, the recipients definer, the `pg_net` trigger (with its target function a no-op until wave 4) and the audit actions.
   - pgTAP for every refusal, with negative controls. One migration.
2. **Adapters (wave 2).** The support writer, the admin-writer methods, the typed refusals and the app-shared schemas.
3. **Frontend (wave 2–3).**
   - The fixed `getEmailUrl` and the feedback fixes (SUP-10).
   - The shared fallback, the support form, its entry points and the context collector (wired to the client error reporter).
   - The Support page, the translations and the axe states.
   - The E2E specs: filing, failure fallback and leak scan.
4. **Edge Function (wave 4, after 270 and the rebase).** `support-notify` on the base's mailer and settings reader, Deno tests, and the Mailpit E2E (criterion 3).
5. **Orchestrator.** The migration-number re-check, the targeted-run record, and the phase-closing full run.
