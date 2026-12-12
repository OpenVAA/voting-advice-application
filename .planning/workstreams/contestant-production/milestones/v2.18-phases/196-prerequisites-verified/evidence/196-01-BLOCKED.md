GATE=blocked
RUN=2026-11-28T17:34:42Z
HEAD=e51050421b00f4fe4cf066c2a3de5791eb7752ed

Phase 196 is not closed; OPS-01 and OPS-02 stay pending; this phase edits no root or `deployment` record and performs no acceptance (per the ROADMAP Operator line).

# Phase 196 — BLOCKED record

Source: the last `## Run` section of `evidence/196-01-check.md` (`CHECKS_TOTAL=33 CHECKS_FAILED=28`). One row per failing check.

Owning sessions, spelled out:
- **deployment** = the `deployment` workstream session, v2.17 Phase 189.1.2
- **v2.16** = the v2.16 session, root `.planning/`

| Check ID | What is missing | Owning session | What clears it |
|----------|-----------------|----------------|----------------|
| A1_1 | Phase 189.1.2 unticked in `.planning/workstreams/deployment/ROADMAP.md` | deployment | 189.1.2 executed through its plans and operator sittings 12 to 15 and 19, its VERIFICATION `status: passed`, line 86 ticked, the markers listed in the plan's interfaces block written |
| A1_2 | `189.1.2-VERIFICATION.md` missing | deployment | same as A1_1 |
| A1_3 | no 189.1.2 SUMMARY (first plan without one: `189.1.2-01-PLAN.md`, 0/19) | deployment | same as A1_1 |
| A1_4 | publishable-keys todo still in `.planning/todos/pending/` | deployment | same as A1_1 (189.1.2-16 moves the todo to `completed/`) |
| A2_1a | evidence `189.1.2-15-disable-legacy.md` missing (`LEGACY_ANON_STATUS_AFTER=401`) | deployment | same as A1_1 |
| A2_1b | same file missing (`SITTING_B=complete`) | deployment | same as A1_1 |
| A2_1c | same file missing (`STAGING_ON_NEW_KEYS_WITH_LEGACY_DISABLED=observed`, `PUBLIC_READ_AFTER=200/206`) | deployment | same as A1_1 |
| A2_1d | observation date unresolved (no commit adding the observation line) | deployment | same as A1_1 |
| A2_2a | evidence `189.1.2-14-switch-keys.md` missing (`TRIGGER_DELETE_STATUS=200`) | deployment | same as A1_1 |
| A2_2b | evidence `189.1.2-13-deploy.md` missing (`RUN_CONCLUSION=success`) | deployment | same as A1_1 |
| A2_2c | same file missing (`SERVED_KEY_SHAPE_AFTER=sb_publishable`) | deployment | same as A1_1 |
| A2_3a | evidence `189.1.2-16-closing-gates.md` missing (`TRACE_FUT_02=complete`) | deployment | same as A1_1 |
| A2_3b | evidence `189.1.2-16-closing-e2e.md` missing (`E2E_GATE=green`) | deployment | same as A1_1 |
| A2_3c | evidence `189.1.2-16-closing-gates.md` missing (`RESIDUE_UNCLASSIFIED=none`) | deployment | same as A1_1 |
| A2_4 | `infra/envs/staging/supabase/terraform.tfvars` has no `legacy_api_keys_enabled = false` | deployment | same as A1_1 |
| A2_5 | evidence `189.1.2-19-ci-evidence.md` missing (`CI_RUN_ID=<digits>`) | deployment | same as A1_1 |
| A3_1 | `PUBLIC_SUPABASE_ANON_KEY` still named in 20 files under `apps/frontend/src` | deployment | the 189.1.2 code reaching this branch |
| A3_2 | `scripts/assert-env-names-current.mjs` missing | deployment | the 189.1.2 code reaching this branch |
| A3_3 | `PUBLIC_SUPABASE_PUBLISHABLE_KEY` named nowhere under `apps/frontend/src` | deployment | the 189.1.2 code reaching this branch |
| A3_4 | migration `00006_*.sql` missing | deployment | the 189.1.2 code reaching this branch |
| A3_5 | secret-shaped literal in `infra/scripts/probe-hosted.test.ts` (path only) | deployment | the 189.1.2 code reaching this branch (189.1.2-04 rebuilds the stubs by concatenation) |
| B1_1 | Phase 178 unticked in `.planning/ROADMAP.md` | v2.16 | the v2.16 session closes 178 and 179 as 177 was closed: operator acceptance of the human items recorded as an `operator_acceptance:` block, frontmatter `status: passed`, checklist lines 2225/2226 `[x]`, progress rows `Complete` with a date |
| B1_2 | Phase 179 unticked in `.planning/ROADMAP.md` | v2.16 | same as B1_1 |
| B1_3a | progress row 178 reads `In Progress` | v2.16 | same as B1_1 |
| B1_3b | progress row 179 reads `In Progress` | v2.16 | same as B1_1 |
| B1_4 | `178-VERIFICATION.md` frontmatter `status: human_needed` | v2.16 | same as B1_1 |
| B1_5 | `179-VERIFICATION.md` frontmatter `status: human_needed` | v2.16 | same as B1_1 |
| B3_5 | `scripts/assert-no-preregister.mjs` missing and no `REG14_GUARD_RETIRED=` line in `179-VERIFICATION.md` | v2.16 | the v2.16 session either restores `scripts/assert-no-preregister.mjs` into `lint:check`, or records the deliberate retirement as a line starting `REG14_GUARD_RETIRED=<date> <reason>` in `179-VERIFICATION.md` (REG-14's truth still holds today: no preregister route, no source hit; only its guard is gone) |

Merge note: the last run printed `FACT_DEPLOY_BRANCH_AHEAD=0` and A1_1 fails, so no operator merge is needed yet. Once 189.1.2 is executed on its own branch, A1 can pass while A3 still fails here; then the operator merges or rebases the 189.1.2 execution branch into the branch named by the run's `FACT_BRANCH=` line (this phase never merges).

## Hand-off to the v2.16 session

Closing 178 and 179 follows the 177 precedent: `.planning/phases/177-define-nominations/177-VERIFICATION.md` lines 55-62 (an `operator_acceptance:` block with `accepted_by`, `accepted_at`, `statement`, `note` and per-item decisions; frontmatter `status: passed`). The last run reported `INFO_B_ACCEPTANCE_178=absent` and `INFO_B_ACCEPTANCE_179=absent`.

Where 178's 11 pending UAT items already live (from 196-RESEARCH § Current State B), so acceptance can be written in one sitting:

| 178-UAT item | Pending todo | v2.18 requirement |
|---|---|---|
| 1 Password managers | `2026-10-16-178-entry-screens-with-two-browsers-and-one-password-manager.md` | none (not mapped) |
| 2 Browser-suggested passwords | `2026-10-16-178-browser-suggested-passwords-against-the-rule-list.md` | A11Y-13 (Phase 206) |
| 3 Keyboard + screen reader | `2026-10-16-178-the-entry-flow-by-keyboard-and-with-a-screen-reader.md` | A11Y-08 (206) |
| 4 Strings at 320 px | `2026-10-16-178-entry-flow-strings-at-320-px-in-six-locales.md` | I18N-11 (206) |
| 5 Control edge 3:1 | `2026-10-16-178-control-edge-contrast-on-the-shaded-page.md` | A11Y-09 (200) |
| 6 65 s against 60 s | `2026-10-16-178-sixty-five-seconds-against-the-servers-sixty.md` | none |
| 7 U-30 confirm page | built by 179.1 (a confirm step before a mailed link signs in; `/auth/confirm`) | — |
| 8 Rendered details, 9 passwordless gate/token | no dedicated todo found | — |
| 10 Hosted dashboard auth settings | superseded by v2.17's Terraform `hosted-settings.json` + `assert:hosted-settings-parity` | — |
| 11 Native-speaker review | `2026-11-11-179-1-da-sv-strings-native-reader.md`, `2026-11-10-179-1-fr-lb-strings-native-reader.md` | I18N-10 (206, sv part) |

179's human items are rendering and native-speaker items only (6/6 must-haves verified 2026-10-22).

`INFO_B2_1=stale`: root `.planning/STATE.md` still says 177.1, 178 and 179 remain open; it should be updated when they close.

Side note, not an OPS-02 item: 177.1 is `[x]` in the root checklist but `In Progress` in the progress table (line 2157).

## Hand-off to the deployment session

The checker reads these markers (whole lines, anchored), all under `.planning/workstreams/deployment/phases/189.1.2-move-the-deployment-to-supabase-publishable-and-secret-keys/` (`$P`, evidence in `$P/evidence/`):

- A1_1: `.planning/workstreams/deployment/ROADMAP.md` line `- [x] **Phase 189.1.2:`
- A1_2: `$P/189.1.2-VERIFICATION.md` frontmatter `status: passed` (its `verified:` value is recorded as the OPS-01 date)
- A1_3: a `-SUMMARY.md` for every `189.1.2-NN-PLAN.md`
- A1_4: `.planning/todos/completed/2026-10-11-migrate-to-supabase-publishable-keys-after-streams-merge.md` (and not in `pending/`)
- A2_1a-c: `evidence/189.1.2-15-disable-legacy.md`: `LEGACY_ANON_STATUS_AFTER=401`, `SITTING_B=complete` (no `SITTING_B=rolled-back`), `STAGING_ON_NEW_KEYS_WITH_LEGACY_DISABLED=observed`, `PUBLIC_READ_AFTER=200` or `=206`
- A2_1d: the observation date is the committer date of the commit that adds `STAGING_ON_NEW_KEYS_WITH_LEGACY_DISABLED=observed` to that file
- A2_2a: `evidence/189.1.2-14-switch-keys.md`: `TRIGGER_DELETE_STATUS=200`
- A2_2b-c: `evidence/189.1.2-13-deploy.md`: `RUN_CONCLUSION=success`, `SERVED_KEY_SHAPE_AFTER=sb_publishable`
- A2_3a/c: `evidence/189.1.2-16-closing-gates.md`: `TRACE_FUT_02=complete`, `RESIDUE_UNCLASSIFIED=none`
- A2_3b: `evidence/189.1.2-16-closing-e2e.md`: `E2E_GATE=green` (with `E2E_FULL_RUN=` and `E2E_PASSED=`, the baseline of this phase's closing run)
- A2_4: `infra/envs/staging/supabase/terraform.tfvars`: `legacy_api_keys_enabled = false`
- A2_5: `evidence/189.1.2-19-ci-evidence.md`: `CI_RUN_ID=<digits>`
- A3_1-5 (on this branch's tree): no `PUBLIC_SUPABASE_ANON_KEY` under `apps/frontend/src`; `node scripts/assert-env-names-current.mjs .env.example` exits 0; `PUBLIC_SUPABASE_PUBLISHABLE_KEY` named under `apps/frontend/src`; `apps/supabase/supabase/migrations/00006_*.sql` exists; no `sb_secret_` literal of 10+ characters outside `.planning`

Scope (DISC-4): OPS-01 is staging-scoped. The `nuorten-2027` hosted project's own key move is owned downstream (its Phases 193/195) and by Phase 210's pre-launch checks; it is not checked here.

## Re-run

```bash
bash .planning/workstreams/contestant-production/phases/196-prerequisites-verified/196-check.sh
```

The phase closes only on a later run printing `GATE=pass`, via Task 3 of this same plan (`196-01-PLAN.md`), which then makes the phase-end full-suite E2E run before ticking anything.
SUPERSEDED_BY=## Run (close) 2026-11-30 (GATE=pass, PHASE_E2E=green tests/e2e-runs/196-full)
