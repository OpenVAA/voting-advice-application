# Phase 196: Prerequisites Verified - Research

**Researched:** 2026-11-28
**Domain:** Planning-record verification across workstreams (no product code); Supabase API-key migration evidence; v2.16 phase-closure record
**Confidence:** HIGH for the current state (read directly from the tree and records); MEDIUM for how the two upstream closures will be recorded once they happen

## Summary

Phase 196 makes no product change. It checks that two pieces of work done elsewhere are closed and records them in this workstream's STATE.md. **Today neither precondition holds**, so a plan run now would end at its gate with a report, not a close:

- **OPS-01 (v2.17 Phase 189.1.2, `deployment` workstream): planned, not executed.** All 19 plans exist (`189.1.2-01-PLAN.md` to `-19-PLAN.md`, plus CONTEXT, RESEARCH, DISCUSSION-POINTS). There is no SUMMARY, no VERIFICATION and no `evidence/` directory. The ROADMAP line (`.planning/workstreams/deployment/ROADMAP.md:86`) and every plan line are `[ ]`. The tree still reads only the legacy names: `PUBLIC_SUPABASE_ANON_KEY` in 41 tracked files and `SUPABASE_SERVICE_ROLE_KEY` in 45; `PUBLIC_SUPABASE_PUBLISHABLE_KEY` and `legacy_api_keys_enabled` in 0; migrations stop at `00005`. `[VERIFIED: git grep / ls on HEAD a155d6fc6]`
- **OPS-02 (v2.16 Phases 178 and 179, root `.planning/ROADMAP.md`): executed, not closed.** Both have 24/24 SUMMARYs and a VERIFICATION.md. But both VERIFICATION files say `status: human_needed`, not `passed` (178: 6/7 truths, 2026-10-16; 179: 6/6, 2026-10-22). The roadmap checklist lines (`ROADMAP.md:2225-2226`) are `[ ]`, and the progress table (`ROADMAP.md:2158-2159`) reads "In Progress". The root `STATE.md` says "177.1, 178 and 179 remain open". 178-UAT.md is `status: partial` with 11 items pending. 179-UAT.md is `status: resolved`, with its 14 issues closed by Phase 179.1. `[VERIFIED: file reads]`

The roadmap gives Phase 196 no operator touchpoint, and it is told not to edit the root or `deployment` records ("reports it to the v2.16 session rather than editing the root files"). So the plan must be a **read-only gate**. It checks every precondition mechanically against named markers and writes this workstream's records only when all of them pass. When one fails, it stops and writes a blocker report naming the session that owns the missing step.

**Primary recommendation:** Plan one autonomous plan (two at most). Its core is a read-only check script under the phase directory that turns each success criterion into a marker or grep check with an exit status. The plan writes STATE.md, REQUIREMENTS.md and ROADMAP.md of `contestant-production` only on an all-pass run. Otherwise it records `BLOCKED` with the failing check lines and stops. The one exception is phase 196 noting its own blocked status in its own STATE.md. Do not run E2E in this phase; see § Validation Architecture for why that is consistent with the cardinal rule.

## Project Constraints (from CLAUDE.md)

- **E2E hard rule:** a failing or did-not-run E2E test blocks any task. Within a phase, use targeted per-project runs. The phase's final plan, or its verification, makes one full-suite run. Phase 196 changes no code, spec or fixture, so no project is "driven by a route or helper the plan's source change serves". The standing rule in this workstream's ROADMAP exempts 196 (and 197) from the PERF-05 gate on closing. Whether 196 still owes a closing full run is an open question (see Q3). Recommended answer: it relies on 189.1.2-16's closing full run (`E2E_GATE=green`) and makes none of its own.
- **Comment hygiene:** applies to files under `apps/`, `packages/`, `tests/` and `infra/`. Phase 196 touches none of them. `.planning/` is exempt.
- **Never commit sensitive data.** The check script must never read the root `.env` values (189.1.2-16 states the same prohibition) and must never print a key value.
- **Docker/Supabase:** the phase needs neither, and must not start them. `openvaa-stack-up` is not needed.
- **Downstream rules (`deploy-nuortenvaalikone/.claude/rules/nuorten-2027.md`):** not applicable here. This phase works in the upstream repo and writes only under `.planning/workstreams/contestant-production/`.
- **Workstream scoping:** plan with `--ws contestant-production`. Writes go only under `.planning/workstreams/contestant-production/`. Root `.planning/ROADMAP.md`, root `STATE.md` and `.planning/workstreams/deployment/**` are **read-only** for this phase (ROADMAP § Contact with other workstreams; Phase 196 **Operator** line).

<phase_requirements>
## Phase Requirements

