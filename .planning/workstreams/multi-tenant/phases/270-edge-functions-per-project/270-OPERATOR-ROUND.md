# Phase 270: operator round

**Phase:** 270 Edge Functions per Project (workstream `multi-tenant`, v2.22)
**Written:** 2026-12-17, with the plans, while the operator was away (no discuss-phase; `270-CONTEXT.md` is in assumptions style)
**How to answer:** tick one box per item. The ★ box is the recommendation, and **every plan is written at the ★**. Leave an item as it is to accept the ★. Each item names the plan and task that change if another box is ticked, so a different answer is a located edit, not a re-plan, unless it says **stop**.

Plan 270-01's first task reads this file. It stops and hands back only when a non-★ box marked **stop** is ticked. For every other non-★ box, the executor of the named task applies the named change and records it in its SUMMARY.

**Hard to reverse, and therefore stop items wherever they appear:** applying the Terraform change to a hosted deployment (Q9), and any change to the full suite's edge runtime mode (Q10). The ★ answers themselves are reversible: the one migration adds a function and changes no table; the log format and the mail headers are code; the module change is inert until an operator applies it.

References: `270-RESEARCH.md` (findings F1–F9, assumptions A1–A2, pitfalls P1–P7), `270-CONTEXT.md` (decisions D-01–D-20). Plans: 01 served-project and origin core; 02 mail identity and structured log core; 03 `project_primary_host`, migration `00044`, pgTAP `96`; 04 `account-access`; 05 `send-email`, `contestant-admin`, `identity-callback`'s call line; 06 frontend server logs; 07 deployment wiring; 08 `edge-host-mode` E2E; 09 docs; 10 orchestrator close.

---

## Open questions

### Q1. The scheme and port of a host-mode origin (EDGE-02)

`project_domains` stores a bare host. A link needs a scheme, and locally a port.

- [ ] ★ **`SITE_URL`'s scheme and port, the stored primary host.** Hosted: `https://<host>`. Local: `http://<label>.localhost:5173`, which the local `*.localhost:5173` redirect entries admit. One rule for every environment, no new variable (plan 270-01 Task 1).
- [ ] **Always `https://<host>`, no port.**
  - Change: plan 270-01 Task 1, `projectOrigin` drops its `SITE_URL` argument and two cases flip; plan 270-08 cannot mail an admitted link locally (no `https://*.localhost` entry), so its origin assertion moves to a unit test and the spec checks only From and Reply-To. Not stop.
- [ ] **A new deployment variable for the tenant scheme and port.**
  - Change: a new optional variable in plans 270-01, 270-07 (template, Terraform, docs) and 270-09. Not stop.

### Q2. How a function reads a project's primary host (EDGE-01)

- [ ] ★ **A new SQL function `public.project_primary_host(p_project_id uuid) RETURNS text`**: the primary host when it is verified and the project is not archived, else NULL; `service_role` only; pgTAP pins the four NULL cases and the refusal of `anon` and `authenticated`. Migration `00044` (the phase's one), pgTAP `96`; the v2.21 rebase renumbers them to `00046` and `97` (plan 270-03).
- [ ] **A PostgREST read of `project_domains` and `projects` from the function**, with the rule written in TypeScript. No migration.
  - Change: plan 270-03 is not executed (its SUMMARY says why); plan 270-01 Task 2's lookup becomes a two-table read in the Deno wiring module and a unit test pins the filter; plan 270-10 drops the migration checks. Not stop.

### Q3. `single` mode and a pinned project that has a primary host

- [ ] ★ **Keep `SITE_URL`'s origin in `single` mode**, whatever `project_domains` holds. A v2.21 deployment, which has no domain rows, and one that has added a row behave the same; the frontend's single-mode origin is `ORIGIN`, the same value (plan 270-01 Task 2).
- [ ] **Use the primary host when the pinned project has one, else `SITE_URL`.**
  - Change: plan 270-01 Task 2, the single branch also calls the lookup; two cases added; plans 270-04/05 read the host in both modes. Not stop.

### Q4. The reply-to of a project with no explicit contact (EDGE-03, STATIC-01)

STATIC-01's contact is the project's explicit contact, else the static `admin.email`. The functions cannot read the static settings (they are compiled into the frontend).

- [ ] ★ **A new optional function variable `MAIL_REPLY_TO`**, set to the deployment's static `admin.email`: the explicit contact wins, else `MAIL_REPLY_TO`, else no Reply-To (today's mail). The Supabase module sends it from a new optional variable `mail_reply_to`; `functions/.env.example` sets the local static default (plans 270-02 Task 1, 270-07).
- [ ] **No Reply-To without an explicit contact**: replies go to the From address, the deployment sender. Narrows EDGE-03's "the project's admin contact" to the explicit contact.
  - Change: plans 270-02 and 270-07 drop `MAIL_REPLY_TO`; plan 270-08's project B asserts no Reply-To; plan 270-10 records the narrowing in REQUIREMENTS against EDGE-03. Not stop.
- [ ] **A database-side default contact** (`private.deployment_settings.default_contact`, written by the bootstrap).
  - Change: **stop**. A second migration change (re-issuing `account_access_mail_settings`), a bootstrap variable and its parity guard.

### Q5. How the display name is put on the From header

