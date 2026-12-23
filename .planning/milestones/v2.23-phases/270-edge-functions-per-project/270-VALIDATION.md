---
phase: 270
slug: edge-functions-per-project
status: planned
nyquist_compliant: true
wave_0_complete: false
created: 2026-12-17
updated: 2026-12-17
---

# Phase 270 — Validation Strategy

> Per-phase validation contract. Source: `270-RESEARCH.md`, brought in line with plans 270-01 to 270-10 and `270-OPERATOR-ROUND.md` (all ★; Q8 ★ (a) pending operator confirmation). Recomputed 2026-12-17 after the plan check's revision (`270-PLAN-CHECK.md` § Revision 1).

## Test Infrastructure

| Property | Value |
|----------|-------|
| **Framework** | Vitest (Edge Function pure modules under `apps/supabase`, frontend, `scripts/tests`, `infra/vitest.config.ts`), `deno check .` (`yarn workspace @openvaa/supabase typecheck`), pgTAP (`supabase test db`), `terraform test` (`infra/scripts/terraform-checks.sh test-modules`, with Terraform 1.17.2 fetched from `releases.hashicorp.com` and checksum-checked, `CHECKPOINT_DISABLE=1`, verified to work at planning; only if the fetch fails, an explicit hand-over to the operator's CI run, recorded by 270-07 and 270-10), Playwright through `tests/scripts/e2e-run.sh` |
| **Quick run command** | `yarn workspace @openvaa/supabase test:unit` (seconds) |
| **Full unit command** | `yarn test:unit` |
| **Guards** | `yarn lint:check` (edge-env-defaults, edge-function-env, env-pair-registry, migrations-frozen, rpc-nullability, hosted-settings-parity, comment-hygiene among its links) |
| **Estimated runtime** | quick ~10 s; `test:db` ~5 min; full E2E ~75 min on this host |

## Requirement → check map

| Req | Criterion | Check | Type | Negative control | Plan |
|---|---|---|---|---|---|
| EDGE-01 | 1 | `readFunctionMode`: unset/empty → single, `host` with a bare-origin `ADMIN_ORIGIN`, host without one unusable naming `ADMIN_ORIGIN`, anything else unusable naming `PROJECT_RESOLUTION` | unit | cases red before the module exists | 01 |
| EDGE-01 | 1 | `resolveServedProject` single: the pinned project served, another refused, unset pin unusable; host: a project whose lookup answers a host served, `null` refused, a lookup that throws unusable, `PUBLIC_PROJECT_ID` not read | unit | planted single-only resolver (ignores the mode) seen red on the host cases | 01 |
| EDGE-01 | 1 | `project_primary_host`: verified primary host answered; unverified, non-primary only, archived project, unknown project → NULL; `anon`, `authenticated` refused; `service_role` allowed | pgTAP 97 + 07 census | planted variant without the `verified_at` / `status` predicate seen red | 03 |
| EDGE-01 | 1 | each function refuses an unserved project with its existing answer, at its existing position, in both modes | unit (`contract.test.ts`, `flowConformance.test.ts` of each function) | gate removed in a scratch edit seen red | 04, 05 |
| EDGE-01 | 1 | live: host-mode refusal of a project with no verified primary host | E2E `edge-host-mode` | planted control (below) | 08 |
| EDGE-02 | 2 | `projectOrigin`: `https://h` from `https://central`; `http://h:5173` from `http://127.0.0.1:5173`; a host that fails the shape (`a?b.zone`, upper case, port, empty) refused; nothing else is an input | unit | cases red first | 01 |
| EDGE-02 | 2 | every built Contestant App link starts with the project's origin, every Admin App link with `adminOrigin` (`linkOrigin`); the redirect question asks that origin's confirm page | unit (`servedProject`, `signInLink`, `linkIssue`, `addressConfirmation`, `operations`) | a builder still given `SITE_URL` seen red in host-mode cases | 01, 04, 05 |
| EDGE-02 | 2 | the Supabase module sends `PROJECT_RESOLUTION=host` and `ADMIN_ORIGIN=https://<central_host_label>.<tenant_zone>` only with `tenant_zone` | `terraform test` (pinned 1.17.2) | the tftest red before the entries exist | 07 |
| EDGE-02 | 2 | live: each project's Contestant App link starts with `http://<its host>:5173` and was admitted (a link arrived); an Admin App recovery link starts with `http://admin.localhost:5173` and `next=%2Fadmin` (origin only; opening it end to end is Phase 273's) | E2E `edge-host-mode` | planted control | 08 |
| EDGE-03 | 3 | `parseMailSettings` keeps a valid `senderName` and a bare `adminContact.email`, drops each invalid value | unit | cases red before the members exist | 02 |
| EDGE-03 | 3 | `mailIdentity`: name + bare address of `SMTP_FROM` (plain and `Name <addr>`); no name → `SMTP_FROM` as written; Reply-To contact > `MAIL_REPLY_TO` > none; an unparsable `SMTP_FROM` with a name → `SMTP_FROM` unchanged | unit | cases red first | 02 |
| EDGE-03 | 3 | every send of the three functions passes the identity of the request's project | unit (fake `sendMail`) | identity dropped in a scratch edit seen red | 04, 05 |
| EDGE-03 | 3 | live: project A (name + explicit contact) and project B (neither) — From name and Reply-To in Mailpit for an account mail and a bulk mail | E2E `edge-host-mode` | planted control | 08 |
| OBS-01 | 4 | `makeLog` writes one JSON object; `project` only for a uuid; no other member that is not a safe token | unit | cases red before the change | 02 |
| OBS-01 | 4 | `bindLog`: every line of a bound logger carries the bound project, a call-site `project` included | unit | cases red before the function exists | 02 |
| OBS-01 | 4 | one `call` line per served request and one `mail` line per send, each with its project, never an address; two projects' sends each logged with their own; every failure line of a served request carries `project` (deps driven with a bound recording logger; source order pins that only the bound logger is used after the served decision) | unit | a line without `project` seen red | 04, 05 |
| OBS-01 | 4 | the edge runtime forwards the functions' JSON lines to `idp-functions.log` | grep of 270-04's `invitation-contract` run | — | 04 |
| OBS-01 | 4 | frontend sink: one JSON line; `attributes.project` inside a request with a project, absent outside; two projects interleaved keep their own | unit | sink without enrichment seen red | 06 |
| OBS-01 | 4 | no raw `console.*` / stream write in server-only frontend code but the three sanctioned writers; the three browser-shared writes reachable in server rendering go through the logger | unit guard + grep | planted `console.error` seen red | 06 |
| OBS-01 | 4 | live: the edge log holds a `mail` line for each of the two projects with its own `project` | E2E `edge-host-mode` | planted control | 08 |
| OBS-01 | 4 | the operations guide names the reading way | docs build + link check | — | 09 |
| all | 4 | full suite green in single mode, delta 0 vs `restack/E2E-EXPECTED.json` (1177 since the 2026-12-17 rebase onto v2.21; `269-full` had 1127); consent-free 7; `edge-host-mode` green | E2E | — | 10 |