| ID | Description | Research Support |
|----|-------------|------------------|
| OPS-01 | The deployment runs on Supabase publishable and secret keys: v2.17 Phase 189.1.2 is executed and verified in the `deployment` workstream before this milestone's first deploy-facing phase | Current state: not executed (§ Current State A). The concrete evidence markers 189.1.2's own plans promise are listed in § Check Catalogue A. Tree-level residue checks are in § Check Catalogue A3. |
| OPS-02 | The record matches the tree: v2.16 Phases 178 and 179 (executed and verified) are ticked in `.planning/ROADMAP.md`, so no v2.16 work is open that this milestone depends on | Current state: executed, VERIFICATION `human_needed`, unticked (§ Current State B). How it gets closed follows the 177 operator-acceptance precedent (§ Pattern 2). Content-level delivered-code checks are in § Check Catalogue B3, because the evidence commits are not in this shallow clone. |
</phase_requirements>

## Architectural Responsibility Map

| Capability | Primary Tier | Secondary Tier | Rationale |
|------------|-------------|----------------|-----------|
| Executing the key move (code, migration 00006, Terraform, SSM, CI) | `deployment` workstream (v2.17 Phase 189.1.2) | Operator (staging sittings 12-15, 19) | Owned there by roadmap decision. Phase 196 never executes it. |
| Ticking 178/179 and flipping their verification status | v2.16 session (root `.planning/`) | Operator (acceptance of human items) | The root record is not this workstream's to edit. |
| Checking both records and the tree | Phase 196 check script (read-only, local) | — | Reads only. Needs no stack or network beyond an optional `git fetch`. |
| Recording the facts (dates, sources) | `contestant-production` STATE.md / REQUIREMENTS.md / ROADMAP.md | — | Success criterion 3. |
| Hosted-state observation (staging on publishable key, legacy 401) | 189.1.2 plans 14 and 15 evidence | — | Phase 196 reads the dated observation and never re-probes staging (no operator, no AWS session). |

## Current State (as of 2026-11-28, HEAD `a155d6fc6` on `planning/v2.18-contestant-production`)

### Git context
- HEAD is `origin/feat/deployment-terraform-supabase` (`792b8a27b`) plus 4 planning commits. `git rev-list HEAD..origin/feat/deployment-terraform-supabase` = 0. **The current working tree already contains everything on the deployment branch**, so inspecting the branch tells you nothing more today. A later 189.1.2 execution lands on that branch, or on a `planning/deployment-189.1.2`-style branch, and must be **merged or rebased into this branch** before the tree checks (A3) can pass here. `[VERIFIED: git rev-list]`
- **The clone is shallow** (`git rev-parse --is-shallow-repository` = true, 60 commits). The evidence heads cited by the 178/179 verifications (`062127cae`, `e9a6c35e4`, `af42bef7c`) and root STATE's `d767dd895` are **not resolvable**. History was also restacked (PR #909 / ship stacks), so ancestry checks against those SHAs are unreliable even after `git fetch --unshallow`. Use content checks, not SHA ancestry, for "the tree contains their delivered code". `[VERIFIED: git]`
- No remote branch for 189.1.2 execution exists yet (`git ls-remote --heads origin` shows none matching `189` beyond `ci-evidence/189.1.1-final`). `[VERIFIED]`

### A. OPS-01: Phase 189.1.2
| Fact | Value | Source |
|------|-------|--------|
| Roadmap line | `- [ ] **Phase 189.1.2: …**` (line 86); all 19 plan lines `[ ]` | `.planning/workstreams/deployment/ROADMAP.md` |
| Phase dir contents | CONTEXT, DISCUSSION-POINTS, RESEARCH, PLAN 01-19. **No SUMMARY, no VERIFICATION, no `evidence/`** | `ls` |
| Roadmap success criteria | none (`success_criteria: []` from `gsd-sdk query roadmap.get-phase 189.1.2 --ws deployment`). The criteria live in the plans' `must_haves` | gsd-sdk |
| deployment STATE.md | milestone v2.17 92%, Phase 190 complete 2026-11-27. 189.1.2 is the only unticked phase | `.planning/workstreams/deployment/STATE.md` |
| Dependency | "Depends on Phase 189.1.1 (staging is shared; runs after it closes)". 189.1.1 is `[x]`, so 189.1.2 is unblocked | ROADMAP |
| Decisions | D-01 rename everything (`PUBLIC_SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_SECRET_KEY`, `storage_config` row `secret_key`). Platform names `SUPABASE_ANON_KEY` / `SUPABASE_SERVICE_ROLE_KEY` inside Edge Functions stay as read-only fallback. D-02/D-03 legacy keys disabled by Terraform `supabase_project.legacy_api_keys_enabled` (provider `= 1.11.0`, already pinned in `infra/modules/supabase/main.tf`). Local stack and CI stay on legacy key *values* under the new names | `189.1.2-CONTEXT.md` |
| Tree today | `PUBLIC_SUPABASE_ANON_KEY` 41 files, `SUPABASE_SERVICE_ROLE_KEY` 45, `SUPABASE_ANON_KEY` 58, `service_role_key` 8. `PUBLIC_SUPABASE_PUBLISHABLE_KEY` 0, `SUPABASE_PUBLISHABLE_KEY` 0, `legacy_api_keys_enabled` 0. `scripts/assert-env-names-current.mjs` absent. Migrations `00001`-`00005` | `git grep -l … -- ':!.planning'` |
| Retirement deadline | Supabase docs "by the end of 2026"; staging dashboard "early 2027" (2026-11-11). 189.1.2 RESEARCH binds to end of 2026 | `189.1.2-CONTEXT.md` (`[CITED]` there) |

