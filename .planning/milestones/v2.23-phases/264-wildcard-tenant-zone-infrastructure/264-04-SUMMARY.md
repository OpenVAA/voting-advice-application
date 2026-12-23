---
phase: 264-wildcard-tenant-zone-infrastructure
plan: 04
requirements: [INFRA-03]
status: complete
completed: 2026-12-13
subsystem: infra
tags: [supabase, redirect-allow-list, playwright, tenant-zone, docs]
key-files:
  created:
    - tests/tests/specs/auth/tenant-redirect-wildcard.spec.ts
    - infra/scripts/tenantZone.ts
    - infra/scripts/tenantZone.test.ts
    - .planning/workstreams/multi-tenant/phases/264-wildcard-tenant-zone-infrastructure/264-HUMAN-UAT.md
  modified:
    - apps/supabase/supabase/config.toml
    - tests/playwright.config.ts
    - tests/README.md
    - apps/docs/src/routes/(content)/developers-guide/backend/authentication/+page.md
    - apps/docs/src/routes/(content)/developers-guide/deployment/+page.md
    - infra/README.md
---

# 264-04 Summary: the local `*.localhost` redirect pair, the three-value check and the apply instructions

The local auth configuration admits the confirm page of any one-label subdomain of `localhost`, and a six-test spec asks the running auth service whether it agrees. A unit test holds a deployment's `tenant_zone` equal across its bootstrap entry and its two roots. `infra/README.md` gives the seven-step apply order, and `264-HUMAN-UAT.md` is the operator's checklist for it.

**The spec was written and listed, not run.** No E2E ran here and the stack was not touched. The running local auth service has not read the new entries: it reads `config.toml` only when the stack starts, so the two "admits" tests are red until the stack is restarted.

## Commits

| Task | Commit | Message |
| ---- | ------ | ------- |
| 1 | `f0efe4989` | test: admit and observe a \*.localhost tenant subdomain's confirm page |
| 2 | `2beb2fc80` | test: hold a deployment's tenant_zone equal across its roots and its bootstrap entry |
| 3 | `0651159a7` | docs: describe applying a tenant zone |

## Orchestrator assumptions carried by this plan

1. One wildcard host with two pinned paths for the redirect entries, locally `http://*.localhost:5173/auth/confirm` and `http://*.localhost:5173/*/auth/confirm`.
2. The tenant zone is a strict subdomain of the deployment's `domain`; `tenantZone.ts` applies the same rule to all three values.
3. The deploy role's grants are in scope, so the apply order starts with the bootstrap root.
4. `HOST_HEADER`/`PROTOCOL_HEADER` belong to Phase 265; the hand-over is in `264-HUMAN-UAT.md` § Note for Phase 265.
5. [ASSUMED] behaviours stay marked unobserved; the UAT file's table lists A1 to A10 with the step that settles each.

## Task 1: the redirect pair and its spec

