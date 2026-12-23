---
phase: 274-multi-tenant-sign-off-upgrade-proof-and-docs
verified: 2026-12-22T09:20:00Z
status: human_needed
score: 4/4 roadmap success criteria verified
overrides_applied: 0
re_verification:
  previous_status: gaps_found
  previous_score: 3/4
  verified_tree: 899d677de
  gaps_closed:
    - "schema-reference.md:678: the mailing functions send senderName and adminContact, through mailIdentity"
    - "database SKILL.md: the redirect check names the link's own origin in each mode"
    - "database SKILL.md, pgTAP Testing Conventions item 1: counts re-measured"
  gaps_remaining: []
  regressions: []
human_verification:
  - test: "274-HUMAN-UAT.md item 1: the hosted upgrade of a single-project deployment on staging"
    expected: "Exactly 00038-00046 applied, five functions and the tip's image deployed, nothing set, differences only from the allowlist and its amendments, project_domains 0 rows, a support ticket reaching support-notify through the hosted pg_net"
    why_human: "Hosted, irreversible and operator-run; a Known Gap of the milestone by operator answer S6"
  - test: "274-HUMAN-UAT.md item 2: operator review of the reversible choices in 274-07-SUMMARY § Pending operator review"
    expected: "Each accepted or sent back"
    why_human: "Reversible executor choices reserved to the operator"
  - test: "CLAUDE.md:276, 'every line the four mailing functions write is one JSON object'"
    expected: "Corrected for the [api-keys] text line, or left"
    why_human: "CLAUDE.md is operator-owned; handed back unedited"
audit_acknowledged:
  milestone: v2.23
  at: 2026-12-23
  status: human_needed
---

# Phase 274: Multi-Tenant Sign-off, Upgrade Proof and Docs Verification Report

**Phase Goal:** The milestone is documented, proven green, and proven harmless to an existing single-project deployment.
**Status:** human_needed (4/4)
**Re-verification:** Yes, twice, 2026-12-22. This is the second, at `899d677de` (local; reported as not yet pushed). The first re-verification, at `cbbf462b8`, and the first pass, at `e26720684`, are kept below as history.

## Second re-verification (2026-12-22, tree `899d677de`)

The three places left open are correct. SC1 is verified, so all four criteria are. Three operator items remain (frontmatter, `human_verification`), so the status is human_needed, not passed.

| Place | Checked against | Status |
|---|---|---|
| `.claude/skills/database/schema-reference.md:678`: the mailing functions send both names through `mailIdentity`; a support notice replaces the Reply-To | `_shared/mailTransport.ts:100`, `_shared/mailer.ts:71-95`, `send-email/bulkSend.ts:71`, the settings passed at every project mail of `account-access` and `contestant-admin`, and `support-notify/notify.ts:183` | ✓ |
| `.claude/skills/database/SKILL.md:1304-1306`: the allowlist must admit the link's own origin | `account-access/linkIssue.ts:150-153`, `centralRecovery.ts:82-83` (the Admin App's origin), `contestant-admin/operations.ts:234` | ✓ |
| `SKILL.md` § pgTAP Testing Conventions, item 1 | Counted: 108 files; 107 with a plan, summing to 5147; pairs at `59`, `60`, `61`; no `13`, no `39`; `39a`-`39e`, `00z`, `99a`; largest `23` at 141; `07` at 56 | ✓ |

`STATE.md`'s progress bar reads 88 % in the working tree, uncommitted, which agrees with its 14 of 16 phases.

**Regression check:** `git diff cbbf462b8..899d677de` touches only the two skill files, so the evidence for SC2, SC3 and SC4 stands.

**New warning, not a gap:** `.claude/skills/database/rls-policy-map.md:10` says 115 policies, 100 in `public` (dated 2026-12-13). The schema files hold 116, 101 in `public`, as `SKILL.md:27` says. The count was already one short at the base (111 written, 112 present); this milestone added its four policies correctly. Every policy the schema files create is named in the map, so only the number is wrong. The omission noted below (`mailIdentity`, `withReplyTo`, `defaultReplyTo`, `makeLog`, `bindLog` missing from the `_shared` list) also stands, uncounted.

**Gates, from logs, not re-run:** `tmp/274-gapfix.log` ends with link validation at 0 findings, `tmp/274-gapfix-unit.log` with a passing unit summary, and `tmp/274-gap2.log` with a clean format check and lint without errors. The logs do not record exit codes; that each command exited 0 is the coordinator's report.

