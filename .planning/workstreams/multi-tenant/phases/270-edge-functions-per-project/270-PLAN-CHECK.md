# Phase 270 — plan check

Checked 2026-12-17 by the planner acting as plan checker (no subagent tool in the planning session), against ROADMAP § Phase 270, REQUIREMENTS EDGE-01..03 and OBS-01, `270-CONTEXT.md`, `270-OPERATOR-ROUND.md` (plans written at every ★) and the CLAUDE.md rules.

**Verdict: PASS** — 10 plans, no blocker. Two findings were fixed in the plans before this check closed (listed at the end).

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
