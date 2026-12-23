---
phase: 270-edge-functions-per-project
plan: 10
subsystem: edge-functions, observability, e2e
tags: [phase-close, e2e, terraform, rebase]
requires:
  - 270-01 .. 270-09
provides:
  - Phase 270 closed on `tests/e2e-runs/270-full` (1177/1177), `270-full-consent-free` (7/7) and `270-full-edge-host` (6/6)
affects:
  - 270.1 (per-project mailer and logger), 271/272 (central-host recovery), 273 (host-mode harness)
tech-stack:
  added: []
  patterns:
    - "a Terraform test run that applies with `tenant_zone` set keeps its own `state_key`, so its optional-computed attributes do not reach the runs after it"
key-files:
  created:
    - .planning/workstreams/multi-tenant/phases/270-edge-functions-per-project/270-10-SUMMARY.md
  modified:
    - infra/modules/frontend-service/tests/frontend_service.tftest.hcl
    - .planning/workstreams/multi-tenant/REQUIREMENTS.md
    - .planning/workstreams/multi-tenant/ROADMAP.md
    - .planning/workstreams/multi-tenant/STATE.md
decisions:
  - "The frontend-service host-mode test run applies under its own state key (`host_mode`); the BODY_SIZE_LIMIT value and the 18-entry count follow v2.21's 8fcc40a50"
metrics:
  completed: 2026-12-18
  tasks: 3
---

# Phase 270 Plan 10: Phase close Summary

Phase 270 closes green on the rebased tip `ae522e69b`. Every gate passed, the Terraform module tests included, after one fix to this branch's own frontend-service test. `270-full` passed 1177/1177 in single mode, with every project's count equal to `restack/E2E-EXPECTED.json` and every title equal to `269-full` or to v2.21's `--list`. `270-full-consent-free` passed 7/7. `270-full-edge-host` passed 6/6 in host mode, equal to 270-08's evidence run.

## Tip and base

- **Rebase (2026-12-17/18):** `git rebase --onto origin/feat/admin-content-editing 65d716c40`. Old tip `1de1a05d5` (backup branch `backup/multi-tenant-foundations-1de1a05d5`), new base `7cb7ee490`, new tip `8b940b98c`, 355 commits, no conflicts. The new base's six commits add no migration and no pgTAP file, so nothing was renumbered. The rebased tree differs from the old one exactly by the base's own diff (7 files). Force-pushed with `--force-with-lease=feat/multi-tenant-foundations:1de1a05d5`.
- **E2E-EXPECTED:** recounted with `playwright test --list` (default config, `--grep-invert @probe`): 1177, the same per project, so the delta is 0. 8fcc40a50's only spec change, in `admin-questions`, changes no title.
- **Closing tip:** `ae522e69b` = `8b940b98c` + the Terraform test fix below.
- **v2.21 moved during the runs** to `3d47ac6e3` (`test(admin): the admin home's cold entry and reload wait the cold-start budget`, which changes `admin-access.spec.ts` and two evidence files). It is a test change, not planning only, so the phase closes on the base it was rebased onto, `7cb7ee490`. The next rebase brings it in. It adds no migration.

## Migration-number check

- Phase 270's one migration is `00046_project_primary_host.sql`, with pgTAP `97-project-primary-host.test.sql`, in `7fc1cc88b` (270-03). The phase's other migration diffs are the renumbering commit `95a7dae7e`, from the rebase of 2026-12-17.
- **v2.21** (`origin/feat/admin-content-editing` `7cb7ee490`, and `3d47ac6e3`): highest migration `00039_admin_import_questions.sql`, highest pgTAP `84-admin-import-questions.test.sql`.
- **v2.20** (`origin/feat/voter-production-readiness`): highest migration `00034_account_mail_branding.sql`, highest pgTAP `79-admin-job-store.test.sql`.
- This workstream holds `00040`–`00046` and pgTAP `85`–`97`, so no renumbering is pending. v2.20 is not an ancestor of this branch. When it lands, its `00033`/`00034` and pgTAP `78`/`79` numbers clash with v2.21's, so that renumbering falls to v2.20's rebase.

## Gates on the tip