**Not checked:** the skill's schema and policy tables row by row.

---

# First re-verification (history, 2026-12-22, tree `cbbf462b8`)

Status then: gaps_found, 3/4, for the three places under "Still stale".

The fixes `901c39005` and `cbbf462b8` close every passage the first pass named. SC1 stays partial because the rest of the skill holds three more stale statements, two of them false about the Edge Functions. The first pass missed them. The fix is three text edits.

### The first pass's gap: closed

Read against the function sources:

| Passage of `.claude/skills/database/SKILL.md` | Checked against | Status |
|---|---|---|
| `account-access` (:1285-1290) | `account-access/index.ts`: decided after the parse, before any operation; unserved is 400, a failed decision 500 | ✓ |
| `send-email` (:1375-1377) | `send-email/index.ts:140`, after the authority check | ✓ |
| `contestant-admin` (:1378-1380) | `contestant-admin/index.ts:67`, after the authority check | ✓ |
| Variables per function (:1544-1556) | `servedProject.ts` `readFunctionMode`, `servedProjectEnv.ts`, `mailer.ts`, every `requireEnv` call | ✓ |
| `_shared` list (:1568-1572) | the exports of `servedProject.ts`, `servedProjectEnv.ts` and `deploymentProject.ts`, and their importers | ✓ |

### Still stale (SC1)

| Where | Says | The code |
|---|---|---|
| `schema-reference.md:678` | No mail function sends `senderName` or `adminContact` yet (see phase 270) | All do since Phase 270: `mailIdentity`, called by `_shared/mailer.ts:78` and `send-email/bulkSend.ts:71` |
| `SKILL.md:1304` | The allowlist must admit `<SITE_URL>/<locale>/auth/confirm` | The link's own origin is checked (`linkIssue.ts:150-153`). True in single mode only |
| `SKILL.md` § pgTAP Testing Conventions, item 1 | 83 files to `75`, 3801 planned, `07-rpc-security` `plan (50)` | 108 files to `99a`, 5147, `plan (56)`. The text is dated, but contradicts the headline at :37 |

One omission, not counted: the `_shared` list does not name `mailIdentity`, `withReplyTo` or `defaultReplyTo`, nor `makeLog` and `bindLog`.

### The first pass's warnings

| # | Status | Checked |
|---|---|---|
| W1 | ✓ guide fixed | `deployment/+page.md:366` excepts the `[api-keys]` line. `CLAUDE.md:276` is unedited and handed to the operator |
| W2 | ✓ fixed | Five functions in `apps/supabase/README.md:4`, `backend/intro/+page.md:3` and `environmental-variables/+page.md:29` |
| W3 | ✓ fixed | `infra/README.md:158`. Step 17 of `infra/envs/staging/supabase/README.md` lists five functions with the `verify_jwt` values `config.toml` gives; its dated 2026-11 observations rightly keep three |
| W4, W5 | ✓ recorded | The A1 and A6 rows of `274-UPGRADE-PROOF.md` say the predictions were wrong. `ALLOWLIST.md` and the snapshots are untouched |
| W6 | ✓ recorded | The proof says what exit 0 of `compare.sh` does not prove |
| W7 | ✓ fixed | `STATE.md` 14 of 16, 88 %, as the ROADMAP's checkboxes. Its progress bar at :68 still reads 99 % |
| W8 | ✓ fixed | `ROADMAP.md:9`: 57 requirements in 16 phases; each category count equals `REQUIREMENTS.md`'s |

`274-HUMAN-UAT.md` has item 2, and its totals agree. `REQUIREMENTS.md` marks CLOSE-01 complete, which holds once the three lines are fixed.

### Regression check

`git diff e26720684..cbbf462b8` touches only docs, READMEs, the skill and planning files. Nothing under `apps/frontend`, `packages`, `tests`, `instance` or `apps/supabase/supabase` changed, so the evidence for SC2, SC3 and SC4 stands. The base is still `1fe3f8ec2`.

**Not checked:** the docs build, link validation, lint and format on the two fix commits were not re-run, and no log of them was looked for. The skill was searched for Edge Function statements and those were read; its schema and policy tables were not re-verified row by row.

---

# First pass (history, 2026-12-22, tree `e26720684`)

Status then: gaps_found, 3/4. Its gap, as recorded in the frontmatter of that pass (line numbers of `e26720684`):

