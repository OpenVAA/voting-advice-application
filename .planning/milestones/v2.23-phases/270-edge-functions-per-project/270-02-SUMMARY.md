---
phase: 270-edge-functions-per-project
plan: 02
subsystem: supabase Edge Functions (_shared mail and log)
tags: [edge-functions, multi-tenant, mail-identity, structured-log, obs]
requires: [270-01]
provides:
  - MailSettings.senderName and .adminContact, kept by parseMailSettings under the SQL rule
  - mailTransport.ts bareAddress(smtpFrom) and mailIdentity({ smtpFrom, senderName, contact, defaultReplyTo })
  - mailer.ts defaultReplyTo() (MAIL_REPLY_TO) and sendMail(mail, settings?)
  - failureDetail.ts LogFields, Log, makeLog(fn) writing one JSON object per line, bindLog(log, { project })
affects: [270-04, 270-05, 270-07, 270-09]
tech-stack:
  added: []
  patterns:
    - "an allowlisted JSON log line: project only as a uuid, status only as an integer, every other string member only as a short token, unknown members dropped"
key-files:
  created: []
  modified:
    - apps/supabase/supabase/functions/_shared/mailTemplates.ts
    - apps/supabase/supabase/functions/_shared/mailTemplates.test.ts
    - apps/supabase/supabase/functions/_shared/mailTransport.ts
    - apps/supabase/supabase/functions/_shared/mailTransport.test.ts
    - apps/supabase/supabase/functions/_shared/mailer.ts
    - apps/supabase/supabase/functions/_shared/failureDetail.ts
    - apps/supabase/supabase/functions/_shared/failureDetail.test.ts
    - apps/supabase/supabase/functions/account-access/index.ts
    - apps/supabase/supabase/functions/account-access/flowConformance.test.ts
    - apps/supabase/supabase/functions/contestant-admin/deps.ts
    - apps/supabase/supabase/functions/contestant-admin/flowConformance.test.ts
decisions:
  - "Operator round at its stars: Q4 (MAIL_REPLY_TO fallback), Q5 (nodemailer address object), Q6 (one JSON object per line)."
  - "The sender-name rule's control-character class is written `\\p{Cc}` (with the u flag), the same set as the SQL's code-point ranges plus U+0000, because ESLint's no-control-regex refuses literal control ranges; the blank rule lists the SQL's code points."
  - "makeLog allowlists members at run time too: an unknown member is dropped even when a caller casts past LogFields."
metrics:
  duration: ~35 min
  completed: 2026-12-17
---

# Phase 270 Plan 02: Mail identity and structured log core Summary

The project's sender identity and the functions' JSON log line now exist as pure, tested code. `parseMailSettings` keeps `senderName` and `adminContact`. `mailIdentity` composes From and Reply-To. `sendMail` takes that identity as an optional argument. `makeLog(fn)` writes one JSON object per line, and `bindLog` stamps a served project on every line of a request. No caller sends with the identity or binds a logger yet: that is 270-04/05.

## Operator round

No box changed since 270-01; Q8 (a) is now confirmed by the operator. This plan applies Q4 ★ (`MAIL_REPLY_TO` as the fallback Reply-To), Q5 ★ (nodemailer's `{ name, address }` object with `SMTP_FROM`'s bare address) and Q6 ★ (one JSON object per line). No stop item applies.

## Tasks

| Task | Name | Commit | Files |
| ---- | ---- | ------ | ----- |
| 1 | The project's sender identity | `f719bdd35` | `_shared/mailTemplates.ts` (+ test), `_shared/mailTransport.ts` (+ test), `_shared/mailer.ts`, `account-access/flowConformance.test.ts` |
| 2 | One JSON object per log line | `13b3a32d2` | `_shared/failureDetail.ts` (+ test), `account-access/index.ts`, `account-access/flowConformance.test.ts`, `contestant-admin/deps.ts`, `contestant-admin/flowConformance.test.ts` |

Both commits were pushed fast-forward to `origin/feat/multi-tenant-foundations`.

## Red first

- **Task 1:** the new cases were written before the code. 17 `bareAddress`/`mailIdentity` cases failed (`bareAddress is not a function`), for example "reads the address of a quoted name holding a comma" and "has no Reply-To without a contact and with the default \"\"". The `parseMailSettings` cases failed too: "has no display name and no contact in the empty settings", every "drops a display name that is …" case, "keeps an explicit contact that is a bare address", and the two existing exact-shape cases ("drops unknown keys, …", "round-trips a well-formed answer"), which gained the two null members.
- **Task 2:** 14 cases failed before the code. In `failureDetail.test.ts`, every `makeLog` case failed with `SyntaxError: … is not valid JSON` (for example "writes one JSON object per line, holding the function and the message"), and the three `bindLog` cases failed with `bindLog is not a function`. The conformance pins failed too: account-access's "keeps no state about a caller at module level …" and "cannot be written around its function name …", and contestant-admin's "writes to the console only in the logger, and logs only describeFailure output".

