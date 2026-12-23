# Phase 267: operator round

**Phase:** 267 Per-Project Settings and Admin Contact (workstream `multi-tenant`, v2.22)
**Written:** 2026-12-14, with the plans
**How to answer:** tick one box per item. The ★ box is the research's recommendation, and **every plan is written at the ★**. Leave an item as it is to accept the ★. Each item names the plan and task that change if another box is ticked, so a different answer is a located edit, not a re-plan, unless the item says otherwise.

Plan 267-01's first task reads this file. It stops and hands back only when a non-★ box is ticked whose change is marked **stop** below (a change the plans do not already cover). For every other non-★ box, the executor of the named task applies the named change and records it in its SUMMARY.

Research references are to `267-RESEARCH.md` (Open Questions 1–6, Assumptions A1–A12). Plans: 01 app-shared contract; 02 feature list in SQL; 03 admin contact in SQL; 04 the two re-issued readers and the two-project test; 05 browser policy, data-provider read and the relay's memo; 06 admin-writer methods and the `llm` gate; 07 the relay gate and client errors; 08 the contact in the frontend; 09 the orchestrator's full run.

---

## Open questions

### Q1. Does Phase 267 put the display name and the reply-to on the wire? (research Open Question 1)

The base branch (`origin/akita-ship-wip`) rewrites every Edge Function mail call site; EDGE-03 (Phase 270) owns setting the display name and the reply-to on every mail.

- [x] ★ **No.** This phase stores and validates `mail.senderName`, resolves the contact, and answers both from `public.account_access_mail_settings` (the one per-project read every account mail makes), pinned by pgTAP (plan 267-04). Phase 270 sets the headers after the rebase. No file under `apps/supabase/supabase/functions/` changes in this phase.
  - **This ★ narrows two success criteria's own words.** Criterion 1 reads "the mail sender display name [is] read from the project's stored settings, falling back to the environment or build value"; at the ★ the display name is stored, validated and **available to every mail function in the read it makes**, but no mail carries it yet, so the sender stays `SMTP_FROM` until Phase 270. Criterion 3 reads "Feedback, contact support **and mail reply-to** read one resolved admin contact"; at the ★ feedback and contact support read it, and the reply-to is **answered to the mail functions** (`adminContact` in `account_access_mail_settings`) but not set on a message until Phase 270 (EDGE-03). Confirm both narrowings by leaving the ★ ticked. The phase's verification records CFG-02 and STATIC-01 as met at the ★ with both narrowings named, and Phase 270's EDGE-03 carries them.
- [ ] **Yes, wire them now** in `_shared/mailTransport.ts` (untouched by the base) and the three call sites (rewritten by the base).
  - Change: a new plan touching `apps/supabase/supabase/functions/**` with Deno tests, plus the targeted runs `candidate-mail` and `invitation-contract`, and a known conflict at the rebase. **stop** (a new plan).

### Q2. What does "copied to every opted-in admin" mean for a `mailto:` link? (Open Question 2)

No server sends feedback or contact-support mail today: both are `mailto:` links built by `getEmailUrl`; `/api/feedback` writes a row.

- [ ] ★ (research recommendation; **the operator changed it**, see the third box) **A `cc=` on the `mailto:` links.** An admin's opt-in is consent to be **published** as a project contact, so the opted-in addresses reach anonymous clients by design (as `admin.email` and `admin.copyTo`) and nothing else does (plans 267-03, 267-08).
- [ ] **The copies must stay private.**
  - Change: a server-side contact form that sends the mail (a new route, a rate limit, an Edge Function or SMTP from the frontend server). New scope: **stop**.