## Targeted E2E (each after the plan's last code commit; baseline `tests/e2e-runs/269-full` = `restack/E2E-EXPECTED.json`, delta 0, titles pinned)

**Operator ruling 2026-12-17:** per-plan targeted E2E runs are skipped in favour of the phase-end full run (270-10), unless the work is very uncertain. The rows below are kept as the record of what each plan touches; their runs are skipped. 270-01 finished two of its three runs before the ruling (see its SUMMARY).

| Plan | Projects (expected count) | Why | Run |
|---|---|---|---|
| 01 | `invitation-contract` (16), `admin-contestants` (47), `contestant-identity-provider` (48) | Task 2 changes served code: the link builders, the deps and the log texts of `account-access` and `contestant-admin` | skipped, ruling 2026-12-17 |
| 02 | `invitation-contract` (16), `admin-contestants` (47) | the functions' log writer changes shape in every served function, `contestant-admin`'s included | skipped, ruling 2026-12-17 |
| 03 | none | a new function no served code calls yet (pgTAP is its proof) | none planned |
| 04 | `invitation-contract` (16), `invitation-landing` (11), `contestant-password-recovery` (6), `contestant-email-registration` (17), `contestant-code-registration` (6), `admin-account-flows` (25), `candidate-mail` (3), `contestant-identity-provider` (48) | every `account-access` operation: links, recovery, admin recovery, code sign-in, address confirmation, overrides | skipped, ruling 2026-12-17 |
| 05 | `candidate-mail` (3), `admin-contestants` (47), `admin-nomination-review` (47), `bank-auth` (14), `contestant-identity-provider` (48) | `send-email`, every `contestant-admin` operation, `identity-callback` | skipped, ruling 2026-12-17 |
| 06 | `client-error-reporting` (5), `voter-journey` (3), `admin-access` (17), `admin-a11y-scan` (18), `bank-auth` (14) | the sink, the client-error line, the converted endpoints (`/api/admin/jobs/active` is driven by `admin-access`; OIDC authorize and the JWKS fetch on the bank-ID path), the filter context and the job poller | skipped, ruling 2026-12-17 |
| 07 | none (no file any project drives changes; the Terraform module is proved by its tftest with the pinned binary) | — | none planned |
| 08 | `edge-host-mode` (red under the planted control, then green; its own count recorded), `invitation-contract` (16) | the new standalone project; the default run's Edge file is byte-for-byte unchanged (asserted on the extracted generator) and no shared spec or fixture changes (`emailBucket.fixture.ts` untouched), so no other project is affected; the helper's drop is checked after the single-mode run | `edge-host-mode` is the plan's own new project and stays (red, then green); the `invitation-contract` run: skipped, ruling 2026-12-17 |
| 09 | none | docs only | none planned |
| 10 | full suite (1177, see the rebase note in STATE) + `analytics-consent-free` (7) + `edge-host-mode` | phase close; 270-10 collects 3 + 2 + 8 + 5 + 5 + 2 = **25** targeted runs | full suite still made (phase close); no targeted runs to collect |

## Sampling
- After every task commit: the task's own vitest files; `yarn workspace @openvaa/supabase typecheck` for any change under `functions/`.
- After every plan: `yarn test:unit`, `yarn lint:check`, `yarn format:check`, both typechecks (targeted runs skipped, ruling 2026-12-17).
- SQL (03): `yarn db:reset` (or the migration applied), `yarn workspace @openvaa/supabase test:db`, `yarn db:types`, `yarn db:lint:sql`, `yarn check:schema-equivalence`, `yarn assert:migrations-frozen`.
- Infra (07, 10): `yarn test:unit:infra`; `infra/scripts/terraform-checks.sh test-modules` and `terraform fmt -check -recursive infra` with the pinned 1.17.2 binary.
- Before 270-10's full run: all of the above on the tip.