### B. OPS-02: Phases 178 and 179
| Fact | 178 | 179 |
|------|-----|-----|
| Roadmap checklist (`.planning/ROADMAP.md`) | `[ ]` line 2225 | `[ ]` line 2226 |
| Progress table | "24/24 \| In Progress \| -" line 2158 | line 2159, same |
| SUMMARYs | 24/24 | 24/24 |
| VERIFICATION status | `human_needed`, 6/7, verified 2026-10-16. Truth 7 (password managers work) PRESENT_BEHAVIOR_UNVERIFIED | `human_needed`, 6/6, verified 2026-10-22. Only rendering and native-speaker items |
| `operator_acceptance` block | absent | absent |
| UAT | `status: partial`, 11 pending, 0 passed | `status: resolved` (14 issues → fixed in 179.1, 2 passed) |
| Root STATE | "177.1, 178 and 179 remain open" (stopped_at, 2026-11-13) | same |

Side note for the v2.16 session, not an OPS-02 item: 177.1 is `[x]` in the checklist but "In Progress" in the progress table (line 2157), and STATE says it is open. The root record disagrees with itself here too.

**Where 178's 11 pending UAT items already live as todos** (`.planning/todos/pending/`), several of them discharged by this milestone:

| 178-UAT item | Pending todo | v2.18 requirement |
|---|---|---|
| 1 Password managers | `2026-10-16-178-entry-screens-with-two-browsers-and-one-password-manager.md` | none (not mapped) |
| 2 Browser-suggested passwords | `2026-10-16-178-browser-suggested-passwords-against-the-rule-list.md` | A11Y-13 (Phase 206) |
| 3 Keyboard + screen reader | `2026-10-16-178-the-entry-flow-by-keyboard-and-with-a-screen-reader.md` | A11Y-08 (206) |
| 4 Strings at 320 px | `2026-10-16-178-entry-flow-strings-at-320-px-in-six-locales.md` | I18N-11 (206) |
| 5 Control edge 3:1 | `2026-10-16-178-control-edge-contrast-on-the-shaded-page.md` | A11Y-09 (200) |
| 6 65 s against 60 s | `2026-10-16-178-sixty-five-seconds-against-the-servers-sixty.md` | none |
| 7 U-30 confirm page | built by 179.1 ("a confirm step before a mailed link signs in"; CLAUDE.md `/auth/confirm`) | — |
| 8 Rendered details, 9 passwordless gate/token | no dedicated todo found `[VERIFIED: ls todos/pending]` | — |
| 10 Hosted dashboard auth settings | superseded by v2.17's Terraform `hosted-settings.json` + `assert:hosted-settings-parity` | — |
| 11 Native-speaker review | `2026-11-11-179-1-da-sv-strings-native-reader.md`, `2026-11-10-179-1-fr-lb-strings-native-reader.md` | I18N-10 (206, sv part) |