- `config.toml`: `additional_redirect_urls` now holds five entries in order, the local-only `https://127.0.0.1:3000` first and the two `*.localhost` entries last. The diff is that line and its comment block (16 lines changed, checked by the plan's own diff test: no changed non-comment line other than the list).
- `tests/tests/specs/auth/tenant-redirect-wildcard.spec.ts`: one helper sends `GET /auth/v1/verify?token=not-a-token&type=magiclink&redirect_to=<url>` with the publishable key and `maxRedirects: 0`, and requires a `Location`. Admitted means the `Location` has the requested origin and path, as `isRedirectAdmitted` judges it. Refused is asserted positively: the `Location`'s origin is `http://127.0.0.1:5173`. Every test uses a fresh 17-character label that starts with a letter. The port is the literal 5173 of the entries.
- `tests/playwright.config.ts`: the `auth-service-contract` project's `testMatch` is `/(public-signup-closed|tenant-redirect-wildcard)\.spec\.ts/`; its comment and its summary line each gained one clause. No other project is touched.
- `tests/README.md`: the project's row names both files (beyond the plan's file list; the row describes the project's content).
- Authentication page of the developers' guide: the allowlist sentence names the `*.localhost` pair and its bound. The login-and-password-reset page only names the setting and is unchanged.
- No unit test pins the project's shape or count; `yarn test:unit:tests` is unchanged at 536.

Static checks, all exit 0: `yarn assert:hosted-settings-parity`; `yarn assert:auth-signup-closed` (8 keys, self-test 24 cases); `scripts/tests/hostedSettingsParityGate.test.ts` 130 passed; `yarn typecheck:tests`; `yarn eslint tests/tests/specs/auth tests/playwright.config.ts` (0 errors; one "file ignored" warning for the config, which the repository's ESLint ignores); `yarn assert:e2e-coverage-tags` (1034 tests in the default run, 6 of 6 tags); `yarn test:unit:tests` 536 passed; `playwright --list --project auth-service-contract`: "Total: 8 tests in 2 files", 6 with "tenant wildcard".

## Task 2: red, green, control

| Observation | Output |
| ----------- | ------ |
| Red, before the helper existed | `Error: Cannot find module './tenantZone'`; `Test Files 1 failed (1)`, `Tests no tests` |
| Green | `Test Files 1 passed (1)`, `Tests 15 passed (15)` |
| Control: `tenant_zone = "vaa.staging.openvaa.org"` appended to `infra/envs/staging/aws/terraform.tfvars` only | `× holds every deployment to the rule`; findings `staging` / `roots-disagree` and `staging` / `entry-lacks-zone` ("…so the deploy role lacks the grants the zone needs…"); `Tests 1 failed \| 14 passed (15)` |
| After `git checkout -- infra/envs/staging/aws/terraform.tfvars` | tree clean for that file; `Tests 15 passed (15)` |

`tenantZoneFindings(infraDir)` returns findings of six kinds: `roots-disagree`, `entry-lacks-zone`, `entry-disagrees`, `outside-domain`, `origin-not-domain`, `unreadable`. Choices the plan left open:

- The Supabase root set with the AWS root unset is also `roots-disagree`.
- An entry naming another zone than the roots is its own kind, `entry-disagrees`.
- `origin-not-domain` is checked only when a root sets a zone.
- A missing variable file reads as unset.
- Environment directories the map does not name (`example`, `scratch`) are not read.

## Task 3: documents

- `infra/README.md` § Tenant zone: one paragraph under the intro naming `infra/scripts/tenantZone.test.ts`, and `### Applying a tenant zone` as the last sub-section (seven steps, the first-observations list, the rollback line). Additive; no other section touched.
- Deployment guide: `## Serving a tenant zone`, placed directly before `## Auth settings of a hosted project`. The guide has no passage on local redirect entries, so the `*.localhost` pair is named in the new section's last sentence.
- `264-HUMAN-UAT.md`: assumptions the operator may overrule, the apply order as checkboxes, the A1 to A10 table, criterion 4's four URLs, the note for Phase 265.

## Gates on `0651159a7`

Run on the working tree that became this commit, with nothing changed in between.

| Gate | Result |
| ---- | ------ |
| `terraform fmt -check -recursive infra` | exit 0 |
| `terraform-checks.sh validate` | exit 0, 8 roots |
| `terraform-checks.sh test-modules` | 55 / 23 / 22 passed, 0 failed |
| `terraform-checks.sh plan-examples` | 2 / 1 / 2 passed, 0 failed |
| `terraform-checks.sh test-bootstrap` | 12 passed, 0 failed |
| `yarn assert:unit-coverage` | exit 0, 0 violations |
| `yarn test:unit:infra` | 990 passed (975 + 15) |
| `yarn test:unit:tests` | 536 passed |
| `yarn lint:check` | exit 0 |
| `yarn format:check` | exit 0 |
| `yarn assert:hosted-settings-parity`; its test | exit 0; 130 passed |
| `config-audit-check.mjs` | exit 0 |
| **`yarn test:unit` as a whole** | **exit 1**: turbo 25 of 27 tasks. `@openvaa/dev-seed` 1 failed, 1280 passed, 2 skipped; `@openvaa/frontend` 1 failed, 12341 passed, 33 skipped |

The plan requires `yarn test:unit` green and it is not. The two failing tests are the same two as in 264-01 to 264-03 and are recorded in `deferred-items.md`: `apps/frontend/src/lib/components/labelWrap.test.ts` (fails on the base branch; this phase changes nothing under `apps/frontend`) and the dev-seed integration wiring guard (the worktree has no `.env` while the shared stack is up; adding one would seed and delete on the stack the E2E run uses). Neither was fixed. Every other workspace is green: supabase 1623, app-shared 362, repo-gates 339 passed 1 skipped, data 335, matching 67, llm 49, docs 48, argument-condensation 31, filters 22, question-info 22, core 19.

Comment read: every comment the phase added under `infra/`, `apps/`, `tests/` and `scripts/` was read against the four hygiene rules; `yarn assert:comment-hygiene` reports 0 violations. Nothing needed a separate commit.

## E2E hand-over for 264-05

- Project `auth-service-contract`: 2 → 8 tests (+6). Every other project: 0.
- The six titles, all under `the tenant wildcard redirect`:
  1. `the tenant wildcard admits a new subdomain: the unprefixed confirm page`
  2. `the tenant wildcard admits a new subdomain: a locale-prefixed confirm page`
  3. `the tenant wildcard refuses two labels in front of localhost`
  4. `the tenant wildcard refuses another path on a tenant subdomain`
  5. `the tenant wildcard refuses another port`
  6. `the tenant wildcard refuses a host that only starts with a tenant subdomain`
- Red first is still owed: against a stack started before `f0efe4989`, tests 1 and 2 fail and 3 to 6 pass. After a stack restart all six should pass. Neither state was observed here.
- Targeted projects after the restart: `auth-service-contract`, `invitation-contract`, `invitation-landing` (the last two drive the redirect list through `account-access`).
- Whether the Supabase CLI starts with a `*` in a redirect entry's host (research assumption A8, local half) is unobserved until that restart.

## Shared files touched

- `apps/supabase/supabase/config.toml`: one list line and the comment block above it.
- `tests/playwright.config.ts`: one project's `testMatch`, its comment, its summary line.
- `tests/README.md`: one table row (Prettier re-aligned the table's header rows).
- `infra/README.md` and the deployment guide: additions only, inside or beside the tenant-zone material.

## Deviations from the plan

1. `yarn test:unit` is not green as a whole (above).
2. `tests/README.md` was edited though the plan's file list does not name it.
3. The spec was not seen red or green; the plan gives that to 264-05.
4. `tenantZone.ts` reports two cases the plan's behaviour list does not name (Supabase set with AWS unset; an entry naming another zone).

## Branch

`phase/264-tenant-zone` in the worktree `/home/user/voting-advice-application/.claude/worktrees/agent-acea1306f02cffe59`, from `a3e7cdd7f`. Not pushed. Commits in order:

`8e95a2634`, `b13ba3d0c`, `0000fb753`, `6ca1dee77` (264-01); `578c2281f`, `97c211dc6`, `b33ee2570`, `360a95c5f` (264-02); `e0cf5fdf5`, `e714da843`, `72fc9bc88` (264-03); `f0efe4989`, `2beb2fc80`, `0651159a7`, and this summary's commit (264-04).

`ROADMAP.md`, `STATE.md` and `REQUIREMENTS.md` are untouched. No tracked `terraform.tfvars` and no deployment map assigns `tenant_zone`. No `.terraform/` directory or lock-file change is in the tree.
