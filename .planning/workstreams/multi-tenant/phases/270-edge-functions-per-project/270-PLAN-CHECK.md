# Phase 270 — plan check

Checked 2026-12-17 by the planner acting as plan checker (no subagent tool in the planning session), against ROADMAP § Phase 270, REQUIREMENTS EDGE-01..03 and OBS-01, `270-CONTEXT.md`, `270-OPERATOR-ROUND.md` (plans written at every ★) and the CLAUDE.md rules.

**Verdict: PASS** — 10 plans, no blocker. Two findings were fixed in the plans before this check closed (listed at the end).

**Superseded in part:** an independent plan check at `34a86b252` found 2 blockers and 12 warnings that this self-check missed. Every finding was verified against the code and the plans were revised; see § Revision 1 at the end.

## Structure

`gsd-sdk query verify.plan-structure` on each of `270-01` … `270-10`: `valid: true`, no errors, no warnings; every task has files, action, verify and done.

## Requirement coverage

| Requirement | Plans |
|---|---|
| EDGE-01 (serve every served project, refuse others) | 01 (pure gate), 03 (`project_primary_host`), 04 (account-access), 05 (send-email, contestant-admin), 07 (Terraform sends `host` under `tenant_zone`), 08 (live refusal in host mode), 10 |
| EDGE-02 (links from the project's primary origin, still admitted) | 01 (origin core, `siteUrl`→`origin`), 03, 04, 05, 08 (Mailpit link starts with the project's host), 10 |
| EDGE-03 (one sender, project display name, project contact as reply-to, never an opted-in admin) | 02 (`senderName`, `adminContact`, `MAIL_REPLY_TO`, address object), 04, 05, 07 (`mail_reply_to`), 08 (Mailpit `From.Name`/`ReplyTo`), 09 (stale "not yet set" comments), 10 |
| OBS-01 (per-project figures from logs alone) | 02 (JSON log lines), 04/05 (call and mail lines with `project`), 06 (frontend sink, client-error project, raw writes converted and guarded), 08 (edge log per project), 09 (operations "Per-project figures"), 10 |

## Success criteria

1. host/single gate and refusal, Deno tests of both modes → 01, 04, 05 (unit), 08 (live).
2. Origin from the verified primary row, never the request; still admitted → 01 (host-shape re-check, T-270-02), 03, 04, 05, 08.
3. Mailpit for two projects → 08 (two projects, account and bulk mail).
4. Project id on every mail send, function call and frontend server line; a two-project log test; the guide names a way to read figures; green full run → 02, 04, 05, 06, 08, 09, 10 (`270-full`, `270-full-consent-free`, `270-full-edge-host`).

## Dependencies and waves

Linear 01 → 10 (`depends_on` lists every earlier plan, one plan per wave). No cycle; 03's migration precedes 04/05, which read it; 07 precedes 08, whose wrapper consumes `MAIL_REPLY_TO` and `PROJECT_RESOLUTION`.

## Scope