**Delivered-code spot check (content, on HEAD):** present are `apps/frontend/src/lib/contestant/gates/{gates.ts,gateViews.ts,IdentityProviderGate.svelte,ContestantSetPasswordGate.svelte}`, `lib/server/contestant/registrationGuard.ts`, `routes/api/auth/callback/+server.ts`, `routes/api/oidc/{authorize,callback}/+server.ts`, `routes/api/contestant/identity-provider/+server.ts`, `routes/contestant/register/identity-provider/error`, `account-access/{linkIssue,addressConfirmation}.ts`, `tests/tests/utils/mailedLink.ts`, the three registration specs, and `scripts/assert-e2e-coverage-tags.mjs` (wired into `test:e2e`). The legacy symbols (`checkRegistrationKey|CheckRegistrationData|resetPasswordForEmail|toCallbackUrl|ContestantAppSetPassword`) have 0 hits outside `.planning`. No `preregister` path exists under `routes/`. **Two drifts from the verification reports:**
1. `SetPasswordGate.svelte` moved to the shared `$lib/dynamic-components/gates` (179.2) and is wrapped by `ContestantSetPasswordGate.svelte` / `AdminSetPasswordGate.svelte`. This is expected evolution.
2. **`scripts/assert-no-preregister.mjs` (179's REG-14 guard, wired into `lint:check` per 179-VERIFICATION and still present at 187-27, 2026-11-16) is gone from the tree and from `package.json`.** No removal record was found in `.planning/**/*.md`. REG-14's *truth* still holds (no route, no source hit outside `.claude/skills` spike notes), but its guard does not. `[VERIFIED: ls, git grep]` A check run against "179's delivered code" will flag this. The plan must classify it as a finding to report, not quietly accept it (see Pitfall 4).

## Standard Stack

No libraries are installed. The phase uses only what is in the repo and the box:

| Tool | Version | Purpose |
|------|---------|---------|
| `bash` + `git grep` / `grep` / `awk` | system | marker and residue checks |
| `node` | 24 (`/opt/node24/bin`) | optional, for a `.mjs` checker that parses YAML frontmatter |
| `gsd-sdk query` | installed (`/root/.local/bin/gsd-sdk`) | `roadmap.get-phase <n> --ws <ws>`, `commit` |
| Existing repo guards | — | `scripts/assert-env-names-current.mjs` (created by 189.1.2-07), `scripts/assert-e2e-coverage-tags.mjs`, `tests/scripts/e2e-evidence.mjs` (reads a run dir's `summary.json`) |

## Package Legitimacy Audit

No external packages are installed by this phase. **Packages removed:** none. **Packages flagged:** none.

## Architecture Patterns

### System Architecture Diagram

```
 deployment workstream (v2.17)                 root .planning (v2.16)
 189.1.2 executed by its own session           v2.16 session + operator
   │  SUMMARYs, evidence/*.md markers,           │  operator_acceptance on 178 (and 179),
   │  VERIFICATION status: passed,               │  status: passed, [x] lines 2225/2226,
   │  ROADMAP line 86 [x]                        │  progress rows Complete, STATE updated
   ▼                                             ▼
 merged/rebased into planning/v2.18-contestant-production (tree checks need the code here)
   │
   ▼
 Phase 196 check script (read-only)  ──► per-check line  CHECK_<ID>=pass|fail <detail>
   │
   ├── all pass ──► write contestant-production STATE.md (dated facts + sources),
   │               tick OPS-01/OPS-02 in REQUIREMENTS.md, Phase 196 [x] in ROADMAP.md
   │
   └── any fail ──► 196 evidence file: BLOCKED + failing lines + owning session
                    (deployment session for A*, v2.16 session for B*); no other write
```

### Recommended Phase Layout
```
.planning/workstreams/contestant-production/phases/196-prerequisites-verified/
├── 196-RESEARCH.md
├── 196-01-PLAN.md            # the gate: write the check script, run it, record
├── 196-check.sh              # read-only checker (committed with the plan; reusable on re-run)
├── evidence/196-01-check.md  # verbatim checker output + run date + HEAD
└── 196-01-SUMMARY.md
```

### Pattern 1: Marker-based evidence checks (reuse the markers 189.1.2 promises)
**What:** 189.1.2's plans declare `artifacts[].contains` markers. Check those exact strings. Do not re-derive judgements from prose.
**When:** every OPS-01 record check.
**Example (the markers, from the plans' frontmatter):**
```
evidence/189.1.2-12-full-e2e.md        contains E2E_GATE=green
evidence/189.1.2-12-local-gates.md     contains LOCAL_ENV_RENAMED=yes
evidence/189.1.2-13-deploy.md          contains RUN_CONCLUSION=success
evidence/189.1.2-14-switch-keys.md     contains TRIGGER_DELETE_STATUS=200
evidence/189.1.2-15-disable-legacy.md  contains LEGACY_ANON_STATUS_AFTER=401
infra/envs/staging/supabase/terraform.tfvars  contains legacy_api_keys_enabled = false
evidence/189.1.2-16-closing-gates.md   contains TRACE_FUT_02=complete
evidence/189.1.2-16-closing-e2e.md     contains E2E_GATE=green
evidence/189.1.2-19-ci-evidence.md     contains CI_RUN_ID=
```
(Source: `189.1.2-{12..16,19}-PLAN.md` frontmatter `must_haves.artifacts`.) These markers are planned. 189.1.2's executors may adjust them in gap plans, so the checker should print a clear "marker not found" line rather than crash. The verifier then reads the file.

### Pattern 2: Closure of a `human_needed` verification, as the 177 precedent shows
**What:** In v2.16, a `human_needed` report became `status: passed` when the operator accepted the human items and the record got an `operator_acceptance:` block (`accepted_by`, `accepted_at`, `statement`, per-item `decision` routing each to a todo). See `.planning/phases/177-define-nominations/177-VERIFICATION.md` lines 56-62. 177.1, 179.1 and 180 are all `status: passed`. `[VERIFIED: file read]`
**Use:** the OPS-02 check accepts `status: passed` in the frontmatter of `178-VERIFICATION.md` and `179-VERIFICATION.md`. When the v2.16 session closes them this way, it is expected to add the `operator_acceptance` block. The checker can also report whether that block is present, for information only. Phase 196 does **not** perform this acceptance. That would be editing root files and needs the operator inside the v2.16 session.

### Pattern 3: Gate-then-record (no partial writes)
Run all checks first, collect them, then write only if every line passes. A half-recorded STATE.md (OPS-01 recorded, OPS-02 not) is allowed only if the planner explicitly splits the phase per requirement. Recommendation: don't split. One gate, one record.

### Anti-Patterns to Avoid
- **Ticking the root or deployment record from this phase.** That is forbidden by the roadmap (Operator line, Contact section).
- **Re-probing staging** (curl with a key, `terraform plan`) to "confirm" OPS-01. It needs operator credentials and an AWS session. Phase 196 has no operator. The dated observation in 189.1.2-15 evidence is the source.
- **SHA ancestry as proof of delivered code.** The clone is shallow and the history restacked (above).
- **Reading the root `.env`** to check the local rename. Use `LOCAL_ENV_RENAMED=yes` in 189.1.2-12 evidence instead, or run `scripts/assert-env-names-current.mjs .env.example` on the tracked template only. That guard reads names, never values, per its plan.
- **Treating "a todo whose filename carries `178`" as "an open v2.16 item".** Criterion 3 targets v2.16/v2.17 *phases or plans* that are open. The 178-tagged todos were deliberately absorbed as this milestone's requirements (A11Y-08/09/13, I18N-11). See Q2.

## Don't Hand-Roll

| Problem | Don't Build | Use Instead | Why |
|---------|-------------|-------------|-----|
| Judge an E2E run dir green | custom JSON parsing | `node tests/scripts/e2e-evidence.mjs <run-dir>` (already used by 179-VERIFICATION) | It knows void/did-not-run semantics |
| Detect retired env names | a new grep list | `scripts/assert-env-names-current.mjs` (from 189.1.2-07) on `.env.example` | It is the project's own guard, with its negative control |
| Read a roadmap phase | ad-hoc sed | `gsd-sdk query roadmap.get-phase 189.1.2 --ws deployment` | Returns the section and plan ticks as JSON |
| Classify residual legacy-name files | your own classification | the residue classification in `189.1.2-16-closing-gates.md` | 189.1.2-16 owns it ("refusal / guard list / platform fallback / frozen baseline / 00006 / dated observation") |

## Check Catalogue (what the plan's checker must test)

### A. OPS-01
**A1 Record**
- A1.1 `.planning/workstreams/deployment/ROADMAP.md` has `- [x] **Phase 189.1.2:` (today: `[ ]`).
- A1.2 `189.1.2-*-VERIFICATION.md` exists with frontmatter `status: passed`. Record its `verified:` date.
- A1.3 19 SUMMARYs exist (`189.1.2-{01..19}-SUMMARY.md`).
- A1.4 `.planning/todos/completed/2026-10-11-migrate-to-supabase-publishable-keys-after-streams-merge.md` exists and the `pending/` copy is gone (189.1.2-16 moves it).

**A2 Dated hosted observation** (success criterion 1: "staging observed (dated) serving on the publishable key with the legacy keys disabled")
- A2.1 `evidence/189.1.2-15-disable-legacy.md` contains `LEGACY_ANON_STATUS_AFTER=401`, plus a date line. Extract the observation date for STATE.md.
- A2.2 `evidence/189.1.2-14-switch-keys.md` contains `TRIGGER_DELETE_STATUS=200`. 189.1.2-15's truth also includes "the smoke green afterwards". Grep for its smoke marker, or let the verifier read it.
- A2.3 `evidence/189.1.2-16-closing-gates.md` contains `TRACE_FUT_02=complete`. `evidence/189.1.2-16-closing-e2e.md` contains `E2E_GATE=green`.
- A2.4 `infra/envs/staging/supabase/terraform.tfvars` contains `legacy_api_keys_enabled = false`.

**A3 Tree (on this branch, after the merge)**
- A3.1 `git grep -l PUBLIC_SUPABASE_ANON_KEY -- apps/frontend/src` is empty (189.1.2-16: "the retired public name is nowhere under the frontend's sources").
- A3.2 `.env.example` assigns no retired name: `node scripts/assert-env-names-current.mjs .env.example` exits 0. The script exists.
- A3.3 `git grep -l PUBLIC_SUPABASE_PUBLISHABLE_KEY -- apps/frontend/src/lib/supabase` is non-empty.
- A3.4 Migration `apps/supabase/supabase/migrations/00006_*.sql` exists.
- A3.5 No committed secret literal: `git grep -nE 'sb_secret_[A-Za-z0-9_-]{10,}' -- ':!.planning'` is empty. Today it is empty except for the obvious `sb_secret_stubvaluedonotprint` test stubs in `infra/scripts/probe-hosted.test.ts`. Those match the pattern, so either honour 189.1.2-16's own classification or exclude `*stub*`. The planner must pick the exact regex 189.1.2-16 uses so the two checks agree.
- A3.6 Supporting signal, not a hard gate: the count of files naming `SUPABASE_SERVICE_ROLE_KEY` outside `.planning` matches the residue 189.1.2-16 classified. Report the number and leave classification to 189.1.2-16.

### B. OPS-02
**B1 Record**
- B1.1 `.planning/ROADMAP.md` has `- [x] **Phase 178:` and `- [x] **Phase 179:` (today: `[ ]` at 2225/2226).
- B1.2 Progress-table rows for 178 and 179 show Complete with a date (today: "In Progress | -").
- B1.3 `178-VERIFICATION.md` and `179-VERIFICATION.md` frontmatter `status: passed` (today both `human_needed`). Record the `verified:` date and, if present, `operator_acceptance.accepted_at`.

**B2 Root STATE**
- B2.1 `.planning/STATE.md` no longer lists 178/179 as open (today: "177.1, 178 and 179 remain open"). Report this as information. The roadmap criterion names only ROADMAP.md, but a stale STATE contradicts "the record matches the tree".

**B3 Delivered code (content checks, not SHAs)**
- B3.1 The artefacts listed in § Current State B exist (file-existence list).
- B3.2 The legacy symbols grep returns 0 outside `.planning` / `tests/e2e-runs`.
- B3.3 `find apps/frontend/src/routes -ipath '*preregister*'` is empty.
- B3.4 `node scripts/assert-e2e-coverage-tags.mjs` exits 0 (179's E2E-01/02 proof; reads specs only, no stack).
- B3.5 `scripts/assert-no-preregister.mjs` exists, or a recorded decision explains its removal. **Fails today.**

### C. Criterion 3 (cross-check of this milestone's citations)
- C1 Every todo cited in `contestant-production/REQUIREMENTS.md` resolves under `.planning/todos/pending/`, or is explicitly a closed note. Today all resolve except `2026-10-21-179-identity-lookup-pages-every-auth-user.md`, which is in `completed/`. PERF-02 cites it deliberately as "noted when … was closed", so classify it as an intended reference to a closed item.
- C2 No requirement cites a v2.16/v2.17 *phase* still open. Only OPS-01 (189.1.2) and OPS-02 (178/179) cite phases, so C2 reduces to A1 + B1.

## Common Pitfalls

### Pitfall 1: Checking the tree before 189.1.2's code reaches this branch
**What goes wrong:** A1/A2 pass because the deployment workstream's planning record was synced, while A3 fails because the code commits are on another branch.
**How to avoid:** The plan's first task records `git log -1` of HEAD and of the deployment execution branch, and `git rev-list --count HEAD..<branch>`. If the count is non-zero, report "merge needed" as the blocker. Never merge from this phase (constraint: no branch switching). Merging is the operator's or v2.16/v2.17 session's call.

### Pitfall 2: Mistaking `human_needed` for "verified"
**What goes wrong:** The 178/179 reports say "the goal is achieved in the codebase", which reads like a pass.
**How to avoid:** Gate on the frontmatter `status:` value only. The criterion says "a passed verification on record".

### Pitfall 3: Planning a full E2E run to "close" a records-only phase
**What goes wrong:** An 18-42 minute run on a tree this phase didn't change. It also restarts the shared stack, interrupting phases 197-200 running in parallel in wave A (CLAUDE.md: the wrapper restarts the shared stack at its end).
**How to avoid:** Cite the closing full runs that judge the tree: 189.1.2-16 `E2E_GATE=green`, and 178/179's final runs re-read by their verifiers. See Q3 if the operator wants a fresh run.

### Pitfall 4: Silently accepting drift in 179's delivered code
`assert-no-preregister.mjs` is missing. Either it was retired on purpose (find the commit or decision once the clone is unshallowed: `git fetch --unshallow` then `git log --diff-filter=D -- scripts/assert-no-preregister.mjs`), or it was lost in a restack. Report it to the v2.16 session as part of the OPS-02 blocker. Don't restore it here: that is code under `scripts/`, outside this phase's write scope.

### Pitfall 5: Reading hosted state or secrets
Never `curl` staging with keys or read `.env` / SSM. The dated evidence files are the source, and the phase has no operator.

### Pitfall 6: Writing STATE.md while blocked as if progressing
A blocked run should update only Phase 196's own position/blocker lines. Do not tick OPS-01/02 or mark the phase complete. The existing STATE.md Blockers line ("Phase 196 waits on v2.17 Phase 189.1.2") should gain the OPS-02 blocker too. That second blocker is not recorded today.

## Code Examples

Checker skeleton (illustrative, bash, read-only):
```bash
#!/usr/bin/env bash
# Read-only prerequisite check for phase 196. Prints CHECK_<id>=pass|fail lines; exits 1 if any fail.
set -u
cd "$(git rev-parse --show-toplevel)"
fail=0
check() { local id=$1; shift; if "$@" >/dev/null 2>&1; then echo "CHECK_${id}=pass"; else echo "CHECK_${id}=fail"; fail=1; fi; }
D=.planning/workstreams/deployment
P=$D/phases/189.1.2-move-the-deployment-to-supabase-publishable-and-secret-keys
check A1_1 grep -q '^- \[x\] \*\*Phase 189\.1\.2:' $D/ROADMAP.md
check A1_2 sh -c "ls $P/189.1.2-VERIFICATION.md && grep -q '^status: passed' $P/189.1.2-VERIFICATION.md"
check A2_1 grep -q 'LEGACY_ANON_STATUS_AFTER=401' $P/evidence/189.1.2-15-disable-legacy.md
check A2_4 grep -q 'legacy_api_keys_enabled *= *false' infra/envs/staging/supabase/terraform.tfvars
check A3_1 sh -c '! git grep -q PUBLIC_SUPABASE_ANON_KEY -- apps/frontend/src'
check B1_1 grep -q '^- \[x\] \*\*Phase 178:' .planning/ROADMAP.md
check B1_2 grep -q '^- \[x\] \*\*Phase 179:' .planning/ROADMAP.md
check B1_3a grep -q '^status: passed' .planning/phases/178-sign-in-email-code-registration/178-VERIFICATION.md
check B1_3b grep -q '^status: passed' .planning/phases/179-identity-provider-registration-coverage-close/179-VERIFICATION.md
check B3_4 node scripts/assert-e2e-coverage-tags.mjs
check B3_5 test -f scripts/assert-no-preregister.mjs
echo "HEAD=$(git rev-parse HEAD) DATE=$(date -u +%FT%TZ)"
exit $fail
```
A negative control is cheap and satisfies the standing rule that "a guard counts once seen failing". Today the script fails on A1_1, A1_2, A2_*, A3_1, B1_*, B3_5 and passes B3_4. Capture that run as the red control in the evidence file.

## State of the Art

| Old Approach | Current Approach | When Changed | Impact |
|--------------|------------------|--------------|--------|
| Supabase JWT `anon` / `service_role` keys | `sb_publishable_…` / `sb_secret_…` API keys; legacy keys disabled per project | Supabase: legacy deletion "by the end of 2026" (docs), "early 2027" (staging dashboard 2026-11-11) | Staging and every hosted instance (incl. `nuorten-2027`) must be moved before then. `[CITED: 189.1.2-CONTEXT/RESEARCH, which cite Supabase docs]` |

## Assumptions Log

| # | Claim | Section | Risk if Wrong |
|---|-------|---------|---------------|
| A1 | 189.1.2's evidence markers will be as its plans declare | Pattern 1, Catalogue A | The checker reports false "fail". Mitigation: the verifier reads the file, and the planner keeps marker checks tolerant |
| A2 | The v2.16 session will close 178/179 with `status: passed` (177 precedent), not some other form such as `human_needed` plus a separate acceptance note | Pattern 2, B1.3 | The B1.3 check needs to accept the alternative form. Ask the operator (Q1) |
| A3 | Phase 196 needs no full E2E run of its own | Validation | The operator may want one per the 2026-11-09 ruling. Q3 |
| A4 | `assert-no-preregister.mjs` removal was not recorded anywhere | Pitfall 4 | Only `.planning/**/*.md` was searched. Commit history is unreachable in the shallow clone |

## Open Questions (RESOLVED)

1. **What counts as "a passed verification" for 178/179?**
   - Known: both are `human_needed`. 177 became `passed` via `operator_acceptance`. 178's human items are largely routed to todos, 4 of them to this milestone.
   - Unclear: will the operator accept 178's 11 items wholesale, including truth 7 (password managers, routed to an unmapped todo), or require a re-verification?
   - Recommendation: the check accepts `status: passed` only. The blocker report hands the v2.16 session the table in § Current State B, so it can write the acceptance in one sitting.
   - RESOLVED: DISC-1 (196-01-PLAN). Only frontmatter `status: passed` counts; whether the operator accepts wholesale or re-verifies is the v2.16 session's choice, and Phase 196 needs no answer from the operator to proceed.
2. **Do the 178-tagged todos violate criterion 3?** Recommendation: no. They are this milestone's requirements by design. The verifier should state this explicitly so it isn't re-litigated.
   - RESOLVED: DISC-2 (196-01-PLAN). C1 allow-lists the closed note; Task 3 records the DISC-2 line in STATE.md.
3. **Does Phase 196 owe a closing full-suite E2E run?** It is exempt from the PERF-05 close gate, and it changes no code. Recommendation: none. Record the full runs it relies on (189.1.2-16, 178-24-final, 179 review-fix-final). Confirm with the operator if the planner prefers certainty.
   - RESOLVED: DISC-3 (196-01-PLAN, orchestrator decision after plan check; overrides the recommendation above). On the PASS path only, Task 3 makes one complete full-suite run on this branch (`openvaa-stack-up`, then `tests/scripts/e2e-run.sh --run-dir tests/e2e-runs/196-full --no-db-reset --no-watch`), green and non-void, before ticking; void runs are re-run. On the BLOCKED path no run is made. It does not wait for the PERF-05 close gate (196 is exempt per STATE.md).
4. **Does OPS-01 cover the `nuorten-2027` hosted project?** No. 189.1.2 moves staging only. The downstream's impact report (`deploy-nuortenvaalikone/.planning/workstreams/nuorten-2027/quick/261128-e1f-…/261128-e1f-IMPACT.md` § (c)) says Phase 195 must not go live on legacy keys alone. Recommendation: Phase 196 records OPS-01 as staging-scoped and notes the instance's own key move as belonging to the downstream (Phases 193/195) and Phase 210's pre-launch checks. Don't widen OPS-01.
   - RESOLVED: DISC-4 (196-01-PLAN).
5. **Single plan or one per requirement?** Recommendation: single plan. Both preconditions are owned elsewhere. The phase can only close when both hold, and one checker re-run covers both.
   - RESOLVED: DISC-5 (196-01-PLAN).

## Environment Availability

| Dependency | Required By | Available | Version | Fallback |
|------------|------------|-----------|---------|----------|
| git (shallow clone) | all checks | ✓ | — | `git fetch --unshallow` only for Pitfall 4 archaeology (network; not a branch switch) |
| node | `assert-*` scripts | ✓ | 24 | — |
| gsd-sdk | roadmap queries, commit | ✓ | installed | plain grep |
| Docker / Supabase | — | not needed | — | — |
| AWS / Terraform / operator | — | not needed (by design) | — | dated evidence files |

## Validation Architecture

### Test Framework
| Property | Value |
|----------|-------|
| Framework | Read-only bash checker (`196-check.sh`) printing `CHECK_<id>=pass\|fail`, exit 1 on any fail |
| Config file | none |
| Quick run command | `bash .planning/workstreams/contestant-production/phases/196-prerequisites-verified/196-check.sh` |
| Full suite command | same (runs in under 10 s; no stack) |

### Phase Requirements → Test Map
| Req ID | Behavior | Test Type | Automated Command | File Exists? |
|--------|----------|-----------|-------------------|-------------|
| OPS-01 | 189.1.2 ticked, VERIFICATION passed, 19 SUMMARYs, todo completed | record check | `196-check.sh` A1.* | ❌ Wave 0 |
| OPS-01 | Staging observed on publishable key, legacy 401, dated | evidence-marker check | `196-check.sh` A2.* | ❌ Wave 0 |
| OPS-01 | Tree on new names; no retired public name in frontend; 00006 present; no secret literal | tree check | `196-check.sh` A3.*, `node scripts/assert-env-names-current.mjs .env.example` | ❌ (guard arrives with 189.1.2-07) |
| OPS-02 | 178/179 `[x]`, progress rows Complete, VERIFICATION `status: passed` | record check | `196-check.sh` B1.* | ❌ Wave 0 |
| OPS-02 | Tree holds their delivered code | content check | `196-check.sh` B3.*, `node scripts/assert-e2e-coverage-tags.mjs` | partly (coverage-tags ✓) |
| Crit. 3 | STATE.md records both with dates and sources; no cited v2.16/v2.17 phase open | record check + verifier read | `196-check.sh` C.* plus grep of STATE.md for both dates | ❌ |

**Negative control:** today's run is red on A1-A3, B1 and B3.5 (expected). Keep that output in `evidence/196-01-check.md` as the control. The close is a later green run of the same script.

**E2E:** none in this phase (no code, spec, fixture or route change; exempt from the PERF-05 close gate). The tree's E2E state is attested by the closing full runs the upstream phases record. A2.3 checks 189.1.2-16 `E2E_GATE=green`.

### Sampling Rate
- Per task commit: run the checker.
- Phase gate: the checker all-pass, then `/gsd:verify-work`.

### Wave 0 Gaps
- [ ] `196-check.sh` (the checker), with its red control captured today.
- [ ] `evidence/196-01-check.md` format: verbatim output, HEAD, UTC date, and the owning session per failing line.

## Security Domain

| ASVS Category | Applies | Standard Control |
|---------------|---------|-----------------|
| V2/V3/V4 | no | records-only phase |
| V5 Input Validation | no | — |
| V6 Cryptography / secrets (V6.4) | yes, indirectly | never read `.env` or hosted keys. Check that no `sb_secret_` literal is committed (A3.5). Print no key values |

| Pattern | STRIDE | Mitigation |
|---------|--------|------------|
| Key value leaked into evidence or logs | Information disclosure | Checker greps names and markers only. Evidence files are copied from 189.1.2's own (already value-free by its prohibitions) |
| Legacy keys left enabled on a hosted project | Elevation (long-lived JWT secrets) | A2.1/A2.4 gate on staging. The instance's own project is noted for downstream/Phase 210 (Q4) |

## Sources

### Primary (HIGH confidence; read in this session)
- `.planning/workstreams/contestant-production/{ROADMAP,REQUIREMENTS,STATE}.md`
- `.planning/workstreams/deployment/ROADMAP.md` (lines 86, 972-1030), `STATE.md`, `phases/189.1.2-*/189.1.2-CONTEXT.md`, `-07-PLAN.md`, `-12..16,19-PLAN.md` frontmatter
- `.planning/ROADMAP.md` (lines 2140-2228), `.planning/STATE.md` frontmatter and Current Position
- `.planning/phases/178-*/178-{VERIFICATION,UAT}.md`, `.planning/phases/179-*/179-{VERIFICATION,UAT}.md`, `.planning/phases/177-*/177-VERIFICATION.md` (operator_acceptance precedent)
- Tree greps and `ls` on HEAD `a155d6fc6`; `git rev-list`/`ls-remote` after `git fetch`
- `/home/user/deploy-nuortenvaalikone/.planning/workstreams/nuorten-2027/quick/261128-e1f-upstream-resync-and-impact-report/261128-e1f-IMPACT.md` § (c)

### Secondary
- Supabase retirement dates as cited inside `189.1.2-CONTEXT.md` / RESEARCH (not re-fetched here)

## Metadata

**Confidence breakdown:**
- Current state: HIGH. Read directly.
- Check catalogue: HIGH for record and tree checks. MEDIUM for the exact evidence markers (planned, not yet written).
- Closure form for 178/179: MEDIUM. Precedent-based (Q1).

**Research date:** 2026-11-28
**Valid until:** until 189.1.2 begins executing or the v2.16 session touches 178/179. Re-run the checker rather than trusting this snapshot.