```yaml
gaps:
  - truth: "SC1 / CLOSE-01: the Edge Function skill text changed by this milestone is updated, and this phase checks none is missing"
    status: partial
    reason: "The database skill, where the Edge Function text lives, still describes account-access, send-email and contestant-admin as serving one deployment project through isDeploymentProject. Phase 270 replaced that with the served-project decision in two modes. Phase 274's own check (274-RESEARCH F10, 'nothing is missing') missed it, and 274-04 re-measured only the headline counts."
    artifacts:
      - path: ".claude/skills/database/SKILL.md"
        issue: "1285-1289: account-access 'serves the deployment's one project, PUBLIC_PROJECT_ID, as send-email does', by isDeploymentProject. The code calls servedProject (account-access/index.ts:131, send-email/index.ts:140), and flowConformance.test.ts:468 (account-access) and :147 (send-email) forbid isDeploymentProject there."
      - path: ".claude/skills/database/SKILL.md"
        issue: "1374-1375: send-email resolves variables 'in the configured project'; it is the named, served project."
      - path: ".claude/skills/database/SKILL.md"
        issue: "1376-1378: contestant-admin 'serves the deployment's one project ... (isDeploymentProject ...)'; contestant-admin/flowConformance.test.ts:80 forbids it."
      - path: ".claude/skills/database/SKILL.md"
        issue: "1542-1547: the required variables of the three functions name PUBLIC_PROJECT_ID as 'the one project it serves', omit PROJECT_RESOLUTION and ADMIN_ORIGIN, omit SITE_URL for send-email, and omit the optional MAIL_REPLY_TO."
      - path: ".claude/skills/database/SKILL.md"
        issue: "1564-1582: the list of _shared modules has no servedProject.ts or servedProjectEnv.ts."
    missing:
      - "Describe the served-project decision and both modes for account-access, send-email and contestant-admin (as apps/supabase/README.md:402-410 and backend/edge-functions/+page.md already do)"
      - "Correct the per-function variable list and add servedProject.ts and servedProjectEnv.ts to the _shared list"
      - "A dated Freshness Record entry"
```

**Tree verified:** `e26720684`, clean, equal to the remote branch. Phase start `0a33c32e9`.

"Proven green" and "proven harmless" hold. "Documented" does not hold in full: one part of the `database` skill contradicts the code. The fix is text only and needs no E2E run.

## Observable Truths (roadmap success criteria)

| # | Truth | Status | Evidence checked here |
|---|---|---|---|
| 1 | Guide covers both modes, a subdomain project, the bootstrap, the central callback and the downstream contract; `database`, `components` and Edge Function skill text updated, none missing | ✗ FAILED (partial) | Guide complete, see below. Edge Function skill text stale, see Gaps |
| 2 | One complete full `single`-mode run green against the last full run with summed deltas; the two-project `host`-mode spec green | ✓ VERIFIED | `274-full` 1199/1199; `274-07-two-project-isolation-2` 8/8 |
| 3 | A v2.21 single-project deployment upgrades with no setting change, no behaviour change (read through S4 and the amendments) and no `project_domains` row | ✓ VERIFIED (local, S2) | `compare.sh` re-run here: exit 0; `project_domains` 0 on both sides |
| 4 | Migration numbers re-checked after the last rebase; XC-4, SRV-1 and XC-56 on the base | ✓ VERIFIED | git, re-run here |

**Score:** 3/4

## SC1: documentation

**Guide** (`apps/docs/src/routes/(content)/developers-guide/deployment/+page.md`):

| Topic | Where | Status |
|---|---|---|
| Both resolution modes | :370-375, :385-415 | ✓ |
| Adding a subdomain project | :417-436; its variables exist in `infra/scripts/bootstrap-project.sql` | ✓ |
| Per-deployment bootstrap | :127-150 | ✓ |
| Central callback | :438-456 | ✓ |
| Downstream contract | :345; `yarn assert:downstream-contract` green here | ✓ |
| Upgrade passage | :347-368 | ✓, one overstatement (W1) |

Guide claims checked against the code:

- The 307 of a default or unoffered prefix matches `localePrefixRedirect.ts`. The compiled-only locales `da`, `et`, `fr`, `lb` match `project.inlang/settings.json` less `supportedLocales`.
- The root-relative `Location` matches `buildRoute.ts` (`rootPath`) and `routing.ts` (`localizeHref`).
- The two refused static keys match `resolveStaticSettings.ts`.
- The functions run without JWT verification match the three blocks of `config.toml`.
- The 10 s and 60 s windows match `hostProjectMemo.ts:60-61`.
- Every guide page the deployment page links to exists. The recorded docs log shows 0 link findings.