## Verification

- `DENO_CERT=/root/.ccr/ca-bundle.crt yarn test:unit` exited 0 before each commit. The supabase workspace ran 1947 tests after Task 2, all green.
- These were green before each commit: `deno check .` (`yarn workspace @openvaa/supabase typecheck`), `yarn typecheck`, `yarn lint:check` and `yarn format:check`.
- The guards report 0 violations: `yarn assert:edge-env-defaults` (both checks live), `yarn assert:edge-function-env` and `yarn assert:comment-hygiene`.
- The acceptance greps hold:
  - `git grep -n "makeLog('[a-z-]*:')"` prints nothing.
  - `LOG_PREFIX` is gone from `account-access/index.ts`.
  - There is one `export function bindLog`, and one each of `export function mailIdentity` and `export function bareAddress`.
  - `MAIL_REPLY_TO` appears in `mailer.ts`.

## E2E

**Targeted runs (`invitation-contract`, `admin-contestants`) skipped per operator ruling 2026-12-17.** The phase-end full run (270-10) covers them. Delta 0 expected: no spec or fixture changed.

## Deviations from Plan

### Auto-fixed Issues

1. **[Rule 3 - blocking] A conformance pin forbade `replyTo` in `sendMail`.** The pin in `account-access/flowConformance.test.ts` ("cannot send as a sender a caller chose, …") asserted that `sendMail` names no `cc`, `bcc` or `replyTo`. That contradicted Task 1's interface.
   - The pin now forbids only `cc`/`bcc`.
   - A new case, "takes its From and Reply-To only from the project's identity on the configured sender", pins `mailIdentity({ smtpFrom: from, …` and a single `replyTo: identity.replyTo`.
   - The file is in the plan's `files_modified`, so the change landed in Task 1's commit.
2. **[Rule 3 - lint] `no-control-regex`.** ESLint refuses a regular expression with literal control ranges, so the sender-name rule's unsafe class is `/[\p{Cc}<>"\\]/u`. `\p{Cc}` is exactly U+0000–U+001F and U+007F–U+009F, the SQL's ranges plus U+0000, which a stored text value cannot hold anyway. It matches `@openvaa/app-shared`'s `isMailSenderName`. The blank rule keeps the SQL's code-point list.

### Pending operator review

1. **The sender-name rule is a private copy in `mailTemplates.ts`.** Its TSDoc names `public.account_access_mail_settings` and `@openvaa/app-shared`'s `isMailSenderName` as the rule's other copies. The Edge Functions cannot import `@openvaa/app-shared`, so there are three copies. Only the SQL copy and this one apply to answered values.
2. **`bareAddress` handles `SMTP_FROM` in only two forms: a bare address, or one display name followed by one bracketed address.** A comma, a quote or white space inside the address part makes it answer null, and the mail is then sent from `SMTP_FROM` as written, with no display name.
3. **The orchestrator's instructions overrode the plan's execution constraints.**
   - Each commit was pushed, though the constraints say not to push.
   - STATE/ROADMAP were updated by hand, though the constraints say not to edit them.
   - The E2E runs were skipped per the 2026-12-17 ruling.

## Hand-overs

- **270-09 docs:** `apps/docs/src/routes/(content)/developers-guide/backend/edge-functions/+page.md:94` still quotes the old text-prefix log form (`contestant-admin: …`). It should describe the JSON line `{"fn":"contestant-admin","msg":…}`.
- **270-07:** `MAIL_REPLY_TO` is read by `mailer.ts` but is not yet in `functions/.env.example` or the Supabase module. The required-env guard does not need it, because the variable is optional.

## Known Stubs

None. `sendMail`'s `settings` and `bindLog` have no caller yet. 270-04/05 wire them in, as planned.

## Threat Flags

None. There is no new endpoint or trust boundary. The plan's threats are mitigated as follows:

- **T-270-04:** `parseMailSettings` re-applies the name rule, and nodemailer encodes the name.
- **T-270-05:** the fallback contact is a deployment variable.
- **T-270-06:** the line allowlist keeps `project` only as a uuid and every other string only as a short token. Tests pin the drops of free text, addresses, non-uuid projects, non-integer statuses and unknown members.

## Self-Check: PASSED

- Commits `f719bdd35` and `13b3a32d2` are on `origin/feat/multi-tenant-foundations`, and every modified file listed above exists.
