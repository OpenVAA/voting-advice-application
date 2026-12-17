# Phase 270: Edge Functions per Project — Context

**Gathered:** 2026-12-17, in assumptions mode (no discuss-phase: the operator was away)
**Status:** Ready for planning; every real choice is an item of `270-OPERATOR-ROUND.md`, and the plans are written at its ★ answers
**Tip at planning:** `b8943282d` (`feat/multi-tenant-foundations` = origin)

<domain>
## Phase Boundary

The three mailing Edge Functions (`account-access`, `send-email`, `contestant-admin`) serve every project a deployment serves, build their links from that project's own origin and send as it. This phase delivers:

- **EDGE-01** In `host` mode the three functions serve a project that has a verified primary `project_domains` host and refuse any other with their existing bad-request answer; in `single` mode (the default, `PROJECT_RESOLUTION` unset) they keep today's pin to `PUBLIC_PROJECT_ID`. Unit tests of the functions (the roadmap's "Deno tests": the vitest files beside the pure modules under `apps/supabase/supabase/functions/`, run by `yarn workspace @openvaa/supabase test:unit`, plus `deno check .`) cover both modes and the refusal.
- **EDGE-02** Every mailed or copied link starts with the project's origin: in `host` mode `<scheme>://<primary host>[:<port>]`, with the host read from the project's verified primary `project_domains` row and the scheme and port from `SITE_URL`; in `single` mode the origin of `SITE_URL`, as today. Nothing a request carries reaches the origin. The auth service is still asked whether it admits the confirm page before any link is issued.
- **EDGE-03** Every account mail and bulk mail is sent from the one deployment sender (`SMTP_FROM`'s address) with the project's display name (`mail.senderName`, when it is set and valid) and a Reply-To of the project's explicit public contact, else the deployment's default contact `MAIL_REPLY_TO` (the static `admin.email`); never an opted-in admin. Checked in Mailpit for two projects.
- **OBS-01** Every log line of the three functions is one JSON object, and every line of a served request carries `project`; each served call writes one `call` line and each mail send one `mail` line, with no address. Every frontend server log line written inside a request that has a project carries `attributes.project`. The deployment operations guide names how to read per-project figures from these lines. A test shows a send for each of two projects logged with its own project.

The phase closes on a green full E2E run in `single` mode (`270-full`), plus `270-full-consent-free` and the standalone edge host-mode run `270-full-edge-host`.

Not in this phase: any multi-project UI; the central host's projectless Admin App mail (operator round Q8, recorded as a gap); `identity-callback` and the central bank-ID callback (Phase 272); the host-mode frontend E2E harness and preflight (Phase 273); support-ticket notification mail (Phase 270.1, which builds on this phase's per-project mailer); any Terraform apply (operator touchpoint).
</domain>

<decisions>
## Implementation Decisions (assumptions; every real choice is an item of `270-OPERATOR-ROUND.md`, planned at ★)