- No requirement beyond the roadmap. Q8 (the central host's projectless Admin App mail) is recorded as a gap, not planned; Q9's Terraform apply is not made (stop item); Q10 keeps the default suite in single mode (count 1127, delta 0) and adds one standalone opt-in project.
- One migration, `00044_project_primary_host.sql`, and one pgTAP file, `96-…`, both next on this branch; 03 and 10 record that the v2.21 rebase renumbers them (`00038`–`00044` → `00040`–`00046`, pgTAP `84`–`96` → `85`–`97`), and 10 re-checks against `origin/feat/admin-content-editing` and `origin/feat/voter-production-readiness`.

## E2E rule (operator ruling 2026-11-09)

No plan makes a full run except 10. Plans whose served code changes (02, 04, 05, 06, 08) each name one targeted run per affected project after their last code commit, with counts against `269-full` and title pins; 08's new spec is seen red under a planted control first. 01, 03, 07, 09 change no served route a project drives and say so (`270-VALIDATION.md`). 10 judges `270-full` against `269-full` / `restack/E2E-EXPECTED.json` with summed delta 0 and runs the consent-free and edge-host projects.

## Rules

- Comment hygiene: 09 removes the three comments that promise phase 270; no plan writes a planning reference beyond the bare form.
- Deno: modules shared by functions go to `functions/_shared/`; modules with a vitest test stay pure (check 2 of `assert-edge-env-defaults.mjs`), the Deno reads live in `servedProjectEnv.ts`; `deno check .` in every Edge plan's verify.
- Secrets: no plan writes or prints a secret; `MAIL_REPLY_TO` is a contact address, not a secret, and still goes through the function-secret list and its docs test (07).

## Findings fixed before close

1. `270-VALIDATION.md` row 07 named a targeted run that 07 no longer makes; now "none".
2. `270-09` verify greps would have refused the allowed bare `see phase 270` form; narrowed to the three stale comments.

## Revision 1 (2026-12-17): the independent plan check

An independent check of the plans at `34a86b252` reported **ISSUES FOUND: 2 blockers, 12 warnings**. Each finding was verified against the code before acting. The orchestrator decided B1, B2, W4 and W5 while the operator was away; those decisions are recorded as **pending operator confirmation** (a decision card is open). Plans are still 10, in 10 waves; no plan was added or removed, so the ROADMAP plan list is unchanged.

| Finding | Verified | Fix | Where |
|---|---|---|---|
| **B1** Admin App links built on the project's host in host mode, where `ADMIN` is class `central` and answers 404; 270-08 test 1 asserted the broken link | Yes: `hostRoutes.ts` lines 30–31, `projectResolutionHandle.ts` line 70; `SITE_URL` = `public_origin` (staging `https://staging.openvaa.org`), not the central host `<central_host_label>.<tenant_zone>` (`frontend-service/main.tf` line 28) | Option (a), pending operator confirmation: `ServedProject` gains `adminOrigin` and `linkOrigin(served, app)`; in host mode Admin App links start with the new required variable `ADMIN_ORIGIN` (the central origin), Contestant App links with the project's primary host; single mode both `SITE_URL`. The Supabase module sends `ADMIN_ORIGIN=https://<central_host_label>.<tenant_zone>` beside `PROJECT_RESOLUTION=host` under `tenant_zone`, with a new `central_host_label` input (default `admin`, as frontend-service's), no root change. `next` stays `/admin` (see the note below). Q8 rewritten. 270-08: test 1 is a Contestant App recovery per project (tenant origin, no `next`); new test 1b asserts the admin link's central origin `http://admin.localhost:5173` + `next=%2Fadmin`, by origin only; 270-10 hands the end-to-end opening to Phase 273 | CONTEXT (EDGE-02, D-01, D-08, D-21, D-17, D-18, D-19, Deferred), OPERATOR-ROUND Q8/Q9, 270-01, 270-04, 270-05, 270-07, 270-08, 270-09, 270-10, VALIDATION |
| **B2** OBS-01: failure lines of a served request carry no `project` | Yes: `linkIssue.ts:143`, `account-access/index.ts` lines 127–260 write through the unbound module logger | `bindLog(log, { project })` in `failureDetail.ts` (270-02, unit-tested); 270-04/05 bind right after the served decision and pass only the bound logger to every deps object; tests drive each failure branch with a bound recording logger and assert every line carries `project`, and the source-order tests pin that the unbound `log(` is not used after the decision. CONTEXT not narrowed | 270-02, 270-04, 270-05, CONTEXT D-13, VALIDATION |
| W1 `LOG_PREFIX = 'account-access:'` and the conformance pins missed | Yes: `index.ts:82`, `account-access/flowConformance.test.ts:469,514`, `contestant-admin/flowConformance.test.ts:82` | Both conformance tests added to 270-02's files; `LOG_PREFIX` dropped; pins updated; acceptance `! grep -n "LOG_PREFIX = 'account-access:'"` | 270-02 |
| W2 red-first on `edge.env` impossible without a stack | Yes: the file is written in `generate_identity_provider_files` (`e2e-run.sh` ~852–891) after start | Edge file lines extracted into `tests/tests/utils/edgeEnvFile.ts` (imported by the generator) and unit-tested, the default list pinned byte-for-byte; the wrapper test keeps only the pre-start port refusal; `edge_mode` and the helper's drop proven from the evidence runs' `env-posture.txt` / `edge-host-mode.log` | 270-08 |
| W3 targeted runs missing | Yes | 01: + `invitation-contract`, `admin-contestants`, `contestant-identity-provider`; 02: + `admin-contestants`; 06: + `admin-access`; 08: the shared `emailBucket.fixture.ts` is no longer changed (the spec reads Mailpit's message API by `EmailRecord.id`), and `MAIL_REPLY_TO` / `ADMIN_ORIGIN` go only into the opt-in run's Edge file, so the default run's Edge file is unchanged and its two runs stand. 270-10's count 20 → **25** | 270-01, 270-02, 270-06, 270-08, 270-10, VALIDATION |
| W4 `mail_reply_to` passed by no root | Yes: no `infra/envs/*/supabase` root passes it | Kept module-only; recorded that the hosted Reply-To fallback stays inert until a root passes it (wiring the upstream roots keeps this repository's `rootCopies.test.ts` green, but the downstream deployment's copy would then fail its root-copy test until it follows, which this phase does not ask of it) | OPERATOR-ROUND Q4 note, CONTEXT D-11, 270-07, 270-09, 270-10 |
| W5 `function_secrets.tftest.hcl` never run | Yes: no `terraform` on PATH | Pinned Terraform 1.17.2 (CI's version) fetched from `releases.hashicorp.com` with a SHA256SUMS check: verified at revision (checksum matched; `init -backend=false` + `terraform test` of a copy of `infra/modules/supabase` passed 26/26 with `CHECKPOINT_DISABLE=1`). 270-07 runs `test-modules` red/green with it; 270-10 re-runs it on the tip; an explicit hand-over to the operator's CI only if the fetch fails | 270-07, 270-10, VALIDATION |
| W6 does the edge log carry function lines? | Partly wrong premise: 269-full's `idp-functions.log` holds `[Info] [api-keys] …` lines that `_shared/apiKeys.ts` writes with `console.info`, so function console output is forwarded | Adopted anyway: 270-04 greps its `invitation-contract` run's log for `"fn":"account-access"` and `"event":"call"`, records the prefix form, hands back before 270-08 if absent; 270-08 test 4 parses from the recorded form | 270-04, 270-08, VALIDATION |
| W7 test-only definer helper stays installed | Yes | The wrapper drops it at the start of every run without the opt-in and in the opt-in run's teardown; 270-08 and 270-10 check `pg_proc` answers 0 after a single-mode run | 270-08, 270-10, CONTEXT D-18 |
| W8 browser-shared `console.*` bypasses the sink | Partly: the `Alert`, `Input`, `TimedModal` (and seven more component) hits are inside `@component` doc-comment usage examples, never executed | `filterContext.svelte.ts` (two warns) and `jobStates.svelte.ts` (one error) converted to `log.*`; the doc-example list recorded; the guard stays server-only with the reason; operations doc says browser console output is not a server line | 270-06, 270-09, CONTEXT D-15 |
| W9 identity-callback `project` "names a uuid" vs "serves" | Yes (wording) | Aligned: `project` written only after the server credential check and the parse, when a uuid; the function serves the project the authenticated frontend server names | 270-05 Task 3, OPERATOR-ROUND Q11, CONTEXT D-13 |
| W10 270-01 and 270-06 file counts | — | Optional; not taken: 270-01 Task 2 is a mechanical rename across call sites that must land in one commit for `deno check .` to stay green | — |
| W11 privacy test anchors on `return respond(` | Yes | The call line is written once by a wrapper around the handler body; no answer arm and no `return respond(` changes, `respond()` unchanged | 270-05 Task 3 |
| W12 unset `SITE_URL` now 500s every op; `runtime.test.ts` missing | Yes (`edge-functions/+page.md` ~line 96 says only link issue fails) | Recorded in 04/05 SUMMARYs (with `ADMIN_ORIGIN` in host mode) and documented by 09; `clientErrors/runtime.test.ts` added to 270-06 | 270-04, 270-05, 270-06, 270-09, CONTEXT D-01 |

**B1, a detail decided against the suggestion.** The check and the orchestrator suggested `next=/admin/<projectId>`. Rejected after reading the frontend: `MAILED_LINK_LANDINGS` in `apps/frontend/src/lib/server/auth/mailedLink.ts` is keyed by the exact `next` and answers the Contestant App's landing for any other value, which the central host answers 404; `/admin` on the central host already lands a signed-in admin on their first admin project (`namedProjectHandle.ts`, the projectless protected-route redirect) and a recovery on `/admin/password-reset` (class `central`). So `APP_NEXT` is unchanged and no frontend change is needed; a project-scoped landing would be a frontend change outside this phase.

**Structure after revision:** `gsd-sdk query verify.plan-structure` on each of `270-01` … `270-10`: `valid: true`, no errors, no warnings (task counts 2, 2, 1, 2, 3, 2, 2, 2, 2, 3); `frontmatter.validate --schema plan` valid for all ten.