| Gate | Result |
|---|---|
| `yarn install`, `yarn build` | 0 |
| `yarn typecheck`; `@openvaa/frontend typecheck`; `@openvaa/supabase typecheck` (`deno check .`) | 0 / 0 / 0 |
| `yarn lint:check`, `yarn format:check` | 0 / 0 |
| `DENO_CERT=/root/.ccr/ca-bundle.crt yarn test:unit` | 0 |
| `yarn db:reset`, `yarn test:db` | 0; 105 files / 4937 tests, PASS |
| `yarn db:lint:sql` | 0 |
| `yarn assert:migrations-frozen` | 0 (46) |
| `yarn check:schema-equivalence` | 0 (EQUAL) |
| `yarn db:types` on a fresh reset | no diff. A first run after `test:db` picked up the pgTAP helpers; it was discarded and regenerated after a reset, as 270-03 recorded |
| `yarn workspace @openvaa/docs build` | 0 |
| `infra/scripts/terraform-checks.sh test-modules` (Terraform 1.17.2, zip sha256 `e6f16b2f0b137ee5729caa8c4e79a3bae4ee261acd198a1fcfa8584a6296605b` matched the SHA256SUMS line, `CHECKPOINT_DISABLE=1`, binary in the scratchpad) | 0 after the fix: frontend-service 59/59, pipeline-roles 23/23, supabase 34/34 (`function_secrets`, `legacy_keys`, `settings`) |
| `infra/scripts/terraform-checks.sh validate` | 0, 8 roots (`init -backend=false`, no plan, no apply, no backend) |

`.env`'s `PUBLIC_SUPABASE_PUBLISHABLE_KEY` and `SUPABASE_SECRET_KEY` were compared with `supabase status -o env` without printing them. They matched before the runs and again after the container restart.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 1 - Bug] The frontend-service host-mode Terraform test was red, and so was the run it had hidden**
- **Found during:** Task 1 (the `test-modules` gate), with 8fcc40a50 on the base.
- **Issue:** 8fcc40a50 fixed v2.21's three count assertions. `host_mode_from_the_tenant_zone` is this branch's own run (265-03, `a0f37bb38`). It still gave no `BODY_SIZE_LIMIT`, so the task definition's precondition refused it, and its count read 17 entries (15 passed, 1 failed, 43 skipped). With that fixed, the runs after it were reached and `cdn` failed. The host-mode apply had left `*.vaa.test.example.org` in the shared state's `aws_acm_certificate.viewer.subject_alternative_names`, and an unset `tenant_zone` leaves that optional-computed attribute as it was. The same `cdn` failure reproduces on the pre-v2.21 tree `cd5489f82`, so it is this branch's defect, not v2.21's.
- **Fix:** `BODY_SIZE_LIMIT = "16M"` in that run's values, the count `18 - 2 + 3`, and `state_key = "host_mode"` on the run.
- **Files modified:** `infra/modules/frontend-service/tests/frontend_service.tftest.hcl`
- **Commit:** `ae522e69b`
- `deferred-items.md`'s 270-07 entry is resolved by 8fcc40a50 plus this commit.

### Other deviations

- **Targeted-run record:** per the operator ruling of 2026-12-17, per-plan targeted runs were skipped. The only targeted runs on record are 270-01's two early runs and 270-08's opt-in runs (table below), not the 25 the plan's acceptance listed. `270-full` covers every project those runs would have covered.
- **Helper check timing:** the `pg_proc` count of `test_project_primary_host_set` was taken after the container restart that followed `270-full`, not immediately after it. It answered 0. The volume persisted, the single-mode run only drops the helper (its start-of-run line is in `270-full/edge-host-mode.log`: `drop at start … DROP FUNCTION`, with "does not exist, skipping"), and nothing ran between the two. After `270-full-edge-host` it answered 0 again.
- **v2.21-changed projects' titles** were checked against `playwright test --list` on a worktree of the base `7cb7ee490` (1169 tests there; the tip adds `perm-locale-subset` 6 and `auth-service-contract` +6, and removes 4 from `perm-contestant-nominations`, all from earlier v2.22 phases and already in `E2E-EXPECTED.json`).

## Targeted-run record (270-01 .. 270-09)

| Plan | Run dir | Exit | Void | expected / unexpected / skipped / flaky | Delta | Titles |
|---|---|---|---|---|---|---|
| 270-01 | `tests/e2e-runs/270-01-invitation-contract` | 0 | no | 18 / 0 / 0 / 0 | 0 | equal to 269-full |
| 270-01 | `tests/e2e-runs/270-01-admin-contestants` | 0 | no | 49 / 0 / 0 / 0 | 0 | equal to 269-full |
| 270-01 | `tests/e2e-runs/270-01-contestant-identity-provider` | 130 (stopped by the ruling) | no | — | — | not evidence |
| 270-02 .. 270-07, 270-09 | — | skipped per ruling 2026-12-17 | | | | |
| 270-08 | `tests/e2e-runs/270-08-edge-host-red` (planted control) | 1 | no | 0 / 1 / 5 did not run / 0 | — | seen red, reverted |
| 270-08 | `tests/e2e-runs/270-08-edge-host-mode` (evidence, `0fd583137`) | 0 | no | 6 / 0 / 0 / 0 | +6 standalone | baseline for 270-full-edge-host |

## The three closing runs (tip `ae522e69b`, sequential, `no_deps=0`)