- [ ] ★ **nodemailer's address object** `{ name, address }`, with `address` the bare address parsed from `SMTP_FROM`; nodemailer quotes and encodes the name. `SMTP_FROM` without a display name configured is sent as written (plan 270-02 Task 1).
- [ ] **A hand-built header string** `"<name>" <address>`.
  - Change: plan 270-02 Task 1's `mailIdentity` returns a string and quotes the name itself; its unit cases change accordingly. Not stop.

### Q6. The functions' log line format (OBS-01)

- [ ] ★ **One JSON object per line**, `{"fn", "msg", "project"?, …detail}`, so Supabase's log explorer and a log drain can group by `project`. Every existing fixed message is kept as `msg` (plan 270-02 Task 2).
- [ ] **Keep the text prefix**, `<fn>: <message> {"project": …, …}`.
  - Change: plan 270-02 Task 2 keeps the prefix and only adds the members; plan 270-09's query example parses the suffix. Not stop.

### Q7. How a frontend server log line gets its project (OBS-01)

- [ ] ★ **The server logger's sink adds it**, reading `getRequestEvent().locals.projectId` when a request is in scope, and writes one JSON line per record; the nine raw `console.error` calls in server code go through `log.error`; a unit guard fails on a new raw write (plan 270-06).
- [ ] **Each call site passes `project` itself.**
  - Change: plan 270-06 Task 1 drops the sink enrichment and adds the field at every `log.*` call in server code; the guard also checks that each server `log.*` call names `project`. Not stop.
- [ ] **Keep the default inspected-object output** and enrich only.
  - Change: plan 270-06 Task 1, the sink keeps `console.error(record)` / `console.info(record)`; plan 270-09's CloudWatch example is replaced by a text filter. Not stop.

### Q8. The central host's Admin App mail in `host` mode

On the central host a request has no project (265 hand-over), so an anonymous admin recovery request there has nothing to name.

- [ ] ★ **Out of this phase.** The functions refuse a request without a served project, as today; the central-host recovery path is recorded as a gap for Phase 271/272 and downstream. An admin recovers on a tenant host's Admin App (RES-06), and the link lands on that origin (plan 270-10 records the gap in STATE).
- [ ] **Design it now** (for example the link lands on the central host with `/admin/<project>`).
  - Change: **stop**. A new frontend flow and an `APP_NEXT` change: new scope.

### Q9. How a deployment's functions learn the mode

- [ ] ★ **The Supabase module sends `PROJECT_RESOLUTION=host` exactly when `tenant_zone` is set**, the rule the frontend-service module already applies to the task, so the two runtimes cannot disagree; no root changes; **nothing is applied in this phase** (plan 270-07).
  - Applying it is an operator touchpoint: a deployment whose functions switch to host mode refuses its project until that project has a verified primary host. If you want it applied to staging now, tick the stop box below.
- [ ] **A separate module variable `project_resolution`.**
  - Change: plan 270-07 Task 1 adds the variable and its validation and sends it when set; a root that sets `tenant_zone` must set both. Not stop.
- [ ] **Apply it to staging in this phase.**
  - Change: **stop** (hard to reverse in effect: staging's mail stops until its project has a verified primary host). A hand apply on the operator's machine with the Terraform gates, after a primary host row exists.

### Q10. How the two-project checks of criteria 3 and 4 are run

The full suite runs the functions in `single` mode, where only the E2E project is served.

- [ ] ★ **A standalone, API-only Playwright project `edge-host-mode`**, collected only under `PLAYWRIGHT_EDGE_HOST_MODE` (the `analytics-consent-free` pattern), run as `FRONTEND_PORT=5173 PLAYWRIGHT_EDGE_HOST_MODE=1 tests/scripts/e2e-run.sh --run-dir … --project edge-host-mode`, with the edge runtime alone in host mode. The full suite's count is unchanged; the final plan makes a third run, `270-full-edge-host` (plans 270-08, 270-10).
- [ ] **Unit level only**: the composed headers and the log lines for two projects with a fake transport; no Mailpit.
  - Change: plan 270-08 is not executed; plan 270-02 adds a two-project transport-capture test; plan 270-10 drops the third run and records criterion 3's "checked in Mailpit" as narrowed. Not stop.
- [ ] **Run the whole suite's edge runtime in host mode.**
  - Change: **stop** (every mail spec's project would need a verified primary host; the host-mode harness is Phase 273's).

### Q11. `identity-callback` and OBS-01's "every Edge Function call"

- [ ] ★ **It gains the per-call line only** (`fn`, `event: "call"`, `project` when the body names a uuid, `status`), through `makeLog`; its six existing error lines and their privacy constraints are not touched (plan 270-05 Task 3).
- [ ] **Leave it to Phase 272**, which rewrites the callback path.
  - Change: plan 270-05 Task 3 is not executed; plan 270-10 records OBS-01's call line as met for the three mailing functions and carried by Phase 272 for `identity-callback`. Not stop.

---

## Decisions recorded without a question

- The refusal keeps each function's existing answer and position (D-04); a suspended project is served, an archived one is not (D-05).
- No new user-facing string: the mails' texts are unchanged; no locale catalogue changes.
- The mail locale stays Phase 268's (`resolveMailLocale`); this phase only adds members beside it.
- `deploy-nuortenvaalikone` needs no change at any ★ (single mode, no `tenant_zone`, `MAIL_REPLY_TO` optional).