- [x] **Operator's answer (2026-12-14): the opt-in is recorded, but an opted-in admin's address is never displayed or sent to any anonymous or user-facing client.** A separate phase of this milestone ("support tickets", number to be set) replaces contact support's `mailto:` with a support form that files a ticket like a pending task, and mails each opted-in admin a notification of every new ticket. The `mailto:` links stay as a secondary fallback only and never carry an opted-in admin's address. **The plans are written at this answer:**
  - Plan 267-03: `private.admin_contact_opt_ins`, `set_admin_contact_opt_in`, its `contact.opt_in` audit row and the A13 trigger stay. The opted-in admins are listed by `private.project_contact_recipients(p)`, which only definer code can execute (the support-ticket phase's notification sender); no API role can. `public.project_admin_contact(p)` answers only the project's explicit `admin.email`. pgTAP 89's leak test asserts that no opted-in admin's address reaches `anon` or a project editor through any public answer, seen red on a planted public reader that answers a recipient.
  - Plan 267-04: `adminContact` in `account_access_mail_settings` is the public contact only (`{"email": <explicit>}` or null), never an opted-in admin.
  - Plans 267-01 and 267-08: the public type is `admin?: { email: string }` (no `copyTo`, P3). `getEmailUrl`, `Feedback.svelte` and `ContactSupport.svelte` are not changed: they read `appSettings.admin.email`, which is the public contact.
  - **This answer narrows criterion 3's and STATIC-01's own words.** Criterion 3 reads "the project's explicit setting, else a project admin's address after that admin opted in, else the static `admin.email`"; STATIC-01 reads "2. a project admin user's address, after that admin opts in" and "Mail sent to the contact (feedback, contact support) is copied to every project admin who has opted in". At this answer the public contact is the project's explicit `admin.email`, else the static `admin.email`; the middle step no longer publishes an admin. The opt-in instead marks the admin as a recipient of the project's support-ticket notifications, which the support-ticket phase delivers; this phase stores the opt-in and the definer-only recipient list, and copies no mail. Plan 267-09 records the narrowing in `REQUIREMENTS.md` against STATIC-01 and names the support-ticket phase as its carrier.

### Q3. Does "analytics off entirely" also stop client-error `$exception` events sent to the provider? (Open Question 3)

- [x] ★ **Yes.** With `analytics.enabled` false, the client-error handler still writes its line to the server's error stream, but nothing is enqueued for the project (plan 267-07 Task 2, through the same memo the relay reads). `client-error-reporting` reads the log, not the provider, so it stays green.
- [ ] **No**: error reporting is operations, not analytics.
  - Change: plan 267-07 Task 2 drops the check in `lib/server/clientErrors/runtime.ts` and its two unit tests; nothing else moves.

### Q4. Where is the explicit project contact stored? (Open Question 4, Assumption A3)

- [x] ★ **`app_settings.settings.admin.email`**, the same path as the static key it overrides, so the settings merge reads it naturally and CFG-03's parity test covers it (plans 267-01, 267-03).
- [ ] **`app_settings.customization.contactEmail`.**
  - Change: plan 267-01 Task 2 adds no `admin` member to `StoredSettingsSchema` and adds `contactEmail` to `storedCustomization.schema.ts` instead, and its parity test (Task 3) drops the `admin` case; plan 267-03 Task 2 reads `customization #>> '{contactEmail}'` in `public.project_admin_contact` and its pgTAP stores the address there.

### Q5. Is the anonymous leak test also an E2E HTML scan? (Open Question 5)

Criterion 4 reads "a test reading the anon-visible settings and responses is seen failing on a planted leak".

- [x] ★ **No E2E.** pgTAP reads every anon-reachable answer as `anon` and as a project editor with project admins opted in (the `app_settings` rows, `get_public_app_settings`, `project_admin_contact`, `private.project_contact_recipients` and `admin_project_people` refused), with a planted public reader that answers an opted-in recipient seen red (plan 267-03 Task 2); and a data-provider unit test asserts the settings the root load serializes carry only the public contact's answer (plan 267-08 Task 1). The suite's delta stays 0.
- [ ] **Also an E2E spec.** One new leaf project fetches `/`, `/contestant/login` and `/contestant/help` as anon and asserts a non-opted-in project admin's address is absent.
  - Change: plan 267-08 gains a Task 3 (a new spec, a new project in `tests/playwright.config.ts`, red first against a planted leak), the delta becomes +1 to +3, and plan 267-09's expected total moves with it.

### Q6. Does an absent `llm` also hide the two feature pages? (Open Question 6)

- [x] ★ **The server refusal (the requirement) plus a 404 page load.** The two LLM form actions refuse with 403 before any work, and each feature's `+page.server.ts` gains a `load` that answers 404 when `llm` is absent, so the page is not offered (plan 267-06 Task 2). The byte-identical `+layout.server.ts` pair is not touched.
- [ ] **The action gate only.**
  - Change: plan 267-06 Task 2 adds no `load` to the two `+page.server.ts` files and drops the two load tests.

---

## Assumptions that are operator choices

### A1. The key names

- [x] ★ `analytics.enabled` (shipped default `true`), `analytics.consentMode` and `analytics.visitIdMode` (absent = the environment's value), `mail.senderName` (absent = the sender `SMTP_FROM` alone), and the explicit contact `admin.email` (Q4).
- [ ] Other names (write them here): ______
  - Change: plan 267-01 Task 2 (schema, type, default), plan 267-04 Task 1 and 2 (the JSON paths in the two re-issued readers and their pgTAP), plan 267-05 (the copy in `storedPublicSettings`), plan 267-07 docs. Mechanical.

### A2. No deployment ceiling on the modes

- [x] ★ A project may store any mode, `free` and `none` included; the deployment's environment is only the default.
- [ ] The deployment caps what a project may choose (for example forbids `free`).
  - Change: a new deployment-wide setting and its reader in `effectiveProjection`. New scope: **stop**.

### A4. Who may opt in to support-ticket notifications

- [x] ★ Only a holder of a direct `(project, admin)` grant on that project. An account or global admin is not a recipient for a project.
- [ ] Account and global admins reaching the project may opt in too.
  - Change: plan 267-03 Task 1 (`set_admin_contact_opt_in`'s authority asks `project.manage_editors` instead of the direct grant) and Task 2 (`private.project_contact_recipients`' live-grant join admits account and global grants that reach the project); `89-admin-contact.test.sql` flips two assertions.

### A5. The order of opted-in admins (informational after the Q2 answer)

- [x] ★ By `opted_in_at`, then user id. After the operator's Q2 answer this orders only the notification recipients `private.project_contact_recipients` lists; no opted-in admin is ever the public contact, so the order decides nothing a visitor sees.
- [ ] Another order (write it here): ______
  - Change: plan 267-03 Task 2, the recipients' `ORDER BY` and one `89` assertion.

### A13. An opt-in ends with the admin's last direct grant on the project (plan check W4)

- [x] ★ **Deleted with the grant.** An AFTER DELETE trigger on `public.grants` deletes the user's `admin_contact_opt_ins` row for a project when the deleted row was a `(project, admin)` grant on it and the user holds no other `(project, admin)` grant there. A re-granted admin is not a recipient until they opt in again (consent is given per grant, not per person). Plan 267-03 Task 2 adds the trigger and a re-grant assertion in `89`.
- [ ] **Accept it**: consent persists across a re-grant; the opt-in row stays and the live-grant join alone hides a revoked admin.
  - Change: plan 267-03 Task 2 drops the trigger, its function and its control, and flips the re-grant assertion in `89` (the re-granted admin is a recipient again with no new opt-in); the threat register's T-267-27 becomes `accept`.

### A6. Only confirmed, non-placeholder addresses are recipients

- [x] ★ An opted-in admin whose address is unconfirmed or on the identity-provider placeholder domain (`private.is_placeholder_email`) is left out.
- [ ] Any address is a recipient once its holder opts in.
  - Change: plan 267-03 Task 2 drops two predicates and flips two `89` assertions.

### A7. The two writes are audited

- [x] ★ `project.features` (plan 267-02, by the `record_project_audit` trigger) and `contact.opt_in` (plan 267-03, written by `set_admin_contact_opt_in`), each address-free.
- [ ] Not audited.
  - Change: plans 267-02 Task 2 and 267-03 Task 1 drop the audit call, the constraint entry and their `83` assertions.

### A8. Who reads the feature list

- [x] ★ Any caller holding `project.read_structure` on the project (project admins and editors, account and global admins); `anon` is refused with 42501 before any existence check.
- [ ] `anon` may read it too.
  - Change: plan 267-02 Task 2, the grant on `project_features` and its `anon` assertion in `88`; the `07` census adds it to the anon list.

### A9. The deployment default of the feature list

- [x] ★ A column `private.deployment_settings.default_features text[] NOT NULL DEFAULT '{llm}'`; no bootstrap input, no environment variable. A deployment that wants another default sets it with SQL as the owner.
- [ ] A bootstrap input (`infra/scripts/bootstrap-deployment.sql` variable).
  - Change: plan 267-02 Task 1 also edits `bootstrap-deployment.sql` and `infra/scripts/check-bootstrap.sh` (one assertion), as 262 did for `default_served_entity_types`.

### A10. When the relay fails closed

- [x] ★ Only when no value has ever been read for the project (a cold start with the database unreachable drops that project's analytics); after one good read, a failed refresh keeps the last good value. The relay waits for the project's first read up to a bound of 10 s (`firstReadTimeoutMs`), far above a slow read on a loaded host, so a slow first read delays the first batch's 204 rather than dropping it (the browser's batch does not wait on the answer). A first read that exceeds the bound is treated like a failed one: that batch is dropped and the late answer serves the next. The trade-off: a fully stalled database at a cold start costs each first request up to 10 s of an open relay request, never a dropped event of a project whose read succeeds within the bound. Plan 267-05 Task 3 pins the bound with unit cases just under and just over it.
- [ ] Fail open (send under the environment's modes) when nothing is known.
  - Change: plan 267-05 Task 3, the memo's no-value answer; plan 267-07 Task 1's "unknown project → 204 with nothing read" test flips. This weakens CFG-04 for a project with analytics off during an outage.

### A11. No new user-facing string

- [x] ★ The `llm` refusal reuses the actions' existing `{ type: 'error', error }` body (`'Feature not enabled'`), which the pages render as they already do; the page load answers SvelteKit's 404. No message key, no seven-locale text.
- [ ] A localized refusal message.
  - Change: plan 267-06 Task 2 adds one key in all seven locales with the catalogue guards. **stop** (a new task with the i18n guards).

### A12. No general settings writer in the admin writer

- [x] ★ The admin writer gains only `setProjectFeatures`, `getEnabledFeatures` and `setAdminContactOptIn`. A downstream writes stored keys (`analytics.*`, `mail.senderName`, `admin.email`) with a plain `app_settings` update under row-level security, as today.
- [ ] A typed settings writer too.
  - Change: new scope. **stop**.

---

## Choices the plans make that the research left to the planner

### P1. The relay's read takes the project as an argument

- [x] ★ `SupabaseDataProvider.getPublicAnalyticsSettings(projectId)` passes the stamp's project as `p_project_id` to `get_public_app_settings`, so the memo is keyed by the project the request was stamped with and reads that project, whatever project the provider was built for (Phase 265 reroutes the stamp).
- [ ] It reads the provider's own project (`this.projectId`), and the memo refuses (answers nothing) when the two differ.
  - Change: plan 267-05 Task 2, the method's signature and one unit test; plan 267-05 Task 3, the memo's read.

### P2. The audit action names

- [x] ★ `project.features` and `contact.opt_in`.
- [ ] Other names (write them here): ______
  - Change: plans 267-02 Task 2 and 267-03 Task 1 (the constraint and the writers) and `83`.

### P3. Where the project's contact lives in the type

- [x] ★ (revised for the operator's Q2 answer: no `copyTo`) `DynamicSettings` gains an optional `admin?: { email: string }` with no shipped default. `email` is required whenever the member is present (the public contact always sets it, and an optional `email` would make `{ ...staticSettings, ...dynamicSettings }` unassignable to `AppSettings`). `StoredSettingsSchema.admin` accepts `email` alone (an `admin.copyTo` is an unknown key and refused), and the parity test compares the stored `admin` with `Partial<NonNullable<DynamicSettings['admin']>>`.
- [ ] A frontend-only intersection on `AppSettings`.
  - Change: plan 267-01 Tasks 2 and 3 and plan 267-08 Task 1 (`lib/types/global.d.ts` instead of `dynamicSettings.type.ts`).

### P4. Four SQL plans in sequence

- [x] ★ The one migration (`00032_per_project_settings.sql`, number provisional) is created by plan 267-02 and extended by 267-03 and 267-04, each extension refreshing its manifest sha in the same commit.
- [ ] Written once, at the end.
  - Change: plans 267-02 to 267-04 merge. **stop** (re-plan).

---

## Informational (no choice)

- **Bank-ID enablement and message overrides** get no key (CFG-02's own text): plan 267-04 adds a two-project pgTAP test of the stored registration modes and the mail overrides, and documents the two caveats of CONFIG-AUDIT § 4 (disabling the mode stops registration, not sign-in of an existing identity; enabling it on a deployment with no provider configured offers a flow that fails).
- **No `instance/` text is left to move** (CONFIG-AUDIT § 4 item 4); CFG-02's fifth bullet is met by that finding.
- **The v2.20/v2.21 key check** (roadmap rule) was made by the research: neither branch plans `analytics.enabled`, `consentMode`, `visitIdMode`, `mail`, an `admin` member or a feature list. Plan 267-01 Task 1 re-checks it on the current refs.
- **Expected E2E delta: 0.** No spec, project or fixture changes (criterion 2: "no fixture change"). Plan 267-09 judges the full run against `266-full`, 1034.