**Skills:**

- `components`: the `AppLogo` and `LanguageSelection` text matches the components.
- `database`, counts: 108 pgTAP files, 46 migrations and 5 functions match the tree. All 57 functions named by `CREATE FUNCTION` in `00038`-`00046` appear in the skill.
- `database`, Edge Function text: `support-notify` and the central recovery are covered. The text for Phase 270's change to three functions is missing. This is the gap.

## SC2: E2E evidence

Read from each run directory; every verdict from `e2e-spec-verdict.mjs`.

| Run | Head | Result | Modes (frontend / edge / instance) |
|---|---|---|---|
| `274-full` | `d998403fe` | 1199 passed; 0 failed, flaky, skipped, did not run | single / single / repo |
| `274-07-two-project-isolation` | `214cf3601` | 8 | host / host / repo |
| `274-07-two-project-isolation-2` | `6a3c389a2` | 8 | host / host / repo |
| `274-07-central-recovery` | `214cf3601` | 6 | host / host / repo |
| `274-07-central-bank-id` | `214cf3601` | 9 | host / single / repo |
| `274-07-downstream-fixture` | `214cf3601` | 11 | single / single / fixture |
| `274-07-edge-host-mode` | `214cf3601` | 6 | single / host / repo |
| `274-07-consent-free` | `214cf3601` | 7 | single / single / repo |

- All eight: `wrapper-exit` 0, `exit` 0, `preflight-failures` 0, `VERDICT OK`, no void marker, `dirty_files=0`, `no_deps=0`.
- **Counts:** all 148 projects of `E2E-EXPECTED.json` equal the full run's, and no other project ran. The file is unchanged since the phase start.
- **Titles:** the full run's 1199 identities equal `tmp/274-04-list/tip-default.txt` (diff empty). The six opt-in projects' titles equal their listings.
- **Commits after the full run:** outside `.planning/`, `d998403fe..HEAD` changes only the guide page and `two-project-isolation.spec.ts`. That spec is opt-in and not among the 1199, so the full run stands.
- **`6a3c389a2` does not weaken the test's subject.** It changes only the language in which test (7) looks up its controls. The assertions on the ticket's project, both queues, the notify state, the notices and the links are unchanged. The test no longer fails incidentally on a wrong page language; tests (3) to (5) assert that and were red under P2.
- **Plants on the fixed spec** (each run has the one planted file dirty; 0 did not run):

| Plant | Red tests | Failure text |
|---|---|---|
| P1 | (1), (2) | 48 of 48 and 4 of 4 answers crossed |
| P2 | (2), (3), (4), (5) | 34 of 96, 24 of 48, 72 of 192 crossed; wrong title |
| P3 | (2) | 74 of 96 crossed |
| P4 | (6) | 307 where a bare 404 is expected |

The first P2 run also failed test (7) by timeout. The SUMMARY reports this and does not count it. All eight plant patches still apply.

## SC3: upgrade proof

- **Order:** `ALLOWLIST.md` has one commit, `5f323e1f3` (21:32:15Z), before the `before` commit (21:37Z) and the `after` observation (21:39Z). It was never edited.
- **Digests:** all 34 files of `before/` and `after/` match the digests in `274-UPGRADE-PROOF.md`.
- **`compare.sh before after`:** exit 0, one `A2a` line, no `UNLISTED`. `after` against `after-bridge`: all 13 database files the same.
- **A2a is as narrow as stated.** It takes only an `http.tsv` `location` that equals the earlier value less exactly `http://localhost:5173`, and refuses `//`. Controls run here: `/other?x=1` and `//evil.com/x` both print `UNLISTED`. It is not limited to one path, which agrees with the amendment's wording.
- **The amendment is recorded honestly.** The proof keeps the original exit 1 output, calls both answers "post-observation acceptances, not predictions", says A2's observability note was wrong, and says `et` and `lb` were not requested. The only later change to `compare.sh` is the A2a branch.
- **The full run used the upgraded database.** `after-bridge` was committed at 06:50:08Z with 46 migrations and the scratch project; the run started at 06:50:15Z with `db-reset: no`.

## SC4: base and migrations

