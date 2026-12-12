---
phase: 207-portrait-caching-and-election-scale-load
verified: 2026-12-10T19:20:00Z
status: passed
score: 16/16 must-haves verified
covered_files:
  - .planning/workstreams/contestant-production/phases/207-portrait-caching-and-election-scale-load/207-01-PLAN.md
  - .planning/workstreams/contestant-production/phases/207-portrait-caching-and-election-scale-load/207-01-SUMMARY.md
  - .planning/workstreams/contestant-production/phases/207-portrait-caching-and-election-scale-load/207-02-PLAN.md
  - .planning/workstreams/contestant-production/phases/207-portrait-caching-and-election-scale-load/207-02-SUMMARY.md
  - .planning/workstreams/contestant-production/phases/207-portrait-caching-and-election-scale-load/207-03-PLAN.md
  - .planning/workstreams/contestant-production/phases/207-portrait-caching-and-election-scale-load/207-03-SUMMARY.md
  - .planning/workstreams/contestant-production/phases/207-portrait-caching-and-election-scale-load/207-04-PLAN.md
  - .planning/workstreams/contestant-production/phases/207-portrait-caching-and-election-scale-load/207-04-SUMMARY.md
  - .planning/workstreams/contestant-production/phases/207-portrait-caching-and-election-scale-load/207-05-PLAN.md
  - .planning/workstreams/contestant-production/phases/207-portrait-caching-and-election-scale-load/207-05-SUMMARY.md
  - .planning/workstreams/contestant-production/phases/207-portrait-caching-and-election-scale-load/207-06-PLAN.md
  - .planning/workstreams/contestant-production/phases/207-portrait-caching-and-election-scale-load/207-06-SUMMARY.md
  - .planning/workstreams/contestant-production/phases/207-portrait-caching-and-election-scale-load/207-07-PLAN.md
  - .planning/workstreams/contestant-production/phases/207-portrait-caching-and-election-scale-load/207-07-SUMMARY.md
  - .planning/workstreams/contestant-production/phases/207-portrait-caching-and-election-scale-load/207-08-PLAN.md
  - .planning/workstreams/contestant-production/phases/207-portrait-caching-and-election-scale-load/207-08-SUMMARY.md
  - .planning/workstreams/contestant-production/phases/207-portrait-caching-and-election-scale-load/207-09-PLAN.md
  - .planning/workstreams/contestant-production/phases/207-portrait-caching-and-election-scale-load/207-09-SUMMARY.md
  - .planning/workstreams/contestant-production/phases/207-portrait-caching-and-election-scale-load/207-10-PLAN.md
  - .planning/workstreams/contestant-production/phases/207-portrait-caching-and-election-scale-load/207-10-SUMMARY.md
  - .planning/workstreams/contestant-production/phases/207-portrait-caching-and-election-scale-load/207-11-PLAN.md
  - .planning/workstreams/contestant-production/phases/207-portrait-caching-and-election-scale-load/207-11-SUMMARY.md
  - .planning/workstreams/contestant-production/phases/207-portrait-caching-and-election-scale-load/207-12-PLAN.md
  - .planning/workstreams/contestant-production/phases/207-portrait-caching-and-election-scale-load/207-12-SUMMARY.md
  - .planning/workstreams/contestant-production/phases/207-portrait-caching-and-election-scale-load/207-13-PLAN.md
  - .planning/workstreams/contestant-production/phases/207-portrait-caching-and-election-scale-load/207-13-SUMMARY.md
  - .planning/workstreams/contestant-production/phases/207-portrait-caching-and-election-scale-load/207-14-PLAN.md
  - .planning/workstreams/contestant-production/phases/207-portrait-caching-and-election-scale-load/207-14-SUMMARY.md
  - .planning/workstreams/contestant-production/phases/207-portrait-caching-and-election-scale-load/207-15-PLAN.md
  - .planning/workstreams/contestant-production/phases/207-portrait-caching-and-election-scale-load/207-15-SUMMARY.md
  - apps/frontend/src/lib/api/adapters/supabase/utils/entityImageUpload.ts
  - apps/frontend/src/lib/api/adapters/supabase/utils/storageUrl.ts
  - apps/frontend/src/lib/components/avatar/Avatar.svelte
  - apps/frontend/src/lib/contestant/utils/answerAutosave.svelte.ts
  - apps/frontend/src/lib/contexts/contestant/entityUserDataState.svelte.ts
  - apps/frontend/vite.config.ts
  - apps/frontend/vite.ignoreUnchangedGenerated.ts
  - infra/envs/staging/supabase/terraform.tfvars
  - infra/scripts/load-check/README.md
  - infra/scripts/load-check/candidate-journey-shape.json
  - infra/scripts/load-check/candidate-journey.js
  - infra/scripts/load-check/candidate-load-check.sh
  - infra/scripts/load-check/figure.mjs
  - infra/scripts/load-check/measure-candidate-shape.mjs
  - packages/app-shared/src/data/schemas/storedImage.schema.ts
  - packages/dev-seed/src/cli/load-accounts.ts
  - packages/dev-seed/src/cli/teardown.ts
  - packages/dev-seed/src/loadAccounts.ts
  - tests/tests/specs/voter/voter-portrait-cache.spec.ts