### Served project and mode (EDGE-01)
- **D-01** The functions read the mode from `PROJECT_RESOLUTION` (the frontend's name, 265 hand-over): unset or empty is `single`, `host` is host mode, any other value is unusable and every request is answered the function's internal error with a log line naming the variable. `single` reads `PUBLIC_PROJECT_ID` as today; `host` does not read it.
- **D-02** One pure module, `functions/_shared/servedProject.ts`, holds the mode reader, the origin rule and the served-project decision with the primary-host lookup injected, so vitest covers both modes and every refusal. The Deno-only wiring (`Deno.env`, the service-role client) lives in a module with no test beside it, as `mailer.ts` does, so `scripts/assert-edge-env-defaults.mjs` check 2 holds.
- **D-03** The host is read by a new SQL function, `public.project_primary_host(p_project_id uuid) RETURNS text`: the project's primary host when it is verified and the project is not archived, else NULL; EXECUTE for `service_role` only. Migration `00044_project_primary_host.sql`, pgTAP `96-project-primary-host.test.sql`. Operator round Q2. **The pending rebase onto v2.21 renumbers both**: v2.21 adds `00038`/`00039` and pgTAP `84`, so this workstream's `00038`–`00044` become `00040`–`00046` and pgTAP `84`–`96` become `85`–`97` (manifest lines too).
- **D-04** The gate keeps each function's current position: `account-access` right after the body parse (before the caller slot); `send-email` and `contestant-admin` after the caller's authority check, so an unauthenticated caller learns nothing about which projects are served. A refused project gets each function's existing bad-request answer, unchanged in body and status.
- **D-05** A suspended project is served (it resolves at its host, as `project_for_host` answers); an archived one is not.

### Origin (EDGE-02)
- **D-06** `host` mode origin = `SITE_URL`'s scheme, the primary host, `SITE_URL`'s port when it has one (operator round Q1). Hosted: `https://<host>`; local: `http://<label>.localhost:5173`, which the local `*.localhost:5173` redirect entries admit. `SITE_URL` stays required in both modes. The host from the database is re-checked against the `project_domains` host shape before use.
- **D-07** `single` mode keeps `SITE_URL`'s origin even when the pinned project has a primary host (operator round Q3): a v2.21 deployment changes nothing.
- **D-08** Every link builder takes the origin as a value: `confirmPageUrl`, `buildSignInLink` and `mintAccountLink` take `origin` instead of `siteUrl`; the deps of `linkIssue.ts`, `addressConfirmation.ts` and `contestant-admin/operations.ts` carry the request's `origin`. Log and error texts name "the project origin" rather than `SITE_URL`.

### Sender and reply-to (EDGE-03)
- **D-09** `parseMailSettings` keeps `senderName` (re-checked with the SQL rule: 1–64 characters, no control character, none of `<>"\`, not white space alone) and `adminContact.email` (a bare address). `MailSettings` gains both (STATE hand-over from 267 and 268).
- **D-10** A pure `mailIdentity({ smtpFrom, senderName, contact, defaultReplyTo })` in `mailTransport.ts` answers `{ from, replyTo? }`: `from` is `SMTP_FROM` unchanged when there is no display name, else `{ name: senderName, address: <bare address of SMTP_FROM> }` (nodemailer's address object, which encodes the name); `replyTo` is the explicit contact, else `MAIL_REPLY_TO` when set, else absent. Operator round Q4 (the fallback) and Q5 (the address object).
- **D-11** `MAIL_REPLY_TO` is a new optional function variable (no default: unset sends no Reply-To for a project without an explicit contact, exactly today's mail). The Supabase module sends it from a new optional variable `mail_reply_to`; `functions/.env.example` sets the local stack's value to the static default `first.last@openvaa.org`.
- **D-12** `send-email` reads the project's mail settings (`fetchMailSettings`) for the identity; its own templates and `from` check are unchanged (a caller's `from` is still refused unless it is the configured sender's address).

### Logs (OBS-01)
- **D-13** `makeLog` writes one JSON object per line: `{"fn": "<function>", "msg": "<fixed message>", "project"?: <uuid>, …}` with the failure detail's `name`/`code`/`variable` as today. `project` is written only when it is a uuid the function serves. Operator round Q6.
- **D-14** Each served request writes one line `{"fn", "event": "call", "project", "operation", "status"}`; each mail handed to the transport writes `{"fn", "event": "mail", "project", "mail": <kind>, "locale", "outcome": "sent" | "failed"}`. No address, user id, token or link is ever logged; `send-email`'s current failure line that names the recipient's address is replaced. `identity-callback` gains the `call` line only; its six existing error lines, with their privacy constraints, are left as they are (operator round Q11).
- **D-15** The frontend server's logger sink (configured in `hooks.server.ts`) writes one JSON line per record and adds `attributes.project` from `getRequestEvent().locals.projectId` when a request with a project is in scope (Kit 3.4's `getRequestEvent` uses `AsyncLocalStorage` on Node). The nine `console.error` calls in server code (the OIDC authorize endpoint, the five admin job endpoints, `fetchJwksLeakSafe.ts`) become `log.error`; the client-error line gains `attributes.project`. A unit guard fails on any `console.*` or raw stream write in server-only code outside the three sanctioned writers. Operator round Q7.
- **D-16** The per-project reading way documented is the logs (Supabase Logs Explorer / a log drain over the functions' JSON lines' `project`; CloudWatch Logs Insights over the frontend's `attributes.project`), with the relay's stamped events named as the complementary source (OBS-01 allows either).

### Deployment wiring
- **D-17** The Supabase module sends `PROJECT_RESOLUTION=host` to the functions exactly when `tenant_zone` is set, the rule the frontend-service module already uses for the task, so the two runtimes cannot disagree (operator round Q9). No root changes; no apply in this phase (an operator touchpoint: applying it puts a deployment's functions in host mode, which refuses its project until that project has a verified primary host — **stop** item if the operator wants it applied now).
- **D-18** The local and E2E stacks stay `single`. The E2E wrapper writes `PROJECT_RESOLUTION=host` into the generated Edge file only when `PLAYWRIGHT_EDGE_HOST_MODE` is set, for the standalone project of D-19.

### E2E
- **D-19** A new standalone, API-only Playwright project `edge-host-mode`, collected only when `PLAYWRIGHT_EDGE_HOST_MODE` is set (the `analytics-consent-free` pattern), run with `FRONTEND_PORT=5173` so the tenant origins `http://<label>.localhost:5173` pass the local redirect entries. It creates two projects with verified primary hosts (a test-only definer helper installed by the wrapper for that run alone), checks in Mailpit each project's link origin, From display name and Reply-To for an account mail and a bulk mail, checks the refusal of a project with no verified primary host, and reads the edge runtime's log (`E2E_EDGE_LOG`) for a `mail` line per project carrying its own `project`. Seen failing under a planted control first. Operator round Q10.
- **D-20** The default suite's count is unchanged: every plan's expected delta against `tests/e2e-runs/269-full` (1127, `restack/E2E-EXPECTED.json`) is 0. The phase's final plan runs `270-full` (single mode, judged against `269-full`), `270-full-consent-free` (7) and `270-full-edge-host` (the new project's own count, its first green run).

### Claude's Discretion
- File and helper names inside tests; the exact fixed log messages (kept short and free of values); the order of fields inside a JSON line; how the spec waits for a background mail (the existing `emailBucket` polling).
</decisions>

<canonical_refs>
## Canonical References

- `.planning/workstreams/multi-tenant/ROADMAP.md` § Phase 270, standing rules, wave C/C′ notes (270 owns the origin and sender; 268 owns the mail locale)
- `.planning/workstreams/multi-tenant/REQUIREMENTS.md` EDGE-01, EDGE-02, EDGE-03, OBS-01, STATIC-01 (contact narrowing), CFG-02 (display name narrowing), Decision table row 3 (the wildcard entries are not the boundary of a tenant host)
- `.planning/workstreams/multi-tenant/STATE.md` hand-overs to Phase 270 (265: `PROJECT_RESOLUTION` name, central-host admin links undesigned; 267: `senderName`, `adminContact`, parse the bare address of `SMTP_FROM`; 268: `MailSettings.locales`, `resolveMailLocale`)
- `267-OPERATOR-ROUND.md` Q1 and Q2 (the narrowings 270 carries); `265-OPERATOR-ROUND.md` (resolution modes)
- `apps/supabase/supabase/functions/` (every file named in `270-RESEARCH.md` F1–F6); `apps/supabase/supabase/schema/306-project-domains.sql`, `502-email-helpers.sql`
- `apps/frontend/src/hooks.server.ts`, `packages/app-shared/src/logging/logger.ts`, `apps/frontend/src/lib/server/clientErrors/handler.ts`
- `infra/modules/supabase/function-secrets.tf`, `variables.tf`, `infra/modules/frontend-service/main.tf` (the `tenant_zone` → `PROJECT_RESOLUTION` rule)
- `tests/scripts/e2e-run.sh` (Edge file generation, `E2E_DEVSERVER_LOG`, the witness fixture install), `tests/playwright.config.ts` (the standalone-analytics guard)
- `.claude/skills/spike-findings-voting-advice-application-gsd/references/deno-edge-typecheck.md` (scoped `functions/deno.json`, `deno check .`, `functions/_shared/`)
</canonical_refs>

<specifics>
## Specific notes

- Pending rebase hand-over (268-13, restated in D-03): this phase's migration takes `00044` and its pgTAP file `96` on this branch; the rebase onto v2.21 renumbers them to `00046` and `97`. The final plan re-checks the numbers against `origin/feat/admin-content-editing` and `origin/feat/voter-production-readiness` before the phase closes.
- `deploy-nuortenvaalikone` (read-only): single mode, no `tenant_zone`; at the ★ answers nothing is asked of it (no new required variable; `MAIL_REPLY_TO` optional; mode derived from a variable it does not set).
</specifics>

<deferred>
## Deferred

- The central host's Admin App mail in `host` mode, where a request names no project (Q8 ★: recorded as a gap for Phase 271/272 and downstream; `/auth/confirm` is projectless-safe).
- Applying the Terraform change to any hosted deployment (operator touchpoint).
- A database-side copy of the deployment's default contact (Q4's third box).
</deferred>

---

*Phase: 270-edge-functions-per-project*