- `git ls-remote`: `akita-ship-wip` is `1fe3f8ec2`, and it is the merge base of HEAD.
- `fc0e10348` (XC-4), `f12ab7745` (SRV-1) and `5be3ce6cf` (XC-56) are ancestors of the base and of HEAD.
- Over the base, the branch only adds migrations `00038`-`00046`; no earlier one changes.
- v2.21 (`e2cfc601a`): its migrations and pgTAP files equal the base's.
- v2.20 (`649817cc5`): `00001`-`00032` equal; `00033`-`00035` collide by number with the base's. Both lines re-issue `get_public_app_settings` and `account_access_mail_settings` and change pgTAP 38 and 63. This is handed over in `274-01-SUMMARY.md` and `.planning/PROJECT.md:17`, and both are accurate. The branch's own nine numbers collide with nothing.

## Requirements Coverage

| Requirement | Status | Evidence |
|---|---|---|
| CLOSE-01 | ✗ BLOCKED (partial) | Edge Function skill text. `REQUIREMENTS.md` marks it complete |
| CLOSE-02 | ✓ SATISFIED | SC2 |
| CLOSE-03 | ✓ SATISFIED (local) | SC3; the hosted upgrade is a human item |

No requirement of the phase is unclaimed by a plan.

## Warnings and inaccuracies (none blocks alone)

| # | Where | What |
|---|---|---|
| W1 | `deployment/+page.md:366`; `CLAUDE.md:276` | "Every line the mailing functions write is one JSON object". The `[api-keys]` line is plain text (`_shared/apiKeyResolution.ts:45`), as `after/edge-log.txt` shows and the Edge Functions page § Logs says |
| W2 | `apps/supabase/README.md:4`; `backend/intro/+page.md:3`; `configuration/environmental-variables/+page.md:29` | "four Edge Functions"; there are five. The first also contradicts its own line 342 |
| W3 | `infra/README.md:158` | "the three functions and their `verify_jwt`"; the probe reads the function directories, now five |
| W4 | `upgrade/ALLOWLIST.md` A1; proof table "as listed" | A1 expected `mailto` 0 on both login pages; observed 1 at both trees (the shared footer). No behaviour changed, but the prediction was wrong and is not noted |
| W5 | `upgrade/ALLOWLIST.md` A6; proof table "as listed" | A6 expected every line to be JSON; one text line remains, as in W1 |
| W6 | `upgrade/compare.sh` | The A1, A6 and A12 rules accept any changed value of their columns or file, so the script alone does not check the expected values. Read by hand here: they hold except W4 and W5 |
| W7 | `STATE.md` progress | `completed_phases: 15`, 94 %. The ROADMAP has 14 of 16 checked (264 and 269 open). The offset predates this phase |
| W8 | `ROADMAP.md:9` | "41 requirements ... in 15 phases", against 57 mapped requirements and 16 phases. Predates this phase |

The records otherwise agree: ROADMAP, STATE's Known Gaps, REQUIREMENTS, PROJECT.md:17 and the 271 to 274 HUMAN-UAT files name the same open items.

## Anti-Patterns

None found in the phase's code changes: four spec renames with small edits, the Playwright config, two test helpers and one Terraform test. No product source, migration, package or `instance/` file changed since the phase start.

## Human Verification Required (first pass)

1. **The hosted upgrade on staging** (`274-HUMAN-UAT.md` item 1), a Known Gap of the milestone (S6).
2. **Operator review** of the four choices in `274-07-SUMMARY.md` § Pending operator review. They have no item in `274-HUMAN-UAT.md`, unlike those of 272 and 273.

## Not checked here

- The two env files' byte equality across the upgrade: `tmp/274-upgrade/` was deleted, so only the recorded hashes remain.
- The live upgraded database: it was reset before the opt-in runs.
- `270.1-full-4`, the last full run before this one: not on disk here. The comparison used `E2E-EXPECTED.json`.
- The supplementary `/da` and `/fr` rows: recorded by hand in the proof, not in a snapshot.
- pgTAP, Terraform, the build and the full lint: read from the SUMMARY or logs, not re-run. Run here: `assert:downstream-contract`, `assert:hosted-settings-parity` and 22 unit tests of the test helpers, all green.
- The operator's answers: read from the committed records only.

## Gaps Summary

One gap. Phase 270 made `account-access`, `send-email` and `contestant-admin` serve every project of their mode, but the `database` skill still tells its reader they serve one pinned project through a helper that their own tests forbid. SC1 asks this phase to check that no such text is missing. Correct the passages in the frontmatter, and W1 to W3 with them.

---

_Verified: 2026-12-22_
_Verifier: Claude (gsd-verifier)_