covered_digest: "v4:sha256:dfc27fe6c3b77f259b482a738c950b85f06b2be63545f7585be18766b651885d"
behavior_unverified: 0
overrides_applied: 3
overrides:
  - must_have: "Phase 206 staging rows C.16 to C.19 walked (identity-provider panel, CI2 three classes, CI1 five variants, CI1 mis-press) - carried into phase 207 by the roadmap"
    reason: "Not walked on 2026-12-09 (unattended sitting). Carried-from rows, not one of the five success criteria and not part of PERF-04, LOAD-05 or LOAD-06. Routed to phase 210 (launch checks) by operator decision 207-15-A through the pending todos 2026-12-09-a11y-08-c16 to c19; nothing was observed, so nothing is called passed"
    accepted_by: "operator (decision 207-15-A)"
    accepted_at: "2026-12-10T00:00:00Z"
  - must_have: "Phase 202 served column walk (row C.20) with the election set visible to voters and sv re-fetched after the 60 s memo"
    reason: "The walk ran but its election-name half was unshown and sv answered once at 65 s. Carried-from row, not a success criterion. Routed to phase 210 by operator decision 207-15-A through todo 2026-12-09-c20-served-column-walk-name-fallback-unshown-and-sv-served-once; needs a staging write only the operator authorises"
    accepted_by: "operator (decision 207-15-A)"
    accepted_at: "2026-12-10T00:00:00Z"
  - must_have: "D-85 configuration record names the Supabase plan, compute size, PostgREST pool and pooler pool size and client limit (LOAD-05 recorded with the stack's configuration)"
    reason: "The Management API returns the five values unset (decision 207-09-A); only the dashboard shows them. ECS, autoscaling, auth limits, pooler mode, max rows and build SHA are recorded in both sessions. Routed to phase 210, before launch, for staging and the production project by operator decision 207-15-A through todo 2026-12-10-207-d85-dashboard-values"
    accepted_by: "operator (decision 207-15-A)"
    accepted_at: "2026-12-10T00:00:00Z"
re_verification:
  previous_status: human_needed
  previous_score: 6/6
  gaps_closed:
    - "WR-01 load-accounts teardown and verify-clean scoped to <prefix>NNNN@<domain>"
    - "WR-03 shape measuring script shipped beside the harness"
    - "WR-04 decision ids out of the dev-seed teardown comments"
    - "WR-05 autosave write with no bound entity fails explicitly"
    - "WR-06 silent session ends counted in journey_failed"
    - "WR-02 documented on the hosted-settings page; decision routed to phase 210"
  gaps_remaining: []
  regressions: []
---

# Phase 207: Portrait Caching and Election-Scale Load Verification Report

**Phase Goal:** The stack is known, by measurement on staging, to serve the launch-day candidate rush, and the results page does not refetch portraits.
**Verified:** 2026-12-10T19:20:00Z
**Status:** passed
**Re-verification:** Yes, after plan 207-15 (code-review gap closure, operator decision 207-15-A)