| Run dir | Command | Exit | Void | expected / unexpected / skipped / flaky | edge_mode | Verdict |
|---|---|---|---|---|---|---|
| `tests/e2e-runs/270-full` | `tests/scripts/e2e-run.sh --run-dir tests/e2e-runs/270-full --no-db-reset --no-watch` | 0 | no | **1177** / 0 / 0 / 0 (72 min, 3 workers) | single | green. Every project's count equals `E2E-EXPECTED.json`, none missing, summed delta 0. All 135 projects outside v2.21's set have titles equal to `269-full`. The v2.21 projects (admin-questions 101, admin-contestants 48, admin-access 19, admin-a11y-scan 20, admin-nomination-review 48, the perm-question-drafts triad 7+1+1, contestant-identity-provider 34, contestant-identity-provider-matrix 14) have titles equal to `--list` on the base. Preflight passed (`preflight-successes` 1), `restore: ok` |
| `tests/e2e-runs/270-full-consent-free` | `PLAYWRIGHT_ANALYTICS_STANDALONE=1 ANALYTICS_PROVIDER=log ANALYTICS_CONSENT_MODE=free tests/scripts/e2e-run.sh --run-dir tests/e2e-runs/270-full-consent-free --no-db-reset --no-watch --project analytics-consent-free` | 0 | no | 7 / 0 / 0 / 0 | single | green, titles equal to `269-full-consent-free` |
| `tests/e2e-runs/270-full-edge-host` | `FRONTEND_PORT=5173 PLAYWRIGHT_EDGE_HOST_MODE=1 tests/scripts/e2e-run.sh --run-dir tests/e2e-runs/270-full-edge-host --no-db-reset --no-watch --project edge-host-mode` | 0 | no | 6 / 0 / 0 / 0 | host | green, the count and titles equal to `270-08-edge-host-mode`. Helper absent afterwards (`pg_proc` 0) |

Hand-over checks in `270-full`:
- **270-06 (A2, live).** `devserver.log` has 434 lines with `"project":`.
  - On a server `log.*` line, for example `{"level":40,…,"msg":"project_locale_settings answered no row for project …","attributes":{"project":"00000000-0000-0000-0000-0000000000e2"}}` and `{"level":50,…,"msg":"A DataProvider returned an invalid result.","attributes":{"reason":"empty","project":"…e2"}}`.
  - On a `Client error` line: `{"level":50,…,"msg":"Client error",…,"attributes":{"kind":"rejection","app":"contestant",…,"project":"00000000-0000-0000-0000-0000000000e2"}}`.
  - So `getRequestEvent` answers inside the sink after an `await` in Vite dev.
- **270-08.** `env-posture.txt` reads `edge_mode=single`. `edge-host-mode.log` holds the single-mode start-of-run helper drop (`drop at start: 2026-12-17T22:49:11Z`, `DROP FUNCTION`).

## Operator round as applied

No box in `270-OPERATOR-ROUND.md` is ticked except the operator's confirmation of Q8 (a) on 2026-12-17, so every item stands at its ★:
- **Q1–Q3, Q5–Q7, Q11:** ★.
- **Q4 ★:** `MAIL_REPLY_TO` is the fallback Reply-To. It is inert on hosted deployments until a Supabase root passes `mail_reply_to`.
- **Q8 ★ (a), confirmed by the operator 2026-12-17:** in host mode, Admin App links start with `ADMIN_ORIGIN` and carry `next=/admin`, which lands on the administrator's first project.
- **Q9 ★:** nothing applied.
- **Q10 ★:** a standalone opt-in `edge-host-mode` project.

No stop item was taken.

## Hand-overs

- **To 270.1:** `sendMail(mail, settings)`, `bindLog` and the `mail` line are the per-project mailer and logger its notification uses.
- **To 271/272 and downstream:** an Admin App recovery asked from the central host itself names no project and is still refused (Q8).
- **To the operator:**
  - The Supabase module change is unapplied (Q9). The order is a verified primary host for each project first, then apply with `tenant_zone`.
  - The hosted Reply-To fallback is inert until a Supabase root passes `mail_reply_to`. The downstream deployment's root copy follows only when upstream's roots pass it.
  - A deployment whose AWS root sets `central_host_label` to anything but `admin` must pass the same value to its Supabase root.
- **To 273:** `PLAYWRIGHT_EDGE_HOST_MODE` and the test-only helper `test_project_primary_host_set` exist. The central Admin App link has been checked by origin only. Opening it end to end on a host-mode frontend (the confirm page on the central host, then `/admin` or `/admin/password-reset`) belongs to 273's harness.
- **Terraform:** no CI hand-over is needed; `test-modules` is green locally with the pinned 1.17.2.
- **Migrations:** `00046`/`97`; no renumbering pending. v2.21's `3d47ac6e3` adds none.
- **Next rebase:** v2.21 `3d47ac6e3` (an `admin-access` spec change) is not on this branch. Recount `E2E-EXPECTED.json` then.

