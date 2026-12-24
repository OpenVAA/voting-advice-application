# Phase 274: Multi-Tenant Sign-off, Upgrade Proof and Docs — Research

**Researched:** 2026-12-21 on `35c89b3b5` (`feat/multi-tenant-foundations` = `origin`; draft PR #960, base `akita-ship-wip` `1fe3f8ec2`; Phase 273 verified human_needed 3/3)
**Domain:** Milestone close. Four scratch specs join the canonical E2E suite. One full single-mode E2E run plus the opt-in runs. Proof that a v2.21 single-project deployment upgrades with no setting change. A documentation and skills audit. Confirmation that the base and the prerequisites hold.
**Confidence:** HIGH for the tree, the git topology and the docs gaps: each was read or measured, with file and line. MEDIUM for the cost of the full run (A1) and for the local upgrade recipe (A3–A6). Both are settled by the first task that depends on them.
**Mode:** subagent research for `/gsd:plan-phase`. No stack, no `yarn db:*`, no dev server, no E2E run, no commit, no code change. Only this file was written. Read-only checks made:
- `git fetch origin feat/admin-content-editing akita-ship-wip main feat/voter-production-readiness feat/multi-tenant-foundations deploy/staging`.
- The REST API for PR #960 and PR #959.
- `cd tests && npx playwright test --list`:
  - default `--grep-invert @probe`: **1199 in 167 files**;
  - `scratch-downstream-fixture`: 11;
  - `scratch-central-bank-id`: 9;
  - `scratch-central-recovery`: 6;
  - `scratch-two-project-isolation`: 8;
  - `edge-host-mode`: 6;
  - `analytics-consent-free`: 7.
- `git apply --check` of the eight 273 plant patches: all eight apply.
- `.claude/scripts/audit-skill-drift.sh`.

<user_constraints>
## User Constraints

There is no `274-CONTEXT.md`. The constraints below are the standing ones, quoted or copied from their sources. The ★ answers in § Decision options and § STOP items stay discretion until an operator round confirms them.

### Locked by the roadmap and the requirements
- **ROADMAP § Phase 274** (ROADMAP.md:393-403). Goal: "The milestone is documented, proven green, and proven harmless to an existing single-project deployment."
  - **SC1:** "The deployment guide documents both resolution modes, adding a subdomain project, the per-deployment bootstrap, the central callback and the downstream contract; the `database`, `components` and Edge Function skill text changed by this milestone is updated (each earlier phase updates its own in the same commits; this phase checks none is missing)."
  - **SC2:** "One complete full E2E run (`tests/scripts/e2e-run.sh`, not void) in `single` mode is green with 0 failed and 0 did-not-run, judged against the last full run with the milestone's summed test-count deltas, and the two-project `host`-mode spec is green."
  - **SC3:** "A single-project deployment at v2.21 upgrades to this milestone with no setting change and no behaviour change, and with no `project_domains` row (a `single`-mode deployment does no host lookup), proven on a scratch deployment or the hosted staging project (operator touchpoint)."
  - **SC4:** "After the last rebase, migration numbers are re-checked against v2.20 and v2.21, and the prerequisites XC-4, SRV-1 and XC-56 are confirmed present on the base."
  - **Canonical suite (operator E2E policy, 2026-12-18):** "the throwaway specs of the milestone's phases join the canonical suite here, before the full run": Phase 271's `downstream-fixture.scratch.spec.ts`, Phase 272's `central-bank-id` and `central-recovery`, Phase 273's `two-project-isolation` "and any other phase's `_scratch/` specs are moved out of `_scratch/`, given their `tests/README.md` inventory rows and their `E2E-EXPECTED.json` decision (default or opt-in). SC2's 'two-project `host`-mode spec is green' is a run of that project with both host-mode flags, beside the single-mode full run; Phase 273's eight plant patches … can be re-run there."
- **CLOSE-01..03** (REQUIREMENTS.md:339-354), verbatim in substance:
  - **CLOSE-01:** the guide documents the five topics, and the `database`, `components` and Edge Function skill text the milestone changes is updated.
  - **CLOSE-02:** a full E2E run is green in `single` mode against the last full run with the summed deltas, and the two-project `host`-mode spec is green.
  - **CLOSE-03:** a single-project deployment upgrades from v2.21 with no setting change and no behaviour change. "A `single`-mode deployment does no host lookup, so it needs no `project_domains` row. This is proven on a scratch deployment or on the hosted staging project."
- **Standing rules** (ROADMAP.md:26-35):
  - The cardinal E2E rule: red or did-not-run blocks, void is not evidence, no known-flaky exemption.
  - Single-project deployments keep working unchanged, and `OpenVAA/deploy-nuortenvaalikone` must not be required to change a setting.
  - Prerequisites are not redone.
  - Migration numbers are re-checked against v2.20 (`feat/voter-production-readiness`) and v2.21 (`feat/admin-content-editing`).
  - Comment hygiene.
  - A guard counts once it has been seen failing.
- **Operator touchpoint** (ROADMAP.md:49): "Phase 274: CLOSE-03's upgrade proof on a scratch deployment or the hosted staging project."

### The operator's E2E policy of 2026-12-18 (271-CONTEXT § Revision 2)
- "the full suite runs only at milestone completion, and new features' tests are integrated into the canonical suite only there". Phase 274 is that completion. Its full run is **the milestone's one full run since `270.1-full-4`**.
- Phases 272 and 273 each moved their closing full run here by a dated note (ROADMAP.md:358, :384; operator answers of 2026-12-21).

### Project instructions (CLAUDE.md)
- Full E2E: `tests/scripts/e2e-run.sh --run-dir tests/e2e-runs/<name> --no-db-reset --no-watch`. `openvaa-stack-up` first, because Docker is not started at boot.
- The wrapper keeps only its **last** `--project`, so each opt-in project is its own run.
- `E2E_SLOW_HOST=1` gives 3 workers and 180 s per test on this 4-CPU box.
- A preflight in global setup aborts any run whose server is not this checkout on the suite's project. In host mode it also proves resolution by host.
- Comments: no historical narrative, no planning references beyond `see phase N`.
- `CLAUDE.md` itself is edited only on the operator's word. Phases 271–273 handed their sentences back and the orchestrator applied them.

### Hand-overs into 274 (STATE.md, SUMMARYs)
- **From 271** (271-12-SUMMARY:84):
  - `scratch-downstream-fixture` joins the canonical suite, with an inventory row and an `E2E-EXPECTED.json` decision.
  - Its address prefix moves into `INVITATION_ADDRESS_PREFIXES`.
  - "the contract page's worked-example run command names `scratch-downstream-fixture` and must follow the rename".
  - 271's canonical delta is 0.
  - `271-HUMAN-UAT.md`: three items "deferred by the operator on 2026-12-20; revisit before milestone close (Phase 274)".
- **From 272** (272-16-SUMMARY:111-114):
  - `scratch-central-bank-id` and `scratch-central-recovery` join; "both are opt-in because they need host mode".
  - Canonical delta 0.
  - "The guide's central-callback text needs checking."
  - `272-HUMAN-UAT.md` holds four operator items: Idura registration with a hosted third-subdomain bank-ID sign-in, the hosted smoke over `smoke_hosts`, a hosted multi-project load run, and the review of executor choices.
- **From 273** (273-06-SUMMARY:138-145):
  - The spec joins "opt-in, both host-mode flags, inventory row, `E2E-EXPECTED.json` decision".
  - SC2's two-project spec is a run of that project.
  - "The eight plant patches can be re-run there. Under P5, a seeded suite project is expected."
  - "The full single-mode run."
  - `273-HUMAN-UAT.md` item 1 (review) is pending. Item 2 (the two CLAUDE.md sentences) appears **already applied** by tip commit `35c89b3b5`: CLAUDE.md now carries both sentences. Only the UAT record needs updating.
- **Open phases** (STATE, ROADMAP.md:59, :64):
  - Phase 264 is unchecked: the Terraform and hosted Supabase applies wait on the operator, `264-HUMAN-UAT.md`, and `264-VERIFICATION.md` is `gaps_found`, overridden by operator ruling 3.
  - Phase 269 is open: STATIC-04/05 wait on v2.20 BRAND-01/02.
  - Neither is in 274's success criteria. Both bear on **milestone** close (§ F14, S6).

### Deferred / out of scope
- Any multi-project UI (milestone boundary).
- STATIC-04/05: they wait on v2.20, which has not restacked (F11).
- The hosted 264/272 operator items: Idura, Terraform applies, the hosted smoke and load run. They are listed for the close record only.
- Nonce/PKCE on the tenant callback, `probe-hosted.mjs` thresholds and `--host` in `deploy.yml`: 272 follow-ups.
</user_constraints>

<phase_requirements>
## Phase Requirements

| ID | Description | Research Support |
|----|-------------|------------------|
| CLOSE-01 | The deployment guide covers both modes, adding a subdomain project, the per-deployment bootstrap, the central callback and the downstream contract; the skills follow | F9 (guide coverage and gaps with line numbers), F10 (skills and Edge docs gaps), D6 |
| CLOSE-02 | A full E2E run is green in single mode against the last full run plus the summed deltas; the two-project host-mode spec is green | F1–F5 (canonical integration, the expected counts, how to judge without `270.1-full-4` on this host), D1–D4, S3, P1–P9 |
| CLOSE-03 | A v2.21 single-project deployment upgrades with no setting change and no behaviour change, and with no `project_domains` row | F12–F13 (what changes for a single-mode deployment, what can be proven locally), D5, S2, S4 |
| (SC4) | The base, migration numbers and prerequisites are re-checked after the last rebase | F6–F8, S1 |
</phase_requirements>

## Summary

**No rebase is needed now, and SC4 can be recorded from git alone.**
- The branch was rebuilt on `akita-ship-wip` `1fe3f8ec2` on 2026-12-20. v2.21 was merged (squashed) into that branch there (`8005b5e50`, `f4a815e3b`).
- PR #960 targets `akita-ship-wip` at `1fe3f8ec2` and reports `mergeable_state: clean`.
- After `git fetch`, `origin/akita-ship-wip` is still `1fe3f8ec2`, which is an ancestor of HEAD.
- XC-4 (`fc0e10348`), SRV-1 (`f12ab7745`) and XC-56 (`5be3ce6cf`) are ancestors of both HEAD and the base.
- v2.21's final branch `e2cfc601a` has migrations byte-identical to the base (00001–00037).
- This branch appends `00038`–`00046` and pgTAP `85`–`99a`, and changes no earlier migration.
- v2.20 (`d262fa148`, still on `77965c408`, not restacked, in Phase 228) carries `00033_public_branding`, `00034_account_mail_branding` and `00035_public_posters`:
  - They collide by number with v2.21's `00033`–`00035`, which are already on the base. Renumbering is v2.20's job at its restack.
  - Their bodies re-issue `get_public_app_settings` and `account_access_mail_settings`, which this branch's `00041`/`00042` also re-issue. That is a body merge for whichever lands second.
  - They use no refusal code `OV1xx`.
- STATE no longer records the base: line 126 still names `65d716c40`, and `1fe3f8ec2` appears nowhere in `.planning/`. 274 should restore it.

**All four scratch specs stay opt-in, so the default full run's expected total is unchanged at 1199.**
- Each needs a dev server in a mode no default run serves:
  - the downstream fixture overlay;
  - frontend host mode, for the other three;
  - edge host mode too, for recovery and two-project.
- The wrapper starts one server per run, and the config refuses each flag in a run that does not name its projects.
- Opt-in precedent: `edge-host-mode` (6) and `analytics-consent-free` (7) have **no** `E2E-EXPECTED.json` entry, have a row in the README's "Opt-in" table, and are run beside every full run with their counts recorded in the SUMMARY (`270.1-full-consent-free`, `270.1-full-edge-host`).
- The summed deltas since `270.1-full-4` are 0 (271: 0, 272: 0, 273: 0, and 274's moves are opt-in). So SC2's judgement is "1199, every project equal to `restack/E2E-EXPECTED.json`".
- `270.1-full-4` is not on this host. Its commit `cfe263146` no longer exists, because the 2026-12-20 rebuild rewrote it. Titles are therefore judged against `--list` on the tip and, for continuity, `--list` at `776c54572`, the rebuilt image of 270.1's close (F4).

**The full run is the first since the 2026-12-20 rebuild onto `akita-ship-wip`, and it is long.**
- `270.1-full-4` took 87 min.
- `272-close-idp-matrix` (1054 tests) took 1.1 h on this box under `E2E_SLOW_HOST=1`.
- Plan for about 75–90 min per attempt, not the ~42 min of the v2.16 suite.
- 270.1 needed four full runs (three real timing defects).
- The rebuild's reconcile commit `f4a815e3b` changed Admin pages and `admin-access.spec.ts` bodies that only targeted runs have seen since.

**CLOSE-03 can be proven locally on a scratch deployment, with one honest caveat.**
- A single-mode v2.21 deployment's upgrade has three steps: push `00038`–`00046`, deploy the functions (now five, with `support-notify`), deploy the image.
- No Terraform input, function secret, `.env` key, `deployment_settings` value or `project_domains` row is needed:
  - every new input defaults to null or `single`;
  - the single-mode task and function environments are unchanged (F12);
  - `support-notify` reads the existing `storage_config` rows.
- The Supabase CLI 3.3.0 has `supabase db reset --version 00037 --no-seed` and `supabase migration up`, the local equivalent of `push-migrations.sh`'s `db push`. A DB can therefore be put at v2.21, written by v2.21 code from a worktree at `1fe3f8ec2` (the same shared stack, since both checkouts have no slot), then upgraded in place and served by the tip.
- **Caveat:** "no behaviour change" cannot be literal. The milestone deliberately changes single-mode behaviour:
  - Contact support becomes a form;
  - a locale prefix the project does not serve answers 307;
  - two static keys are refused at build;
  - analytics events are stamped;
  - Edge log lines are JSON.
- A deployment that set `dataAdapter` or `publisherLogo` in `instance/staticSettings.json` **must** change that file. The real downstream (`deploy-nuortenvaalikone` `42e0716`) sets neither. S4 asks the operator to accept an allowlist of intended differences.

**The docs mostly hold. CLOSE-01's real gaps are few and specific (F9, F10):**
- no "adding a subdomain project" procedure in the guide;
- no link from the guide to the downstream contract;
- single mode is only a closing sentence;
- "the four Edge Functions" where there are five;
- the `verify_jwt` sentence omits `support-notify`;
- no "upgrading a single-project deployment" passage;
- the `database` skill's headline counts predate the milestone (21 tables, 92 pgTAP files, 35 schema files; the tip has 25 public tables, 108 pgTAP files and 42 schema files);
- STATE's base line is stale.

**Primary recommendation:** five plans in four waves. (1) operator round and SC4 record; (2) the canonical move; (3) docs and skills; (4) the local upgrade proof; (5) the close: gates, one full single-mode run, six opt-in runs, plant re-runs per S3, and the records. Open with the operator round, because S2 (the venue of the upgrade proof) and S5 (combine the full run with the upgrade or not) change the shape of plans 4–5.

## Architectural Responsibility Map

| Capability | Primary Tier | Secondary Tier | Rationale |
|------------|-------------|----------------|-----------|
| Canonical suite membership, opt-in gates | E2E harness (`tests/playwright.config.ts`, `tests/README.md`) | Wrapper (`tests/scripts/e2e-run.sh` flags) | A project's collection and its env gate live in the config. The wrapper only starts the matching server |
| Expected counts and the judgement | Planning record (`restack/E2E-EXPECTED.json`, SUMMARY) | `e2e-evidence.mjs` / `e2e-spec-verdict.mjs` | No code consumer reads `E2E-EXPECTED.json` (grep: only `.planning/` references) |
| Single-mode project resolution | Frontend server (`PROJECT_RESOLUTION` unset → `single`, `PUBLIC_PROJECT_ID`) | Edge Functions (same rule) | A single-mode deployment does no host lookup, hence no `project_domains` row |
| Upgrade of a deployment | Database migrations (`db push` / `migration up`) | Edge deploy; image deploy | Migrations append only (`00038`–`00046`); no data migration needs an operator value |
| Deployment docs | `apps/docs/.../developers-guide/deployment/+page.md` | env-vars, edge-functions, admin-app, downstream-contract pages | One entry point per CLAUDE.md § Deployment |
| Agent skills | `.claude/skills/{database,components}` | `.claude/scripts/audit-skill-drift.sh` | Date-based drift does not catch stale headline counts (F10) |

## Findings

### F1. The scratch specs: exactly four, all opt-in, all named in the 274 paragraph
`tests/tests/specs/_scratch/` holds `README.md` and four specs. There is no other `_scratch` spec in any phase.

| Spec (lines) | Project | Flags | Own tests | Listed (with dependencies) | Depends on | Address prefix |
|---|---|---|---|---|---|---|
| `downstream-fixture.scratch.spec.ts` (281) | `scratch-downstream-fixture` | `PLAYWRIGHT_DOWNSTREAM_FIXTURE=1` | 9 | 11 | `data-setup-base` | `e2e-scratch-downstream-fixture-` (`:36`) |
| `central-bank-id.scratch.spec.ts` (564) | `scratch-central-bank-id` | `FRONTEND_PORT=5173 PLAYWRIGHT_FRONTEND_HOST_MODE=1` | 7 | 9 | `data-setup-base` | dataset `e2e-bankauth-idp-`, label `e2e-272-third` |
| `central-recovery.scratch.spec.ts` (209) | `scratch-central-recovery` | + `PLAYWRIGHT_EDGE_HOST_MODE=1` | 4 | 6 | `data-setup-base` | `central-recovery-` (`:41`) |
| `two-project-isolation.scratch.spec.ts` (956) | `scratch-two-project-isolation` | both host flags; throttle clear first | 8 | 8 | nothing | `e2e-273-` (`:68`), ids `…273a01`/`…273b01` |

[VERIFIED: `ls`, `wc -l`, `--list` per project, grep.]

Every place that names a scratch project or `_scratch/` (outside `.planning/` and the run directories) [VERIFIED: grep]:

- `tests/playwright.config.ts`:
  - guard texts `:1250-1253` (edge), `:1279-1281` (downstream) and `:1309-1312` (frontend host);
  - the comment blocks `:1286`, `:1320`;
  - `testDir: './tests/specs/_scratch'` and `testMatch` at `:1290-1292`, `:1324-1348`;
  - header bullets `:1408-1409`.
- `tests/README.md` (`:90-119`, the host-mode run section; "7 tests"/"4 tests" are the specs' own counts). The Opt-in table `:811-818` has no scratch row yet.
- `tests/tests/specs/_scratch/README.md`, the table and the run commands.
- `tests/tests/utils/e2eRunFrontendHostMode.test.ts:37`, which spawns the wrapper with `--project scratch-central-bank-id`.
- Comments only: `tests/scripts/e2e-run.sh:28` and `tests/scripts/fixtures/support-throttle-clear.psql:11`.
- `tests/downstream-fixture/README.md:34` ("the fixture's own scratch project").
- `apps/docs/.../configuration/downstream-contract/+page.md:188-190`, the run command.
- `CLAUDE.md:52`. That edit is the operator's (§ User Constraints).
- Each spec's header docblock ("A throwaway, tightly scoped test outside the canonical suite …", `:22`/`:23`/`:33`/`:34`).

The wrapper hard-codes no scratch name; it keys on the flags. The built docs under `apps/docs/build` and `.svelte-kit` also carry the old run command, but they are build output.

### F2. E2E-EXPECTED.json and opt-in projects: the precedent
- `restack/E2E-EXPECTED.json` is a flat map of project → count with a `total` key, `1199`. The per-project counts sum to 1199.
- It holds **only default-run projects**. `edge-host-mode`, `analytics-consent-free`, `analytics-default-standalone`, `visual-regression`, `voiceover` and `translation-review-shots` have no key [VERIFIED: python read].
- No script reads it. Every consumer is a planning document [VERIFIED: grep over `*.ts/*.sh/*.mjs/*.js/*.json`].
- Opt-in projects are documented in `tests/README.md` § Specialised projects → "**Opt-in** (excluded from the default run — see each row for the reason)" (`:809-818`), one row each: Enable with / Spec dir / Depends on / Why opt-in.
- Their counts are recorded per close in the SUMMARY: for example 270.1-14 "`270.1-full-consent-free` (7/7), `270.1-full-edge-host` (6/6)", and `restack/RESTACK.md:138` for consent-free.
- CI runs only `analytics-consent-free` and `visual-regression` as separate jobs (`.github/workflows/main.yaml:640`, `:720`). `edge-host-mode` has no CI job [VERIFIED: grep].
- **Consequence:** the "E2E-EXPECTED.json decision" for all four is **opt-in → no key**. That leaves `total` at 1199 and SC2's expected figure at 1199. The alternative is a sibling record (D2).

### F3. Why none of the four can join the default run
- The default run serves one frontend in single mode on `localhost`, with no overlay, and the Edge Functions in single mode (wrapper). Each of the four needs a different server posture, chosen per run by a flag:
  - `PLAYWRIGHT_DOWNSTREAM_FIXTURE` sets `OPENVAA_INSTANCE_DIR` on the dev server (`e2e-run.sh:1715`). It adds a nav entry, messages and a project selection that `admin-a11y-scan` and others do not expect (271-CONTEXT D-19).
  - `PLAYWRIGHT_FRONTEND_HOST_MODE` puts the suite project on `e2e.localhost`, and its preflight requires 404 on unmapped hosts (CLAUDE.md § E2E preflight). Every single-mode spec would fail on it.
- The wrapper refuses the downstream fixture together with either host flag (`e2e-run.sh` 273-RESEARCH F7), and the config refuses each flag without named projects.
- Folding them into the default run would mean a multi-posture wrapper (several servers per invocation). That is a harness project, not a move. Not recommended.

### F4. Judging the full run without `270.1-full-4` on this host
- `tests/e2e-runs/` here holds `264-full` … `267fix-full`, `restack-mt-full` (1125) and every 271–273 scoped run, but no `268-full`, `269-full`, `270-full` or `270.1-full-*` [VERIFIED: `ls`]. `cfe263146` (270.1-full-4's head) is **not a valid object** any more: the 2026-12-20 rebuild replayed it [VERIFIED: `git cat-file`].
- What is on record (STATE:47; 270.1-14-SUMMARY:133):
  - 1199/1199, 87 min, `edge_mode=single`, `no_deps=0`;
  - every project equal to `E2E-EXPECTED.json`;
  - titles equal to `270-full` plus the 22 added.
- The deltas recorded since:
  - 271: 0 (271-12: "`--list --grep-invert @probe` 1199, every project equal to `E2E-EXPECTED.json` (unchanged)");
  - 272: 0 (272-16: "canonical titles equal base vs tip");
  - 273: 0 (273-06: "Default listing 1199, every project equal").
- **The judgement that works here** (the 271-12 precedent, "titles compared with `--list` instead of `270.1-full-4`"):
  1. `e2e-evidence.mjs` `summary.json`: per-project passed counts equal to `E2E-EXPECTED.json`, total 1199; 0 failed, flaky, skipped or did not run; not void (wrapper exit 0, no `VOID-host-suspend.txt`).
  2. `e2e-spec-verdict.mjs <run>` with no flags: a bare "every test passed" (exit 0).
  3. Title set from `results.json` equal to the title set of `npx playwright test --list --grep-invert @probe` on the run's head.
  4. Continuity: `--list` at `776c54572` (the rebuilt "phase 270.1 closed on 270.1-full-4" commit, extracted to `tmp/`, as 273 did with `tmp/273-base`) against the tip.
     - The only canonical spec bodies that changed since are `admin-access.spec.ts` and `admin-a11y-scan.spec.ts`, both from the reconcile `f4a815e3b`.
     - No `test(`/`describe(` line changed [VERIFIED: `git diff 776c54572 HEAD`], so the title sets should be equal.
- The summed-delta statement for the record: **expected 1199 = 1199 (`270.1-full-4`) + 0 (271) + 0 (272) + 0 (273) + 0 (274, opt-in moves)**.

### F5. The opt-in runs the close needs, and their expected counts
One wrapper run each (the wrapper keeps only the last `--project`):

| Run | Flags | Expected | Last green |
|---|---|---|---|
| `analytics-consent-free` | `PLAYWRIGHT_ANALYTICS_STANDALONE=1 ANALYTICS_PROVIDER=log ANALYTICS_CONSENT_MODE=free` (resets the DB by default) | 7 | `271-close-consent-free-2` |
| `edge-host-mode` | `FRONTEND_PORT=5173 PLAYWRIGHT_EDGE_HOST_MODE=1` | 6 | `272-close-edge-host` |
| `downstream-fixture` (renamed) | `PLAYWRIGHT_DOWNSTREAM_FIXTURE=1` | 11 | `271-close-downstream-2` |
| `central-bank-id` (renamed) | `FRONTEND_PORT=5173 PLAYWRIGHT_FRONTEND_HOST_MODE=1` | 9 | `273-close-central-bank-id` |
| `central-recovery` (renamed) | both host flags | 6 | `273-close-central-recovery` |
| `two-project-isolation` (renamed) | both host flags, `support-throttle-clear.psql` first | 8 | `273-close-two-project-isolation` |

273's A5 measured a host-mode run at about 1–4 min, so the six runs total about 20–30 min.

### F6. The base and PR #960 (SC4)
- `git fetch` moved the local refs as follows: `origin/akita-ship-wip` `d44345391..1fe3f8ec2` (the local ref was stale), `origin/feat/voter-production-readiness` `768cc8512..d262fa148`.
- Topology after the fetch [VERIFIED: `merge-base`, `rev-list`]:

| Ref | Tip (date) | In HEAD? | Relation |
|---|---|---|---|
| `origin/akita-ship-wip` | `1fe3f8ec2` (2026-12-19, "docs[planning]: v2.21 planning records") | ancestor | **the base**; HEAD is 538 commits ahead |
| `origin/feat/admin-content-editing` (v2.21) | `e2cfc601a` (2026-12-19) | not an ancestor | merged into akita by squash at `1fe3f8ec2`; its migrations are byte-equal to the base's |
| `origin/feat/voter-production-readiness` (v2.20) | `d262fa148` (2026-12-21, Phase 228 context) | not an ancestor | still on `77965c408`; 630 commits not in HEAD |
| `origin/main` | `340a20070` (2026-10-23) | — | akita → main is draft PR #910, open |

- PR #960 (REST): base `akita-ship-wip`, `base_sha 1fe3f8ec2`, draft, open, `mergeable_state: clean`. PR #959 (v2.21): closed, not merged, because it was squashed into akita.
- **"The last rebase"** is the 2026-12-20 rebuild. Its handoff (`8005b5e50`) says "**The old base for the next rebase is `1fe3f8ec2`.**" The base has not moved since, so no rebase is due now (S1).
- The STATE record is stale:
  - "Base: `65d716c40` …" (STATE:126);
  - the note about the next rebase is gone (no `.planning/` file contains `1fe3f8ec2`);
  - `PROJECT.md:17` still warns of a "migration collision 00038, 00039, pgTAP 84", which the 2026-12-20 renumbering resolved.

### F7. Migration, pgTAP and refusal-code re-check (SC4)
- **This branch over the base:** nine appended migrations and nothing else touched [VERIFIED: `git diff --stat 1fe3f8ec2 HEAD -- migrations`]:
  - `00038_tenancy_data_model`, `00039_feedback_refused_when_archived`, `00040_authority_queue_and_audit`;
  - `00041_per_project_settings`, `00042_per_project_locales`, `00043_mail_names_in_project_locales`;
  - `00044_project_primary_host`, `00045_support_tickets`, `00046_central_admin_recovery`.
  - The task brief's "00047 support tickets" is the number of its day. The tree has `00045` (support tickets) and `00046` (central recovery). STATE:136 records the renumbering.
  - pgTAP `85`–`99` plus `99a-central-admin-recovery`. The base ends at `84`.
  - Refusal codes `OV101`–`OV107`.
- **v2.21** (`e2cfc601a`): migrations through `00037`, identical to the base, so there is no collision.
- **v2.20** (`d262fa148`), relative to the base:
  - adds `00033_public_branding`, `00034_account_mail_branding`, `00035_public_posters`, which collide by number with the base's `00033_question_drafts`, `00034_question_integrity_guards` and `00035_bulk_import_question_scope_links`;
  - pgTAP: adds `78-account-mail-branding` and changes `07-rpc-security`, `38-get-public-app-settings` and `63-candidate-mail-locale`;
  - no `OV1xx` code in its three migrations.
  - **Function-body overlap with this branch:**
    - `get_public_app_settings`: v2.20 `00033` and `00035`, this branch `00041:392`;
    - `account_access_mail_settings`: v2.20 `00034`, this branch `00041:427` and `00042:201`.
  - Whoever lands second renumbers after the other and merges the bodies. STATE:128 already notes the first. Nothing changes for 274: record it as a hand-over.

### F8. The prerequisites (SC4)
- **XC-4** `fc0e10348`: "voterApp and adminApp retired (XC-3, NOM-2, XC-4)"; `projectClosed` in `supabaseDataProvider.ts`.
- **SRV-1** `f12ab7745`: "remove the static-file data mode (SRV-1)". `apps/frontend/src/lib/api/adapters/` holds only `supabase`.
- **XC-56** `5be3ce6cf`: "the default locale and translation overrides are per request and per project".
- Each is an ancestor of HEAD **and** of `origin/akita-ship-wip` [VERIFIED: `merge-base --is-ancestor`].
- A re-check after any later rebase uses the same three commands.

### F9. The deployment guide against CLOSE-01
`apps/docs/src/routes/(content)/developers-guide/deployment/+page.md` (512 lines), with siblings `contestant-app-launch`, `operations` and `hosted-settings`.

| Topic | Where it is | Verdict |
|---|---|---|
| Both resolution modes | Host mode: § "Serving several projects (host mode)" `:353-383`. Single mode: one sentence at `:383` ("A deployment that leaves `tenant_zone` unset is unchanged … `single` mode") and `:403`. Both modes stated side by side in `configuration/environmental-variables/+page.md:106-115` and `backend/edge-functions/+page.md:55-58` | **Partial.** Add a short "Resolution modes" lead (single = the default, nothing to set, `PUBLIC_PROJECT_ID`; host = `tenant_zone`), linking env-vars `:106` |
| Adding a subdomain project | `:142` names `BOOTSTRAP_PROJECT_SUBDOMAIN` and "the project step to create the first project at another time"; `admin-app/+page.md:148` describes `createProject` with a subdomain. `infra/scripts/bootstrap-project.sql:3,27` creates any project by `PUBLIC_PROJECT_ID` with `BOOTSTRAP_PROJECT_SUBDOMAIN` | **Gap: no procedure.** Add "Adding a project on a subdomain": `bootstrap-project.sql` with a new `PUBLIC_PROJECT_ID`, `BOOTSTRAP_PROJECT_SUBDOMAIN`, locales and default; `grant-project-admin.sql` for its first admin; served within 10 s (`:373`); the functions serve it once its primary is verified (written verified, `:369`); or `createProject` through a downstream UI |
| Per-deployment bootstrap | `:135-148` "The bootstrap" and "The bootstrap's two steps" (deployment step vs project step, the zone settings), plus "The first global admin" `:160` | Covered |
| Central callback | § "Bank-ID sign-in in host mode" `:385-403` (URI, one-time registration, central host and reserved label, no new resource, hosted proof) | Covered. 272's "needs checking" is satisfied on read. Keep the "Until it has … only against the local mock issuer" sentence until 272-HUMAN-UAT 1 is done |
| Downstream contract | **No link** from the guide: `grep downstream-contract` finds it in admin-app, routing, static-settings, app-settings and supported-locales, but not in deployment. `:334-343` is the *infra* "Adding a deployment from a downstream repository" | **Gap.** One paragraph in `:334` § pointing to `/developers-guide/configuration/downstream-contract` (what a downstream adds under `instance/`, never an upstream file) |

Smaller inaccuracies found while reading:
- `:5` "the database, Auth, Storage and the four Edge Functions". There are **five** (`account-access`, `contestant-admin`, `identity-callback`, `send-email`, `support-notify`; `ls functions`).
- `:125` "The CLI deploys each function with the `verify_jwt` its block of `config.toml` sets: `identity-callback` and `account-access` without JWT verification, `send-email` with it". It omits `support-notify`, which has no JWT verification (`config.toml:456-458`). The observation sentence about "three functions ACTIVE" is dated history and can stay.
- **No upgrade passage.** CLOSE-03's result (push migrations, deploy functions including the new `support-notify`, deploy the image, set nothing) belongs in the guide or `operations/+page.md` as "Upgrading a single-project deployment", with the two removed static keys (F12) named.
- `backend/edge-functions/+page.md:19` lists "`account-access`, `send-email` and `contestant-admin` decide which project they serve", while `:55` lists four including `support-notify`. A nit: make `:19` consistent.

### F10. Skills and the Edge Function docs against CLOSE-01
- **`database` skill.** Every function that a migration from `00038` to `00046` creates is named somewhere in `.claude/skills/database/` [VERIFIED: a loop over `CREATE … FUNCTION` names, 0 missing]. The body was updated by 262–272 (the commit log shows 268-02, 270-09, 270.1-13, 272-09, 272-15). The **headline counts predate the milestone**:
  - `SKILL.md:3` (description): "21-table PostgreSQL schema … 108 RLS policies".
  - `:13` "21 tables in `public` and 5 in `private`". `git grep "^CREATE TABLE"` in `schema/` gives **30** at HEAD against 27 at the base: + `project_domains`, `support_tickets`, `private.admin_contact_opt_ins`.
  - `:27` "108 RLS policies (93 in `public`, 15 in `storage`)". Re-measure with § Freshness Record's `pg_policies` command on a reset DB.
  - `:37` "92 pgTAP files … (measured 2026-12-18, PR #962 review fixes)". **108** at HEAD.
  - `:39` "35 SQL files". **42** at HEAD.
  - `:35` "5 Edge Functions" is correct.
  - The § Freshness Record table `:1828-1840` is a dated log and can stay; the headline lines must be re-measured. `audit-skill-drift.sh` reports `database OK (synced as of 2026-12-21)` because it is date-based. It does not catch this.
- **`components` skill.** `audit-skill-drift.sh` reports `OK (synced as of 2026-12-20)`.
  - Covered: § Support and feedback forms (270.1), § Downstream seams (271), `getProjectLocales`/`localizeHref` (268).
  - **Not mentioned:**
    - `AppLogo`'s two-tier logo (269-02: the project's `publisherLogo` or the OpenVAA logo; `publisherLogo` is no longer static);
    - the language switcher offering only the project's subset (`LanguageSelection`).
  - LOW: one line each, or a Freshness Record entry saying they changed behaviour, not conventions, as the 2026-12-18 entry does for support.
- **Edge Function "skill text".** There is no separate Edge Function skill. Its text lives in the `database` skill's Edge Function pattern (`SKILL.md:1262`, 5 functions, the central recovery `:959`) and in `backend/edge-functions/+page.md`, which covers the served project, host mode, the deployment-scope recovery and `support-notify` (`:53-74`, `:214`). Apart from the `:19` nit, nothing is missing.
- `matching`, `openvaa-pr`, `openvaa-review` and `ship-review-stack` show DRIFT, but none comes from this milestone: `git log 1fe3f8ec2..HEAD -- packages/{matching,data,filters}` is empty. Out of scope.

### F11. v2.20 and the held requirements
- v2.20 is in Phase 228 (`d262fa148` "record phase 228 context session") on its old base `77965c408`. BRAND-01/02 (`4551e4e61`) are not in HEAD.
- So STATIC-04/05 (Phase 269) cannot complete inside 274 [VERIFIED: ancestor check; REQUIREMENTS:434-435].
- Phase 264's INFRA-01..03 are "Built and tested; hosted apply pending" (REQUIREMENTS:438-440).

### F12. What a v2.21 single-mode deployment meets at upgrade (CLOSE-03)
From `git diff 1fe3f8ec2 HEAD` [VERIFIED]:
- **Settings it needs to set: none.**
  - `apps/frontend/src/env.ts` adds `DEPLOYMENT_HOSTS`, `HOST_HEADER` and `PROJECT_RESOLUTION`, all raw and optional; unset means `single`.
  - The Terraform modules add `tenant_zone` (default `null`), `central_host_label` (`"admin"`, read only with a zone) and `mail_reply_to` (`null`).
  - In single mode the frontend task environment and the function secrets are byte-for-byte unchanged:
    - `host_mode_values` is empty and `host_mode_omitted` is empty when `tenant_zone == null`;
    - the Supabase module's `PROJECT_RESOLUTION`/`ADMIN_ORIGIN`/`MAIL_REPLY_TO` appear only when their input is set;
    - `uri_allow_list` is `public_origin` × paths as before.
  - `support-notify`'s trigger reads `storage_config.supabase_url` and `secret_key`, which v2.21's bootstrap already wrote (`00045:1171-1193`). It degrades to a WARNING if they are missing.
  - The bootstrap need not be re-run. The split (`bootstrap-deployment.sql` and `bootstrap-project.sql`) writes the same rows (262 SC4), and the guide says "one that has already run it has nothing to change" (`:142`).
- **Steps it takes** (operational, not settings):
  1. Push `00038`–`00046`: `push-migrations.sh`, or the pipeline's confirmed form.
  2. Deploy the functions. `supabase functions deploy` deploys all five; `support-notify` is new, with `verify_jwt = false` from `config.toml`. `deploy.yml:741` deploys them all.
  3. Deploy the image.
- **Data:**
  - `00001`–`00037` are untouched, so a v2.21 database takes exactly the nine appended migrations.
  - `projects.status` defaults to active.
  - `projects.locales` is NULL, so the project offers every supported locale (268).
  - No `project_domains` row is written by any migration ("a migration cannot read `ORIGIN`", AUDIT § 13).
- **Intended single-mode behaviour differences** (to be accepted, S4):
  1. **Contact support** (270.1): v2.21's `mailto:` link (`ContactSupport.svelte.test.ts:93` at `1fe3f8ec2`) becomes the in-app `SupportForm`, which files a ticket. A ticket in a project with no opted-in admin and no explicit contact stays open with `no-recipient` (support-notify docs). The Admin App gains a Support page.
  2. **Locale prefixes** (268): v2.21 had no `localePrefixRedirectHandle` and no `data-default-locale` (grep at `1fe3f8ec2`: none). Now the default's prefix and an unoffered prefix answer **307** to the unprefixed URL, and `<html>` gains `data-default-locale` and `data-locales`. With `projects.locales` NULL, every supported locale is offered, so only the default's prefix changes.
  3. **Static settings** (269): `instance/staticSettings.json` setting `dataAdapter` (v2.21 shipped `dataAdapter.pageSize: 50000`) or `publisherLogo` **fails the build**, naming the key (`resolveStaticSettings.ts:16-37`). That is a required change for such a deployment.
     - `deploy-nuortenvaalikone` `42e0716` sets only `admin.email` and `supportedLocales` [VERIFIED: read]. It pins upstream `6530591f2` (`gsd/from-deployment-terraform-supabase`), not v2.21.
     - No `origin/deploy-*` branch has an `instance/staticSettings.json` [VERIFIED: loop].
  4. **Logo** (269): `AppLogo` shows the project's stored `publisherLogo` or the OpenVAA logo.
  5. **Analytics** (263): events gain server-set `openvaa.project`/`openvaa.host`.
  6. **Edge logs** (270 OBS-01): every line of the mailing functions is one JSON object. An operator's log queries change.
  7. **Mail** (270): the sender display name and Reply-To are unchanged while `mail.senderName`, the explicit contact and `MAIL_REPLY_TO` are unset. v2.21 sent no Reply-To (grep `replyTo` at `1fe3f8ec2`: none).
  8. **An archived project refuses feedback** (`00039`). Not reachable for an active single project.

### F13. What can be proven locally (CLOSE-03), and what only hosted staging shows
- **Local tooling exists** [VERIFIED: CLI help]:
  - `supabase db reset --version 00037 --no-seed` puts the local DB at v2.21's schema with no dev seed, as a hosted project has.
  - `supabase migration up` (local by default) applies the pending migrations without a reset. This is the same mechanism as `db push`, which `push-migrations.sh` runs against a hosted project (`:309`, `:359`).
- A checkout with no stack slot drives the shared `openvaa-local` stack (`config.toml:8` `project_id`; `scripts/stack-slot.sh` "Two checkouts with the SAME slot share a stack"). So a worktree at `1fe3f8ec2` under `tmp/` (gitignored, `.gitignore:118`), with no slot, writes and serves the same volume the main checkout then upgrades. The v2.21 tree has the stack-slot feature too.
- A **v2.21 single-mode deployment** can then be:
  - its DB at `00037`;
  - v2.21's `infra/scripts/bootstrap.sql` (single file; `git show 1fe3f8ec2:infra/scripts/bootstrap.sql`) with v2.21-era `BOOTSTRAP_*` and a fresh `PUBLIC_PROJECT_ID`;
  - data from v2.21's dev-seed (`yarn db:seed --template default --project-id <id>`, since `--project-id` exists, `cliEnv.ts:25-38`);
  - v2.21's functions and frontend with a `.env` that holds only v2.21 names.
- The upgrade is then: stop, start from the tip checkout (the volume is kept), `migration up`, the tip's functions, the tip's frontend with the **same** `.env`.
- **What local proof cannot show:**
  - the hosted `pg_net` → `support-notify` reach (270.1 A1: "its hosted reach is unproven");
  - the deploy pipeline's confirmed push;
  - an `adapter-node` task behind CloudFront.
- Hosted staging is far behind: `origin/deploy/staging` `953763b55` (2026-12-09, "phase 207 session 2"), migrations to `00025`. A hosted proof "from v2.21" therefore first needs staging pushed to `00037` and v2.21's image deployed, then the upgrade. That means two hosted migration pushes, which cannot be undone (S2).

### F14. What milestone close will meet (noted only, not planned)
- `/gsd:audit-milestone` then `/gsd:complete-milestone` (`~/.claude/get-shit-done/workflows/`):
  - `pre_close_artifact_audit` (`gsd-sdk query audit-open`): open UAT, debug and quick items are listed and must be [R]esolved or [A]cknowledged into STATE § Deferred Items.
  - `verify_readiness` (`roadmap.analyze`): every phase complete; requirements checked off. An unchecked requirement means a choice between "Proceed anyway" (Known Gaps in MILESTONES.md), "Run audit first" and "Abort".
  - The audit: "Any `unsatisfied` requirement MUST force `gaps_found`".
- The milestone will meet:
  - Phase 264 (`gaps_found`, INFRA-01..03 hosted apply pending);
  - Phase 269 open (STATIC-04/05);
  - 271/272/273 `human_needed` with HUMAN-UAT items (271: 3 deferred "to before milestone close"; 272: 4; 273: 1 pending, 1 effectively done);
  - 264's apply checklist.
- So the milestone closes as `gaps_found` or `tech_debt` with Known Gaps, or waits (S6).

## Decision options

### D1. Where the four specs go, and their names (reversible; ★)
- ★ `git mv` with names that drop the `scratch-` prefix and the `.scratch` infix:

| From | To | Project |
|---|---|---|
| `_scratch/downstream-fixture.scratch.spec.ts` | `specs/admin/downstream-fixture.spec.ts` | `downstream-fixture` (SEAM-03's own name, 271-CONTEXT:15) |
| `_scratch/central-bank-id.scratch.spec.ts` | `specs/host-mode/central-bank-id.spec.ts` | `central-bank-id` |
| `_scratch/central-recovery.scratch.spec.ts` | `specs/host-mode/central-recovery.spec.ts` | `central-recovery` |
| `_scratch/two-project-isolation.scratch.spec.ts` | `specs/host-mode/two-project-isolation.spec.ts` | `two-project-isolation` |

- Reasons:
  - A new `specs/host-mode/` groups the three by the server posture they need, as `specs/ops/` holds `edge-host-mode`.
  - None of the new names is a prefix of an existing project name.
  - Each `testMatch` stays a file regex.
- Each spec's header loses "A throwaway, tightly scoped test outside the canonical suite …" and states its opt-in flag instead (comment hygiene: no history).
- `_scratch/README.md` stays, with an empty table ("none at present"), because the 2026-12-18 policy continues into the next milestone. ★
- Alternative: keep everything in `specs/ops/` (one directory for every opt-in posture). It is equally valid.

### D2. The E2E-EXPECTED.json decision (reversible; ★)
- ★ **Opt-in, no key** (the `edge-host-mode` and `analytics-consent-free` precedent, F2). `total` stays 1199.
  - Each gets a row in `tests/README.md`'s Opt-in table: Enable with / Spec dir / Depends on / Why opt-in.
  - Their expected counts (11, 9, 6, 8), with `edge-host-mode` 6 and consent-free 7, are recorded in the close SUMMARY and STATE.
- Alternative (b): a sibling `restack/E2E-EXPECTED-OPT-IN.json`, `{project: {count, flags}}`, for all six opt-in projects that run locally. It is more explicit. Nothing reads either file.
- Alternative (c): keys in `E2E-EXPECTED.json` marked opt-in. **Rejected**, because it breaks the `total` = sum invariant and the "default run" meaning.

### D3. Helpers and address prefixes on the move (reversible; ★)
- ★ A **pure move**: bodies, titles and assertions unchanged, so titles and counts stay identical and the 273 plants keep their targets. Two exceptions:
  - `ADDRESS_PREFIX` of the downstream spec moves into `tests/tests/utils/invitationConstants.ts` as `DOWNSTREAM_FIXTURE_ADDRESS_PREFIX = 'downstream-fixture-'` in `INVITATION_ADDRESS_PREFIXES` (271 hand-over). It is not a prefix of any member and no member is a prefix of it (`:61-110`). `invitationConstants.test.ts` checks the frozen list.
  - ★ also `central-recovery-` and `e2e-273-` join the list (they create users). Otherwise only the downstream prefix moves, as handed over.
- Duplicated helpers (`serviceClient`, `projectlessAccountAccess` in two specs) stay in-file. Extracting them is optional later debt, and touching bodies now would need red/green re-proof.
- The fixed ids `…273a01`/`…273b01` and labels `e2e-273-a/b` stay. They are data, not comments, and `support-throttle-clear.psql` names them.

### D4. Proof the moved specs are the same tests (reversible; ★)
- ★ For each project: the `--list` titles after the move, with the `[project] › file ›` part dropped, equal the titles before (four `--list` pairs). `git diff -M --stat` shows renames at high similarity, with only header-comment and constant lines changed.
- One green wrapper run per renamed project after the move's last commit (the policy's "targeted green run per project whose spec the plan … renames").
- No red re-run is needed for the move itself; each was seen red in its phase. Plants: S3.

### D5. The upgrade proof — **STOP S2** (venue) and **S5** (combine with the full run)
- ★ **Local scratch deployment** (F13), recorded as `274-UPGRADE-PROOF.md`. The observation script lives in the phase directory, as the 273 plants did, so no repository code is added:
  1. **v2.21 state.** Make a worktree at `1fe3f8ec2` under `tmp/274-v221` and run `yarn install && yarn build` there. In the main checkout, run `supabase db reset --version 00037 --no-seed` through `scripts/stack-slot.sh exec`. Stop, then start the stack from the worktree, which serves v2.21's functions. Run v2.21's `bootstrap.sql` with `PUBLIC_PROJECT_ID=<fresh uuid>`, `BOOTSTRAP_CANDIDATE_REGISTRATION_MODES=email` and `BOOTSTRAP_OPEN_FOR_VOTERS=true`. Seed with v2.21's `yarn db:seed --template default --project-id <id>`, then start v2.21's frontend (production build `node build`, or `yarn dev`) with a `.env` of v2.21 names only.
  2. **Before.** Record:
     - `project_domains` count (0 by construction);
     - the project row (status, `open_for_voters`, default locale, locales);
     - `app_settings` JSON;
     - `deployment_settings`;
     - `storage_config` keys (not values);
     - `get_public_app_settings(<id>)`;
     - `account_access_mail_settings(<id>)`;
     - HTTP status, `data-project-id`, `lang` and title of `/`, `/elections`, `/questions`, `/help`, `/privacy`, `/candidate/login`, `/admin/login`, `/api/health`, and `/<default>/` and `/<other>/`;
     - one `account-access` recovery mail for a seeded contestant in Mailpit (link origin, Reply-To).
  3. **Upgrade.** Stop. Start from the main checkout at the tip with the **same** `.env` and no new variable. Run `supabase migration up`. The tip's functions are served.
  4. **After.** Record the same set. Diff it against an allowlist written **before** the upgrade from F12's eight items. A difference outside the list fails.
  5. Assert the following, then restore with `yarn db:reset` before any canonical E2E run:
     - `project_domains` has 0 rows;
     - `deployment_settings` values are unchanged (new columns at their defaults);
     - `PROJECT_RESOLUTION` is unset and the server logs single mode;
     - the frontend's env is byte-equal;
     - the Terraform module tests' single-mode cases are green (`infra/scripts/terraform-checks.sh test-modules`). Terraform is not installed here (F15), so this needs a pinned download or is skipped with a note.
  6. Optional, strong for the real consumer: in a tip worktree, overlay `deploy-nuortenvaalikone@42e0716`'s `instance/` and run `yarn workspace @openvaa/frontend build`. It must build with no change (A7).
- **S5, the E2E half of "behaviour compared by the E2E suite".** ★ **(a) combine.** The closing full run (SC2) runs `--no-db-reset` on the **upgraded** database from step 3, before step 5's reset. One run of about 90 min proves both: the suite seeds its own project `…00e2`, so the scratch deployment project only sits beside it. Then one opt-in run per F5 after a `yarn db:reset`.
  - Risk: if red, the upgrade path is one more suspect. A red is a failure either way, and the diagnosis separates it.
  - Alternative (b): the full run after `yarn db:reset` as usual, plus a second full run on the upgraded DB (about 3 h of E2E).
  - Alternative (c): the full run after reset, plus a scoped set on the upgraded DB (`voter-journey`, `contestant-journey`, `admin-access`, `support-tickets`, `candidate-mail`, `invitation-contract`, `bank-auth`). That is cheaper, but each pulls its dependency chain.
- Alternative venue: hosted staging (S2 (b)).

### D6. Docs and skills edits (reversible; ★)
- ★ In `deployment/+page.md`:
  - (i) a "Resolution modes" lead, either before `:345` or as the first paragraph of "Serving a tenant zone";
  - (ii) "Adding a project on a subdomain" after "Serving several projects", procedure per F9;
  - (iii) a downstream-contract paragraph in the § at `:334`;
  - (iv) "Upgrading a single-project deployment", the F12 steps and the two removed static keys, here or in `operations/+page.md`;
  - (v) `:5` "four" → "five Edge Functions";
  - (vi) `:125` adds `support-notify` to the no-JWT list.
- `backend/edge-functions/+page.md:19`: add `support-notify`.
- `.claude/skills/database/SKILL.md:3,13,27,37,39`: re-measured counts with § Freshness Record's commands, plus a dated Freshness entry. The applied-DB counts need the stack up, so do them in the close plan or after `openvaa-stack-up`.
- `.claude/skills/components/SKILL.md`: an `AppLogo`/language-switcher line or a Freshness entry (F10).
- STATE: base `1fe3f8ec2` and "the old base for the next rebase". `PROJECT.md:17`: the stale collision note.
- Gates: `yarn workspace @openvaa/docs build` (with link validation, per 269-04), `yarn format:check`, `yarn lint:check` (includes `assert:downstream-contract`; the contract page's generated block is untouched).

## STOP items (operator round)

- **★ S1 — Rebase now?** The base `akita-ship-wip` is still `1fe3f8ec2`, PR #960 is clean and the prerequisites are present (F6–F8).
  - ★ **(a) No rebase.** Record SC4 as met at the 2026-12-20 rebuild: base, migration table, the v2.20 collision hand-over, ancestors. Re-run the three checks at the very end of the phase. If `akita-ship-wip` moved meanwhile, stop and ask.
  - (b) Wait for v2.20 to restack onto akita and land, then rebase, re-check and close. The date is unknown, and v2.20 is mid-milestone.
  - (c) Rebase onto `main`. Not applicable: akita → main is still draft PR #910.
  - A rebase here is **hard to reverse**: force-push of PR #960, renumbering if v2.20 lands first, and a re-run of every gate and of the full run. Only the operator starts one.
- **★ S2 — Where CLOSE-03 is proven.**
  - ★ **(a) A local scratch deployment** per D5. No hosted state changes. Reversible: `yarn db:reset` restores the stack.
  - (b) Hosted staging. First push staging from `00025` to `00037` and deploy a v2.21 image, observe, then push `00038`–`00046`, deploy functions and image, and observe. It also proves the hosted `support-notify` reach. **Irreversible** (two hosted migration pushes) and operator-run.
  - (c) Both: (a) now, and (b) as a `274-HUMAN-UAT.md` item for the operator.
- **★ S3 — The 273 plants at 274.**
  - ★ **(a) Re-run P1–P4** against the renamed `two-project-isolation`. All four apply cleanly at the tip (`git apply --check`), each host-mode run takes 1–4 min, and each must go red in the same tests as at 273. This shows the canonical file kept its teeth.
  - (b) None. The move is behaviour-neutral, proven by D4's diff and title equality.
  - (c) All eight. W1–W3 patch `e2e-run.sh`, and P5 needs the suite project seeded for one run, a recipe whose scripts "lived outside the repository" (273-06), so it must be rebuilt.
- **★ S4 — What "no behaviour change" means.**
  - ★ (a) "No change the operator did not accept". F12's eight intended differences form a written allowlist. Anything outside it found by D5 fails CLOSE-03.
  - The two removed static keys are named in the upgrade docs as the one case where a deployment must edit a file. `deploy-nuortenvaalikone` is unaffected.
  - (b) Literal. Not achievable, because SUP and TEN-05 change single-mode surfaces by design.
- **★ S5 — Combine the full run with the upgrade?** See D5.
  - ★ (a) One full run on the upgraded DB.
  - (b) Two full runs.
  - (c) Full run after reset plus a scoped set on the upgraded DB.
- **S6 — Milestone close posture** (not planned here; asked now because it decides 274's records).
  - ★ (a) 274 closes on its own four criteria. The milestone then closes with Known Gaps: STATIC-04/05 (v2.20), INFRA-01..03 (hosted applies), 272's hosted items. 269 round 2 moves to the next milestone or a follow-up phase after v2.20 lands.
  - (b) The milestone waits for v2.20 and the hosted applies.
- **S7 — The deferred human items.** The 271 UAT (3 items, "revisit before milestone close"), the 272 UAT item 4 and the 273 UAT item 1 are operator reviews. 273 item 2 is done by `35c89b3b5`.
  - ★ List them in 274-01's round so the operator can tick them, and record the outcomes in the UAT files. 271 item 3 (the visual check of the downstream seams) needs a person at a browser.
- **S8 — CI jobs for the opt-in projects** (reversible).
  - ★ (a) None now. `edge-host-mode` has none either. Record as follow-up debt.
  - (b) Add `main.yaml` jobs like `consent-free` for the downstream fixture and the three host-mode projects. Port 5173 and `*.localhost` work on the runner per 272's design, but this is unmeasured there.
- **CLAUDE.md** (not a stop, a hand-back): the plan proposes the `CLAUDE.md:52` text with the new project names, and the orchestrator applies it on the operator's word (the 271/273 practice).

## Architecture Patterns

### Close data flow

```
 operator round (S1–S8) ──► SC4 record (git only) ─────────────────────────────────────────────┐
                                                                                               │
 git mv 4 specs ─► config (names, testDir, guards) ─► README/opt-in rows ─► --list gates ──► 4 targeted green runs
                                                                                               │
 docs + skills edits ─► docs build, lint, format ───────────────────────────────────────────────┤
                                                                                               │
 v2.21 worktree ─► db reset --version 00037 ─► v2.21 bootstrap + seed + serve ─► BEFORE snapshot
                                                                                │
                         tip checkout, same .env ─► supabase migration up ─► AFTER snapshot ─► diff vs allowlist
                                                                                │
                                         (S5 a) full run --no-db-reset on the upgraded DB ──► judge: 1199 = E2E-EXPECTED,
                                                                                │              titles = --list (tip, 776c54572)
                                         yarn db:reset ─► 6 opt-in runs (F5) ─► plants per S3 ─► records
```

### Files the move touches (plan 2)
```
tests/tests/specs/admin/downstream-fixture.spec.ts            # git mv; header comment
tests/tests/specs/host-mode/{central-bank-id,central-recovery,two-project-isolation}.spec.ts   # git mv; headers
tests/tests/specs/_scratch/README.md                          # table emptied, policy kept
tests/playwright.config.ts                                    # names, testDir, testMatch, three guard texts, comments :1286 :1320, header bullets :1408-1409
tests/README.md                                               # :90-119 commands and names; Opt-in table rows (4)
tests/tests/utils/invitationConstants.ts (+ .test.ts if a count is pinned)   # D3
tests/tests/utils/e2eRunFrontendHostMode.test.ts:37           # project name
tests/scripts/e2e-run.sh:28; tests/scripts/fixtures/support-throttle-clear.psql:11   # comments
tests/downstream-fixture/README.md:34
apps/docs/src/routes/(content)/developers-guide/configuration/downstream-contract/+page.md:188-190
CLAUDE.md:52                                                  # handed back (operator)
```

### Anti-patterns to avoid
- **Adding the opt-in projects to `E2E-EXPECTED.json`.** It breaks `total` = sum and the default-run meaning (D2 (c)).
- **Rewriting spec bodies during the move.** Titles stop matching, and the plants' red targets drift (D3).
- **Comparing titles with the project segment included.** After a rename every `[scratch-…]` title "differs". Compare the test-title part, or map old → new names (P4).
- **Judging the full run against a reconstructed `270.1-full-4`.** It is not here. Use `E2E-EXPECTED.json` plus `--list` (F4).
- **Patching the dev server's tree while a run is in flight** (plants, the upgrade). The wrapper or the stack owns it. Apply before, revert after, and check `git diff --quiet`.
- **Writing the upgrade's allowlist after seeing the diff.** It must be fixed first (S4).
- **Running `migration up` on a volume a run depends on.** Order the upgrade before the full run (S5 (a)) or reset afterwards.

## Don't Hand-Roll

| Problem | Don't Build | Use Instead | Why |
|---------|-------------|-------------|-----|
| Totals and did-not-run classification | Ad-hoc parsing of `results.json` | `tests/scripts/e2e-evidence.mjs` (summary.json) and `e2e-spec-verdict.mjs` (exit status) | One shared classifier (`e2e-report.mjs`); did-not-run and flaky always fail |
| Putting a DB at v2.21 | Dropping tables or hand SQL | `supabase db reset --version 00037 --no-seed` | The CLI's own migration history stays consistent for `migration up` |
| Upgrading it | Hand `psql -f` of migrations | `supabase migration up` (local) or `push-migrations.sh` (hosted) | The same mechanism a deployment uses |
| A v2.21 deployment's rows | New SQL | v2.21's own `infra/scripts/bootstrap.sql` and dev-seed `--project-id` | Faithful to what a v2.21 operator ran |
| Skill drift | Eyeballing | `.claude/scripts/audit-skill-drift.sh` plus the skill's Freshness commands | Date-based drift misses stale counts (F10), so re-run the counts |
| Plant apply and revert | Manual edits | `git apply` / `git apply -R` of the 273 patch files, then `git diff --quiet -- apps/frontend/src tests/scripts` | Reproducible; 273 practice |

## Runtime State Inventory (the rename of four projects, and the upgrade proof)

| Category | Items Found | Action Required |
|----------|-------------|------------------|
| Stored data | Project names are not stored. The specs' data is keyed by address prefixes and fixed ids (`…273a01/b01`, `e2e-272-third`, `e2e-bankauth-idp-`), all unchanged by D3. The **upgrade proof** adds a scratch deployment project (fresh uuid) with `seed_` dataset rows and users | None for the rename. After the proof, `yarn db:reset` (or `db:seed:teardown` plus a project delete) before any canonical run that follows; record 0 leftovers |
| Live service config | None for the rename: the wrapper keys on flags, not names (F1). Local only: `tenant_zone` and test helpers, which the wrapper restores after host-mode runs (272-05) | Check after each host-mode run that `tenant_zone` is NULL and there are 0 `*.localhost` hosts (273 practice) |
| OS-registered state | None. Nothing registers with the OS [VERIFIED: no service files touched] | — |
| Secrets/env vars | Env names stay unchanged (`PLAYWRIGHT_*_HOST_MODE`, `PLAYWRIGHT_DOWNSTREAM_FIXTURE`). The upgrade proof uses a `.env` with v2.21 names only, and must not print keys (STATE: "set … without printing them") | None |
| Build artifacts | `tests/e2e-runs/*` hold old project names in `results.json` (history; keep). `apps/docs/build` and `.svelte-kit` carry the old contract run command until the docs are rebuilt. The `tmp/274-v221` worktree and its `node_modules` (about 1.5 GB) | Rebuild docs (a gate). Remove the worktree after the proof (`git worktree remove`) |

## Common Pitfalls

- **P1 The full run's length and timing reds.** 87 min in `270.1-full-4`, and 270.1 needed four attempts (real timing defects in hydration waits). This is the first full run since the 2026-12-20 rebuild, whose reconcile changed `admin-access` waits. Budget 2–3 attempts, each in a fresh `--run-dir`, and fix each red at the root (CLAUDE.md: no flaky exemption).
- **P2 A stale DB volume.** The 271 cloud lesson: after a migration change, an existing volume keeps the old schema. Run `yarn db:reset` before `--no-db-reset` runs, **except** for the intentional S5 (a) run on the upgraded DB, which must be a `migration up` of exactly `00038`–`00046`. Check `supabase migration list` shows 46 applied.
- **P3 The default listing.** After the config edits, `--list --grep-invert @probe` must still be 1199 in 167 files, with 0 entries from the four projects. A bare `--list` prints 1202 (271-CONTEXT W-05).
- **P4 Title comparison across a rename.** `results.json` identities are `[project] › file › title`. Compare the title part, or map the four old names to the new ones.
- **P5 Plant P5's seeded suite project.** An unseeded scoped run never reaches the form (273-05's first P5 run). If S3 (c), rebuild the seeding recipe into the phase directory and save and restore the suite's `app_settings.settings`.
- **P6 Support throttles.** Apply `support-throttle-clear.psql` before every `two-project-isolation` run, plants included (273 P9).
- **P7 Port 5173.** Both host flags require `FRONTEND_PORT=5173` and a free port. Runs cannot overlap: one stack.
- **P8 The wrapper's last `--project`.** One opt-in project per invocation.
- **P9 Void runs.** A heartbeat gap gives exit 8 and `VOID-host-suspend.txt`. Rerun under a new directory and do not diagnose it.
- **P10 The upgrade's two checkouts on one stack.** With no slot, both drive `openvaa-local`. Never let the wrapper's closing restore (`yarn db:stop/start`) run from the other checkout mid-proof. Do the proof with no E2E run in flight.
- **P11 `supabase start` does not migrate an existing volume.** The upgrade's `migration up` is required (the same lesson as P2). Export `PUBLIC_PROJECT_ID` (the scratch project's) before `db:start`, or the edge runtime cannot serve single mode (STATE handoff `8005b5e50`: "export `PUBLIC_PROJECT_ID` before `yarn db:start`").
- **P12 Edge Functions served from which checkout.** The local edge runtime serves the functions of the checkout that started the stack. A "v2.21 functions" snapshot needs the stack started from the worktree.
- **P13 Docs build caches.** Change the contract page's run command and rebuild. A stale `apps/docs/build` keeps the old text but is not tracked.
- **P14 Comment hygiene in moved headers.** No "was a scratch spec", no "moved in phase 274". State the opt-in flag and why, and `see phase 274` at most.

## Code Examples

```bash
# SC4 — the record (read-only)
git fetch origin akita-ship-wip feat/admin-content-editing feat/voter-production-readiness
git rev-parse --short origin/akita-ship-wip          # 1fe3f8ec2 expected
git merge-base --is-ancestor origin/akita-ship-wip HEAD && echo base-in-history
for c in fc0e10348 f12ab7745 5be3ce6cf; do git merge-base --is-ancestor $c origin/akita-ship-wip && echo "$c on base"; done
git diff --stat origin/akita-ship-wip HEAD -- apps/supabase/supabase/migrations   # only 00038–00046 added
git ls-tree --name-only origin/feat/voter-production-readiness apps/supabase/supabase/migrations/ | tail -3
gh api repos/OpenVAA/voting-advice-application/pulls/960 --jq '{base:.base.ref, base_sha:.base.sha, mergeable_state}'
```

```bash
# Listing gates after the move
cd tests
npx playwright test --list --grep-invert @probe | tail -1                                          # Total: 1199 tests in 167 files
PLAYWRIGHT_DOWNSTREAM_FIXTURE=1 npx playwright test --list --project downstream-fixture | tail -1  # 11
PLAYWRIGHT_FRONTEND_HOST_MODE=1 npx playwright test --list --project central-bank-id | tail -1     # 9
PLAYWRIGHT_FRONTEND_HOST_MODE=1 PLAYWRIGHT_EDGE_HOST_MODE=1 npx playwright test --list --project central-recovery | tail -1        # 6
PLAYWRIGHT_FRONTEND_HOST_MODE=1 PLAYWRIGHT_EDGE_HOST_MODE=1 npx playwright test --list --project two-project-isolation | tail -1   # 8
```

```bash
# The full run (single mode) and its judgement
tests/scripts/e2e-run.sh --run-dir tests/e2e-runs/274-full --no-db-reset --no-watch
node tests/scripts/e2e-evidence.mjs tests/e2e-runs/274-full        # summary.json: per project vs restack/E2E-EXPECTED.json, total 1199
node tests/scripts/e2e-spec-verdict.mjs tests/e2e-runs/274-full    # exit 0 = every test passed; did-not-run/flaky fail
```

```bash
# Upgrade proof skeleton (D5; the exact commands are the plan's, run with no E2E in flight)
git worktree add tmp/274-v221 1fe3f8ec2
scripts/stack-slot.sh exec node_modules/.bin/supabase db reset --version 00037 --no-seed --workdir apps/supabase
# … v2.21 bootstrap (git show 1fe3f8ec2:infra/scripts/bootstrap.sql), dev-seed --project-id, serve, BEFORE snapshot …
scripts/stack-slot.sh exec node_modules/.bin/supabase migration up --workdir apps/supabase   # 00038–00046
# … serve the tip with the same .env, AFTER snapshot, diff vs allowlist, project_domains = 0 …
```

## State of the Art

| Old | Current | When | Impact |
|---|---|---|---|
| Base `feat/admin-content-editing` (`65d716c40`, `7cb7ee490`) | Base `akita-ship-wip` `1fe3f8ec2` (v2.21 squashed in) | 2026-12-20 | The next rebase's `--onto` old base is `1fe3f8ec2`. STATE:126 is stale |
| Scratch specs under `_scratch/`, not in the inventory | Opt-in canonical projects with README rows | this phase | Default count unchanged (1199) |
| v2.21 Contact support by `mailto:` | In-app support form with tickets | 270.1 | An intended single-mode difference (S4) |
| `dataAdapter.pageSize` static | `SUPABASE_PAGE_SIZE` constant; the key is refused | 269 | A deployment that set it must remove it |

## Standard Stack

No new dependency. Playwright and vitest as installed; Supabase CLI 3.3.0 (`node_modules/.bin/supabase`) for `db reset --version` and `migration up`.

## Package Legitimacy Audit

| Package | Registry | Disposition |
|---|---|---|
| — | — | No package is installed by this phase |

**Packages removed:** none. **Flagged:** none.

## Test strategy (operator policy of 2026-12-18; 274 is the milestone completion)

- **Unit, every plan:** `yarn test:unit` fully green. It includes `invitationConstants.test.ts` (D3) and `e2eRunFrontendHostMode.test.ts` (renamed project).
- **Listing gates:** the default is 1199; the four renamed projects list 11/9/6/8; titles are equal before and after, with the project segment dropped.
- **Targeted (plan 2):** one green run per renamed project after the move's last commit. They count as the close's opt-in runs if no later commit touches tests (otherwise rerun at the close).
- **Plants (S3 ★ (a)):** P1–P4 each applied for one run of `two-project-isolation` and reverted. Each red in the tests 273 recorded (P1: (1),(2); P2: (2),(3),(4),(5); P3: (2) burst step; P4: (6)), checked with `e2e-spec-verdict.mjs --failed-test … --failure-contains …`.
- **Close (plan 5):** gates; the full single-mode run (S5); `yarn db:reset`; then the six opt-in runs of F5. The record holds:
  - exit status, void status, counts and titles;
  - the summed-delta statement (F4);
  - DB clean checks (`tenant_zone` NULL, 0 `localhost` hosts, 0 helpers, 0 `…273a01/b01` rows).

## Validation Architecture

| Property | Value |
|----------|-------|
| Framework | Playwright (E2E) via `tests/scripts/e2e-run.sh`; vitest (`tests/`, `apps/frontend`, `packages/*`) |
| Config files | `tests/playwright.config.ts`, `tests/vitest.config.ts`, `restack/E2E-EXPECTED.json` (record, not config) |
| Quick run | `cd tests && npx vitest run tests/utils/invitationConstants.test.ts tests/utils/e2eRunFrontendHostMode.test.ts` |
| Full unit | `yarn test:unit` |
| Full E2E | `tests/scripts/e2e-run.sh --run-dir tests/e2e-runs/274-full --no-db-reset --no-watch` (about 75–90 min, A1) |
| Opt-in E2E | F5 table, one wrapper run each |
| Judgement | `node tests/scripts/e2e-evidence.mjs <dir>`, `node tests/scripts/e2e-spec-verdict.mjs <dir>` |

| Req | Behaviour | Type | Command | Exists? |
|-----|-----------|------|---------|---------|
| CLOSE-02 | single-mode full suite green, 1199 = E2E-EXPECTED + 0 | E2E full | full run + evidence + verdict | ✅ |
| CLOSE-02 | two-project host-mode spec green | E2E opt-in | `FRONTEND_PORT=5173 PLAYWRIGHT_FRONTEND_HOST_MODE=1 PLAYWRIGHT_EDGE_HOST_MODE=1 tests/scripts/e2e-run.sh … --project two-project-isolation` | ✅ (after rename) |
| CLOSE-02 | moved specs are the same tests | listing diff | four `--list` pairs | ❌ Wave 0 (plan 2) |
| CLOSE-02 | moved spec keeps its teeth | E2E plant | P1–P4 red runs (S3) | ✅ patches exist |
| CLOSE-03 | no setting change; no `project_domains` row; only allowlisted differences | scripted before/after diff on a scratch deployment | `274-UPGRADE-PROOF.md` script in the phase dir | ❌ Wave 0 (plan 4) |
| CLOSE-03 | behaviour by the suite on the upgraded DB | E2E full | S5 (a) | ✅ |
| CLOSE-01 | docs build and links; contract guard | build/lint | `yarn workspace @openvaa/docs build`; `yarn lint:check` | ✅ |
| SC4 | base, numbers, prerequisites | git | § Code Examples | ✅ |

**Wave 0 gaps:** the D4 listing-diff step; the upgrade observation script and its allowlist (phase directory); an optional `E2E-EXPECTED-OPT-IN.json` (D2 (b)).

## Environment Availability

| Dependency | Required by | Available | Version | Fallback |
|------------|------------|-----------|---------|----------|
| Node, yarn | everything | ✓ | 24.21.0, 4.18.1 | — |
| Docker + Supabase | every E2E run, the upgrade proof | ✗ at research time (docker down) | — | `openvaa-stack-up` (present at `/usr/local/bin`) |
| Supabase CLI | `db reset --version`, `migration up` | ✓ | 3.3.0 | — |
| `psql` | bootstrap, checks, throttle clear | ✓ | 16.15 | the wrapper's container `psql` |
| Port 5173 | host-mode runs | ✓ free now | — | none (the flags require it) |
| Terraform | `terraform-checks.sh test-modules` (upgrade evidence, optional) | ✗ | — | Download the pinned 1.17.2 (checksum, as 270 did) or skip with a note |
| Disk | worktree + `node_modules` (about 1.5 GB) + run dirs | ✓ | 29 GB free | — |
| `gh` (REST only) | PR #960 base check | ✓ | — | `git ls-remote` |

**Missing, no fallback:** none. **Missing, with fallback:** Docker (start it), Terraform (optional).

## Security Domain

| ASVS | Applies | Control |
|---|---|---|
| V4 Access control | yes (unchanged) | The two-project isolation spec stays a canonical opt-in proof. Its run is part of CLOSE-02 |
| V5 Input validation | no change | — |
| V14 Configuration | yes | Upgrade: no new secret or env value in single mode (F12). The function secrets set is unchanged without `tenant_zone`/`mail_reply_to`. Keys are never printed during the proof |
| V8 Data protection | yes | The upgrade proof's snapshot records `storage_config` **keys**, not values; Mailpit addresses are test-only |

| Threat | STRIDE | Mitigation here |
|---|---|---|
| An upgrade silently enabling host mode or a host lookup | Elevation / info disclosure | Assert `PROJECT_RESOLUTION` unset → single; `project_domains` has 0 rows; the frontend env is byte-equal |
| A moved spec losing its negative control | Repudiation of evidence | S3 plant re-runs; D4 title equality |
| A secret key leaking in proof artefacts | Info disclosure | The snapshot script never reads values from `storage_config` or `.env` |

## Assumptions Log

| # | Claim | Section | Risk if wrong | Settled by |
|---|-------|---------|---------------|-----------|
| A1 | The full run takes about 75–90 min here (`270.1-full-4` 87 min; 1054 tests 1.1 h on this box). The global note's ~42 min is the older, smaller suite | P1, Validation | Schedule | The first `274-full` |
| A2 | Titles at `776c54572` equal the tip's (no `test(`/`describe(` change in the diff) | F4 | Continuity statement weaker | `--list` at `776c54572` in `tmp/` |
| A3 | `supabase db reset --version 00037 --no-seed` then `migration up` reproduce a hosted `db push` upgrade | F13, D5 | Proof less faithful | The first proof run: `migration list` shows 37 then 46 |
| A4 | A worktree with no slot shares the `openvaa-local` volume, and the edge runtime serves the starting checkout's functions | F13, P10, P12 | The "v2.21 functions" step is wrong | `supabase status` and a function's version line from each checkout |
| A5 | v2.21's dev-seed `--project-id` writes a full dataset into a bootstrapped non-default project | D5 | The snapshot lacks data | The seed run |
| A6 | Running the full suite on a DB that also holds a scratch deployment project does not disturb any spec (no global sweep of `seed_` rows) | S5 (a) | A red run that is the proof's fault | grep the teardowns for `seed_`; the run itself |
| A7 | The tip builds with `deploy-nuortenvaalikone`'s `instance/` overlay unchanged (271-12: "needs no change"; its two message keys are `dynamic.*`) | D5 step 6 | CLOSE-03 false for the real consumer | The optional overlay build |
| A8 | `e2e-273-` and `central-recovery-` can join `INVITATION_ADDRESS_PREFIXES` without a prefix clash | D3 | The unit test fails | `invitationConstants.test.ts` |
| A9 | GSD's `audit-open`/`roadmap.analyze` treat 264 (`gaps_found`) and 269 (open) as blocking items needing an operator choice | F14 | Close mechanics differ | Running the audit after 274 |

## Open Questions (RESOLVED: each settled at its ★ in `274-CONTEXT.md` D-01–D-23 and `274-OPERATOR-ROUND.md`)

- **Q1 Directory for the host-mode specs.** ★ `specs/host-mode/`. Alternatively `specs/ops/`, beside `edge-host-mode`.
- **Q2 Keep `_scratch/README.md`?** ★ Yes, with an empty table. The policy outlives the milestone.
- **Q3 Opt-in counts record.** ★ The SUMMARY and STATE (precedent). Alternatively `E2E-EXPECTED-OPT-IN.json` (D2 (b)).
- **Q4 Upgrade snapshot frontend.** ★ A production build (`node build`), closer to a deployment. Alternatively `yarn dev`, which is quicker. Either uses the same `.env`.
- **Q5 Where the upgrade passage lives.** ★ `deployment/+page.md` § "Upgrading a single-project deployment". Alternatively `operations/+page.md`.
- **Q6 `database` skill counts.** ★ Re-measure in the close plan with the stack up, using the skill's own commands.
- **Q7 Re-check SC4 at the end.** ★ Yes: a final `git fetch` plus the three ancestor checks just before the close's records. If the base moved, stop (S1).

## Proposed plan breakdown (for the planner; 5 plans, 4 waves)

| Plan | Wave | Content | E2E runs |
|---|---|---|---|
| 274-01 | 1 | Operator round (S1–S8; the deferred UAT items of 271/272/273 listed for ticking); the SC4 record: base `1fe3f8ec2`, PR #960, the three ancestors, the migration/pgTAP/OV table vs v2.20/v2.21, the v2.20 collision hand-over; STATE base line and `PROJECT.md:17` corrected. No code | 0 |
| 274-02 | 2 | The canonical move (D1–D4): `git mv`, config, guards, README rows, `_scratch/README`, prefixes, wrapper unit test, comments, contract page and fixture README run commands; CLAUDE.md text handed back; listing gates (1199; 11/9/6/8; titles equal); unit green; one green run per renamed project | 4 |
| 274-03 | 2 | Docs and skills (D6, F9–F10): guide passages (i)–(vi), the edge-functions `:19` fix, the components skill line; docs build, lint and format. Database skill counts deferred to 274-05 (stack) | 0 |
| 274-04 | 3 | Upgrade proof (D5, S2 ★ (a), S4 allowlist written first): v2.21 worktree, reset to `00037`, v2.21 bootstrap, seed and serve, BEFORE; `migration up`, tip with the same `.env`, AFTER; the diff; `project_domains` 0; optional downstream overlay build; `274-UPGRADE-PROOF.md`. Under S5 ★ (a) it leaves the DB upgraded for 274-05's first step | 0 (plus the full run in 05) |
| 274-05 | 4 | Close: gates (build, unit, lint, format, typechecks, `db:lint:sql`, pgTAP, docs build); `274-full` on the upgraded DB (S5 (a)), judged per F4; `yarn db:reset`; six opt-in runs (F5); plants P1–P4 (S3); database skill counts re-measured; records (ROADMAP 274 [x], REQUIREMENTS CLOSE-01..03, STATE last full run and base, HUMAN-UAT outcomes, the milestone-close note per S6); SC4 re-check (Q7) | 1 full + 6 opt-in + 4 plant |

Waves 2's two plans touch disjoint files. The only shared file would be `tests/README.md`, and 274-03 does not touch it. All E2E runs serialize on the one stack and port. Total E2E wall clock is about 2.5–3 h with one full attempt, and about 4.5 h if P1 bites twice.

## Sources

### Primary (HIGH — read or measured in this tree)
- ROADMAP.md:1-52, :393-403; REQUIREMENTS.md:337-354, :425-459; STATE.md:20-61, :120-140, :181-189; PROJECT.md:11-17, :55-68
- 271-CONTEXT § Revision 2; 271-12-SUMMARY:82-105, :166; 272-16-SUMMARY:55-140; 273-06-SUMMARY:55-175; 270.1-14-SUMMARY:61-151; 273-RESEARCH (format)
- 264/271/272/273-HUMAN-UAT.md; 264-VERIFICATION.md header; 268 and 270 `deferred-items.md` (both resolved)
- `restack/E2E-EXPECTED.json`, `restack/RESTACK.md:133-138`
- `tests/playwright.config.ts:1244-1356, :1400-1410, :1457-1458`; `tests/README.md:72-119, :142-170, :805-818`; `tests/tests/specs/_scratch/*`; `tests/tests/utils/invitationConstants.ts:61-131`; `tests/scripts/e2e-run.sh:11-28, :399-404, :1715`; `tests/scripts/e2e-spec-verdict.mjs` header
- `apps/docs/.../deployment/+page.md:1-29, :83-160, :334-403`; `admin-app/+page.md:140-160`; `configuration/downstream-contract/+page.md:175-200`; `configuration/environmental-variables/+page.md:106-115`; `backend/edge-functions/+page.md:1-125`
- `.claude/skills/database/SKILL.md:1-40, :1822-1840`; `.claude/skills/components/SKILL.md` § Freshness Record; `.claude/scripts/audit-skill-drift.sh` output
- `apps/supabase/supabase/migrations/` (HEAD and `1fe3f8ec2`), `00045_support_tickets.sql:1171-1193`, `00041:392,427`, `00042:201`; `config.toml:8, :442-458`; `infra/scripts/bootstrap-project.sql:3-32`
- `packages/app-shared/src/settings/{staticSettings.ts,resolveStaticSettings.ts}` at HEAD and `1fe3f8ec2`; `apps/frontend/src/env.ts` diff; `infra/modules/{frontend-service,supabase}` diffs
- git: fetch of the five refs and `deploy/staging`; ancestor checks; `gh api` pulls/960, /959, akita → main #910
- `/home/user/deploy-nuortenvaalikone` (`42e0716`, read only): `instance/staticSettings.json`, `.github/upstream.conf`
- `~/.claude/get-shit-done/workflows/{complete-milestone,audit-milestone}.md`

### Tertiary (LOW)
- None. No external source was needed.

## Metadata

- Standard stack: HIGH (no dependency)
- Canonical integration: HIGH (every reference grep-listed; counts measured)
- SC4: HIGH (git and REST measured on 2026-12-21)
- Upgrade proof: MEDIUM (the tooling exists; the recipe is unrun, A3–A6)
- Pitfalls: HIGH for P2–P14 (from 270.1–273 records); MEDIUM for P1 (A1)
- Research date 2026-12-21. Valid until `akita-ship-wip` or v2.20 moves: re-run § Code Examples' SC4 block first.