The five roadmap success criteria are met and the phase goal is achieved. The first verification (2026-12-10T07:30Z, commit `04bc9919e`) returned `human_needed` for three items nobody had observed. Operator decision 207-15-A accepts all three as routed to phase 210; they are recorded under `overrides:` and do not block PERF-04, LOAD-05 or LOAD-06. Plan 207-15 then fixed WR-01, WR-03, WR-04, WR-05 and WR-06 and documented WR-02; I checked each against the code, not the SUMMARY.

## Re-verification

### What changed since the first verdict

Plan 207-15 landed 12 commits (`fefc0d1e6` to `88417947f`, closed by `9f657fcee`). Phase-end full run `tests/e2e-runs/207-final-full-5`: `head` reads `142a5c41054a352730bc4ec31cc4d9bb6160c8db`, `summary.json` `counts` 1018 total, 1018 passed, 0 failed, 0 flaky, 0 skipped, 0 did not run, wrapper exit 0, no void marker. `git diff --quiet 142a5c410 HEAD -- . ':!.planning' ':!apps/docs' ':!infra/scripts/load-check/measure-candidate-shape.mjs'` exits 0, so the green tree is the served tree (the one excluded file is the comment-only `88417947f`, an infra script the frontend does not serve). I did not re-run E2E.

### Plan 207-15 must-haves against the code

| # | Truth | Status | Evidence |
|---|-------|--------|----------|
| 7 | WR-01: teardown and verify-clean touch only `<prefix><4+ digits>@<domain>` (case-insensitive) and refuse to run without `--email-domain`; another domain is untouched | VERIFIED | `loadAccounts.ts` `loadAccountAddressPattern` builds `^<prefix>\d{4,}@<domain>$`, lower-cased and regex-escaped; `runTeardown` and `runVerifyClean` call `assertEmailDomain(domain)` before any listing and filter through `loadAccountUsers`. `cli/load-accounts.ts:178` refuses `teardown` and `verify-clean` without `--email-domain`. `loadAccounts.test.ts` "keeps a user under the prefix at another domain, and one with more than digits after the prefix" and "reads the prefix and the domain literally, not as patterns" pass (dev-seed `loadAccounts` + CLI tests: 58 passed in my run) |
| 8 | WR-03: the measuring script lives at `infra/scripts/load-check/measure-candidate-shape.mjs`, names no `.planning` path; the shape's `method` and the README point at it | VERIFIED | File exists; `grep -n '\.planning\|evidence/'` over it and `candidate-journey-shape.json` finds nothing; shape `method` is `infra/scripts/load-check/measure-candidate-shape.mjs, warm walk`; README lists the script and a "Re-measuring the shape" section (line 269 command) |
| 9 | WR-04: no decision id in a comment under dev-seed `teardown.ts`; no phase comment carries a `D-NN`, plan number or `.planning` reference | VERIFIED | `grep -n 'D-[0-9]\+' packages/dev-seed/src/cli/teardown.ts` empty; `yarn assert:comment-hygiene` reports 0 violations over 2850 files |
| 10 | WR-05: an autosave write with no bound target fails explicitly (`failed`, onFailed told) and writes to no entity; no fallback to the loaded entity's saver | VERIFIED | `answerAutosave.svelte.ts:86-88`: `const save = targets.get(questionId); if (!save) throw new Error('Autosave of question ... has no entity bound to it')` inside the attempt; `targets.set(..., userData.answerSaver())` only at staging (lines 118, 125). Test "fails a write that has no entity bound to it, and writes it to no entity, not even the loaded one" passes (frontend contestant-utils, Vite plugin and supabase-utils: 35 files, 612 passed) |
| 11 | WR-06: a session ending on a 200 without a readable version, or a protected `__data.json` answering a redirect, adds to `journey_failed`, whose per-step `count<1` threshold `figure.mjs` enforces and prints | VERIFIED | `candidate-journey.js:209` Counter, `:246` threshold `journey_failed{step:i}: count<1`; `figure.mjs:184` reads it (absent = 0), fails the step and prints `journey_failed=<n>` after `save_changed`. `candidate-load-check.sh --self-test` `cases=36 failed=0` (includes `step-line-counts-failed-journeys`); `load-check.test.ts` + `hosted-settings-reference.test.ts` 88 passed |
| 12 | WR-02: the hosted-settings page says a deleted or replaced portrait stays served up to its lifetime unless the CDN invalidates on delete; decision routed to phase 210 by a pending todo | VERIFIED | Hosted-settings page "Storage image transformations" item states exactly that, with the Smart CDN caveat; `.planning/todos/pending/2026-12-10-207-portrait-cache-lifetime-on-delete.md` exists, `severity: major`. No code change by design (decision 207-15-A) |
| 13 | The three human items are routed to phase 210 by pending todos, recorded as an addendum; the disposition reads WR-01,03,04,05,06 fixed, WR-02 and IN-01 to IN-10 deferred | VERIFIED | Seven pending todos exist (c16 to c19, c20, `207-d85-dashboard-values`, `207-portrait-cache-lifetime-on-delete`). `207-REVIEW-DISPOSITION.md`: `fixed: 5`, `deferred: 11`, `open: 0`, `total: 16`, matching the ids |