## Pending operator review (consolidated, 270-01 .. 270-10)

**270-01**
1. `siteUrl` is kept as the parameter name in `servedProject.ts` (`projectOrigin({ siteUrl, primaryHost })`), against the plan's literal grep. No link builder uses it.
2. The error texts follow the interfaces block ("SITE_URL is not a bare http or https origin", "The link origin is not …"), not PATTERNS' "the project origin".
3. The two `flowConformance.test.ts` files listed in the plan were left unchanged. One `addressConfirmation` test title was reworded to "the project origin".

**270-02**
4. The sender-name rule is a private copy in `mailTemplates.ts`. With the SQL rule and `isMailSenderName` in `@openvaa/app-shared`, that makes three copies.
5. `bareAddress` understands only a bare `SMTP_FROM` or `Name <addr>`. Any other form sends from `SMTP_FROM` as written, with no display name.
6. The `account-access` conformance pin now forbids only `cc`/`bcc`; `replyTo` is pinned to `identity.replyTo`.

**270-03**
7. The 07 census has three assertions, not a pair.
8. The generated type is `Returns: string` although the function can answer NULL. No `database.merged` override was added.
9. pgTAP 97's anon refusal also rests on the table privilege.

**270-04**
10. The call line is written once, in `handleRequest`, after `serveRequest`, with no `answered(...)` helper.
11. The served request moved into `serveRequest`, and the pins were moved with it.
12. The harnesses keep `mail` lines apart (`recorded.mailLines`).
13. The deps' doc comments now say that only a `mail` line names a locale.

**270-05**
14. New pure module `send-email/bulkSend.ts`, needed because vitest cannot load `npm:nodemailer`.
15. `identity-callback` has five `console.error` lines, not six.
16. `identity-callback` writes a `call` line for OPTIONS as well, with no project.
17. The served decision uses the service-role client that is made after the authority check.
18. The `copy-link` origin failure logs the generic message.

**270-06**
19. New `$app/server` vitest stub, plus two `vitest.config.ts` changes.
20. The raw-write guard uses the TypeScript compiler API, not `comment-spans.mjs`.
21. The hooks test uses a recording array; `vi.fn` recorded 0 calls, cause not pinned.
22. The JWKS non-200 branch has two fixed messages.

**270-07**
23. The supabase module was tested directly, not through `test-modules`. This is moot now that `test-modules` is green.
24. Two extra runs in `function_secrets.tftest.hcl`.
25. `deferred-items.md` was created. Its entry is now resolved by 8fcc40a50 and `ae522e69b`.
26. The `tenant_zone` paragraph on the hosted-settings page gained two sentences.

**270-08**
27. The planted control edits `edgeEnvFile.ts`.
28. The host-mode check is behavioural.
29. No `invitation-contract` evidence run was made, per the ruling.
30. A failed teardown drop warns but does not change the exit status (making it a status-9 failure is a one-line change).
31. An extra row in `tests/README.md`'s opt-in table.
32. The spec uses per-project `SupabaseAdminClient`s and editors registered with `acceptTermsOfUse: false`.

**270-09**
33. The CLAUDE.md text was handed back. It has since been applied in `8b940b98c`.
34. Four docs pages beyond the plan's list were corrected.
35. The Logs Explorer and CloudWatch Insights queries have not been run against a hosted project.
36. One Edge Functions page sentence (the data writer's project) changed in Task 2's commit.

**270-10**
37. The frontend-service test fix (`state_key = "host_mode"` on the host-mode run) touches a v2.22 test. The same `BODY_SIZE_LIMIT` line could instead come upstream as a follow-up to v2.21's 8fcc40a50.
38. The phase closes on base `7cb7ee490`, not v2.21's newer `3d47ac6e3`.

**Throughout 270-01..09:** the orchestrator's instructions overrode the plans' execution constraints. Each commit was pushed, STATE and ROADMAP were updated by hand, and targeted runs were skipped per the ruling.

## Known Stubs

None.

## Threat Flags

None. T-270-28: the exit, the void marker, `edge_mode`, the per-project counts and the titles were all checked mechanically. T-270-29: v2.20 and v2.21 were re-checked.

## Self-Check: PASSED

- FOUND: `tests/e2e-runs/270-full` (exit 0, no VOID marker, 1177/0/0/0, `edge_mode=single`)
- FOUND: `tests/e2e-runs/270-full-consent-free` (exit 0, no VOID marker, 7/0/0/0)
- FOUND: `tests/e2e-runs/270-full-edge-host` (exit 0, no VOID marker, 6/0/0/0, `edge_mode=host`)
- FOUND: commit `ae522e69b`