### Accepted-and-routed items (overrides)

Applied by explicit operator acceptance (decision 207-15-A, `207-OPERATOR-DECISIONS.md` line 254). None was observed; each is `PASSED (override)` as a deferral with explicit tracking, not a pass of the underlying check.

| # | Item | Status | Evidence |
|---|------|--------|----------|
| 14 | C.16 to C.19 (phase 206 staging walks, carried by the roadmap) | PASSED (override) | Override: not walked, routed to phase 210 by todos `2026-12-09-a11y-08-c16` to `c19`, accepted by operator (207-15-A) on 2026-12-10. REQUIREMENTS.md keeps A11Y-08 "Complete (C.16-C.19 ... not walked there ...)" |
| 15 | C.20 (phase 202 served column walk) | PASSED (override) | Override: name half unshown, sv served once; routed to phase 210 by todo `2026-12-09-c20-...`, accepted by operator (207-15-A) |
| 16 | D-85 five Supabase values (plan, compute, PostgREST pool, pooler pool size, client limit) | PASSED (override) | Override: Management API returns them unset; routed to phase 210 before launch for staging and production by todo `2026-12-10-207-d85-dashboard-values.md`, accepted by operator (207-15-A) |

Note on the mechanism: `verification-overrides.md` says overrides do not suppress `human_needed` items. These three are not success criteria of this phase (C.16 to C.20 are roadmap "Carried from" rows; the Supabase values are the one gap in SC3's configuration record), and the operator took them out of phase 207's scope by an explicit, recorded decision, which is the "deferred to a later phase with explicit tracking" case the overrides mechanism lists. A reader who holds that overrides may not clear human items should read this status as `human_needed` with all three items accepted by the operator.

## Goal Achievement

### Observable Truths (first verification, re-checked)

| # | Truth | Status | Evidence |
|---|-------|--------|----------|
| 1 | SC1: portrait caching written and proven locally before any apply; candidate load scripts written and dry-run locally | VERIFIED | `parseStoredImage` fills `formats.thumbnail` (and `urlDark`) with `/storage/v1/render/image/public/...?width=100&height=100&resize=cover`; `url` stays the original (`storageUrl.ts`). `uploadEntityImage` and dev-seed upload with `STORED_IMAGE_CACHE_CONTROL = '31536000, immutable'` to a `crypto.randomUUID()` path. `Avatar.svelte` falls back from thumbnail to original once, then initials. `voter-portrait-cache.spec.ts` (CDP, hard assertions, no route, fresh context) wired as a project in `tests/playwright.config.ts` and listed in `PERM_CHAIN_ANCHOR`. `candidate-journey.js` (469 lines), `candidate-load-check.sh`, `common.sh`, `figure.mjs`, `load` / `load-served` dev-seed templates, `load-accounts` CLI exist. I re-ran the unit files (storageUrl, entityImageUpload, avatar, answerAutosave x2, entityUserDataState: 6 files, 144 passed), `candidate-load-check.sh --self-test` (`cases=35 failed=0`) and `load-check.test.ts` plus `hosted-settings-reference.test.ts` (87 passed) |
| 2 | SC2 (PERF-04): applied to staging; second portrait fetch from browser cache or CDN shown by headers; egress per voter journey against 188-18's ~30 MB | VERIFIED | `evidence/207-09-session-1.md`: `RENDER_STATUS=200:50`, `CDN_STATUS_P1=MISS:50`, `CDN_STATUS_P2=HIT:50`; a new upload and its rendition carry `public, max-age=31536000, immutable`; `bytes_received_per_journey=1816349` against `BASELINE_188_18=30277970` (6.0 %); storage part 158,900 B; probe object written and removed (`PROBE_REMOVED=1`). Existing objects keep `max-age=3600` (no backfill, by design 207-CONTEXT); their proof is the CDN HIT |
| 3 | SC3 (LOAD-05): load test runs against a staging copy; measured limits recorded with configuration and date | VERIFIED (with the gap in human item 3) | Session 1 (2026-12-09): figure 25 sessions a minute, `BOUND=auth`, 5,000 accounts, D-85 block recorded, staging restored (`RESTORE_PLAN=No changes`, `SMOKE_EXIT=0`) and torn down (0/0/0). Session 2 records steps 5 to 75 a minute with per-step latencies, ECS CPU/memory, build SHA `953763b55`, ECS 512 CPU / 1024 MB, autoscaling 1 to 2, auth limits. Five Supabase values are `unknown` |
| 4 | SC4 (LOAD-06): limit below peak raised through Terraform and the re-run shows the peak served | VERIFIED | Session 1 `PEAK_MET=no figure=25 peak=50` (Auth `rate_limit_token_refresh` 150 / 5 min, 0.59 and 0.35 `signin_success` at 50 and 75 a minute). `infra/envs/staging/supabase/terraform.tfvars` now sets `auth_rate_limits = { rate_limit_token_refresh = 600 }`; module default still `optional(number, 150)` in `variables.tf`. Session 2: one-change saved plan, apply, replan `No changes`, API read-back `600`; same command re-run on the same served tree: every step `signin_success=1.0000`, 0 refused, `k6_exit=0`, `PEAK_MET=yes figure=75 peak=50`; ECS CPU peaked at 70.7 % at 75 a minute, 2 tasks at the end. The figure is a lower bound (`BOUND=unnamed`). Served tree is the green tree: `git diff --quiet c07971dfe 953763b55 -- . ':!.planning'` exit 0 per the record |
| 5 | SC5: repeatable from the repository by a documented command | VERIFIED | `infra/scripts/load-check/README.md` "Running it locally" and "Running it on staging": the `load-accounts` ensure/create/teardown/drop/verify-clean sequence plus `candidate-load-check.sh --base-url ... --confirm-target ... --steps 5,10,25,50,75 --max-rate 75`, with the staging refusals and the token-limit sizing note. A self-test case pins the README command |
| 6 | D-86: the autosave follow-up write binds to the entity the text was staged on | VERIFIED | `userData.answerSaver()` in `entityUserDataState.svelte.ts:471`, with `saveAnswers` delegating to it; `answerAutosave.svelte.ts` keeps `targets` and calls the staged saver (lines 86, 116, 123). Regression tests (`answerAutosave.svelte.test.ts`, `.teardown`, `entityUserDataState.svelte.test.ts`) pass in my run. The todo moved to `.planning/todos/completed/`; none is left in `pending/` |

**Score:** 16/16 (truths 1 to 13 VERIFIED, 14 to 16 PASSED (override)); 0 behavior-unverified.

Re-check of truths 1 to 6 after 207-15: I re-ran the frontend unit files (storageUrl, entityImageUpload, avatar, answerAutosave, entityUserDataState, Vite plugin: 35 files, 612 passed in the directories named above), the candidate self-test (36 cases, 0 failed; was 35 before WR-06 added one) and the infra tests (88 passed, was 87). The session and staging evidence of truths 2 to 4 predates 207-15 and is unchanged. LOAD-06's figure (`PEAK_MET=yes figure=75 peak=50`) predates WR-06's stricter accounting; decision 207-15-A accepts that rather than re-measuring on staging, and phase 210's pre-launch load check runs the harness with the `journey_failed` threshold.

### Independent confirmation of the closing evidence

- CI: `gh run view 48484705573` returns `conclusion: success`, `status: completed`, `headSha 984cf30cc7528278c6d4187c1f45f12fab4aa4ca`, `headBranch ci-evidence/207-final-2`, 13 jobs, all `success` (including `supabase-types-drift` and `dependency-audit`, which failed in attempt 1's run 48402901655 and were fixed by `0886c8984` and `216988577`, not rerun).
- Tree equality: `git diff --quiet 984cf30cc HEAD -- . ':!.planning'` exits 0, and `git diff --stat 0886c8984 HEAD -- . ':!.planning'` is empty, so CI judged the tree that is HEAD outside `.planning/`.
- Full local E2E: `tests/e2e-runs/207-final-full-4/head` reads `0886c89845542044c291241d3186f469099813ab`; `evidence/207-13-ci-evidence.md` records 1018 of 1018 passed, 0 failed, 0 did not run, titles equal to `207-final-full-3`, deltas +0. I did not re-run E2E.
- VALIDATION's E2E expectation (973 + 43 + 1 = 1017 at plan 08) reconciles with 1018 after phase 206's count.

- Plan 207-15 full run: see "What changed since the first verdict" above (`207-final-full-5`, 1018/1018, deltas +0 against `207-final-full-4`, per-project counts and title sets equal).

### Requirements Coverage

| Requirement | Source Plans | Description | Status | Evidence |
|-------------|-------------|-------------|--------|----------|
| PERF-04 | 207-01, 02, 06, 08, 09 | Portraits served with cache headers or through the CDN so a results page does not refetch them | SATISFIED | Truths 1 and 2; E2E `voter-portrait-cache` green in both full runs |
| LOAD-05 | 207-03 to 09 | Candidate sign-in, profile save and answer save load test at election scale against a staging copy, limits recorded with configuration | SATISFIED | Truths 1, 3, 5, 6; Supabase plan and compute unrecorded (human item 3) |
| LOAD-06 | 207-08 to 14 | Limit below the peak raised or mitigated and the re-run shows the peak served | SATISFIED | Truth 4 |

REQUIREMENTS.md maps exactly PERF-04, LOAD-05 and LOAD-06 to Phase 207 (lines 121, 123, 124); every ID appears in at least one plan's `requirements:` frontmatter; no orphans. All three are ticked `[x]` and marked Complete in the traceability table, consistent with the evidence.

### Key Link Verification

| From | To | Via | Status |
|------|----|-----|--------|
| `storageUrl.ts` `parseStoredImage` | `Avatar.svelte` | `formats.thumbnail`, original as one-shot fallback | WIRED |
| `entityImageUpload.ts` / dev-seed `supabaseAdminClient.ts` | `STORED_IMAGE_CACHE_CONTROL` in `@openvaa/app-shared` | import | WIRED |
| `answerAutosave.svelte.ts` | `entityUserDataState.answerSaver` | staged `targets` map, no fallback | WIRED |
| `candidate-load-check.sh` | `candidate-journey.js`, `common.sh`, `figure.mjs` | pinned k6 image, accounts mount | WIRED (self-test 36/36) |
| `candidate-journey.js` `journey_failed{step:i}` | `figure.mjs` `computeCandidateFigure` | summary metric read, per-step threshold | WIRED |
| `cli/load-accounts.ts` | `loadAccounts.ts` `runTeardown` / `runVerifyClean` | `domain` passed through, required | WIRED |
| staging tfvars `auth_rate_limits` | Supabase root / hosted Auth | Terraform apply, API read-back 600 | WIRED (session 2 record) |
| `voter-portrait-cache` | `tests/playwright.config.ts` project and `PERM_CHAIN_ANCHOR` | project entry | WIRED |
| `vite.ignoreUnchangedGenerated.ts` | `vite.config.ts` plugins | first plugin, `apply: 'serve'` (dev server only) | WIRED |

### Data-Flow Trace (Level 4)

Portrait URLs flow from the `StoredImage` JSONB column through `parseStoredImage` to the rendered `<img src>`; the E2E asserts the browser's own network log, so the value is not static. The load-test figure is computed by `figure.mjs` from k6's summary, not hardcoded. FLOWING.

### Behavioral Spot-Checks

| Behavior | Command | Result | Status |
|----------|---------|--------|--------|
| Autosave binding and no-target failure, Vite plugin, storage URL utils | `npx vitest run src/lib/contestant/utils vite.ignoreUnchangedGenerated.test.ts src/lib/api/adapters/supabase/utils` (apps/frontend) | 35 files, 612 passed | PASS |
| Teardown scoping, CLI refusals | `npx vitest run tests/loadAccounts.test.ts tests/cli/load-accounts.test.ts` (packages/dev-seed) | 2 files, 58 passed | PASS |
| Candidate wrapper refusals, figure, `journey_failed` | `bash infra/scripts/load-check/candidate-load-check.sh --self-test` | `cases=36 failed=0` | PASS |
| Harness static cases, hosted-settings docs table | `yarn vitest run --config infra/vitest.config.ts infra/scripts/load-check.test.ts infra/scripts/hosted-settings-reference.test.ts` | 88 passed | PASS |
| Comment hygiene | `yarn assert:comment-hygiene` | 0 violations | PASS |
| Phase-end full E2E record | `tests/e2e-runs/207-final-full-5/summary.json` | 1018/1018, wrapper exit 0, head `142a5c410` | PASS (read, not re-run) |

The dev-seed integration tier needs the shared stack and was not run (instruction: do not touch the shared stack); the unit files named above run without it.

### Probe Execution

Step 7c: SKIPPED. No `scripts/*/tests/probe-*.sh` is declared by the phase's plans; its probes are the harness self-tests above.

### Anti-Patterns Found

First verification scanned the phase's non-`.planning` files: no `TBD`, `FIXME` or `XXX`, no stub or hollow-prop finding. For 207-15's additions (`vite.ignoreUnchangedGenerated.ts`, `measure-candidate-shape.mjs`, `loadAccounts.ts`, `answerAutosave.svelte.ts`) the comment-hygiene gate is clean and no debt marker is present. The `apps/docs`, `frontend/` and `docs/.svelte-kit` residue is unrelated and untouched.

### Human Verification Required

None open for this phase. The three items of the first verification are accepted by the operator and routed to phase 210 (see Accepted-and-routed items); they remain to be performed there, not here:

1. C.16 to C.19 on staging: todos `.planning/todos/pending/2026-12-09-a11y-08-c16-...` to `c19-...`.
2. C.20 served column walk: `.planning/todos/pending/2026-12-09-c20-served-column-walk-name-fallback-unshown-and-sv-served-once.md`.
3. The five D-85 Supabase values: `.planning/todos/pending/2026-12-10-207-d85-dashboard-values.md`.

Also routed: WR-02's portrait lifetime on delete, `.planning/todos/pending/2026-12-10-207-portrait-cache-lifetime-on-delete.md`.

### Gaps Summary

No gaps against the phase goal, its five success criteria or plan 207-15's must-haves. Observations that do not change the verdict:

- Phase 210's PLAN files do not cite the seven pending todos by name (grep of `phases/210-*/*PLAN.md` finds none); the routing is by the todos directory, which the operator's decision names. Phase 210's attended sitting (plan 07) should list them, or they are easily missed. Warning-level, not a phase 207 gap.
- The 75 sessions a minute figure is a lower bound (`BOUND=unnamed`); ECS peaked at 71 % CPU with 2 tasks, staging's ceiling. Production capacity needs its own sizing, which phase 210 carries.
- The `rate_limit_verify` budget (30 per 5 min) was deliberately not raised; routed to phase 210's pre-launch todo.
- Session 2's figures predate WR-06's accounting (accepted, 207-15-A).
- Existing staging portraits keep `max-age=3600`; only new uploads carry the one-year lifetime (no backfill, by design).
- The info items IN-01 to IN-10 are deferred, not taken in 207.

---

_Verified: 2026-12-10T19:20:00Z_
_Verifier: Claude (gsd-verifier)_
