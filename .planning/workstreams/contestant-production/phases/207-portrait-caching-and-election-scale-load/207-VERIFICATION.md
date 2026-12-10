---
phase: 207-portrait-caching-and-election-scale-load
verified: 2026-12-10T07:30:00Z
status: human_needed
score: 6/6 must-haves verified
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
  - apps/frontend/src/lib/api/adapters/supabase/utils/entityImageUpload.ts
  - apps/frontend/src/lib/api/adapters/supabase/utils/storageUrl.ts
  - apps/frontend/src/lib/components/avatar/Avatar.svelte
  - apps/frontend/src/lib/contestant/utils/answerAutosave.svelte.ts
  - apps/frontend/src/lib/contexts/contestant/entityUserDataState.svelte.ts
  - infra/envs/staging/supabase/terraform.tfvars
  - infra/scripts/load-check/README.md
  - infra/scripts/load-check/candidate-journey.js
  - infra/scripts/load-check/candidate-load-check.sh
  - packages/app-shared/src/data/schemas/storedImage.schema.ts
  - tests/tests/specs/voter/voter-portrait-cache.spec.ts
covered_digest: "v4:sha256:2087e2954f54100ebbb909f1a01b31324ca466af8060c0d529293ff608466b34"
behavior_unverified: 0
overrides_applied: 0
human_verification:
  - test: "Phase 206 staging rows C.16 to C.19 (identity-provider panel at phone width; CI2 in its three classes; CI1 in its five variants; CI1 'Use a different address' mis-press), walked with the provider's test identities, fi and en, keyboard and screen reader, light and dark, phone and desktop"
    expected: "Each row laid out without overflow, readable contrast, anchors and wording as 206-13-carry.md states; a non-pass outcome becomes a pending A11Y-08 todo"
    why_human: "Needs a screen reader, a phone and the provider's test identities. The operator marked all four 'not walked' on 2026-12-09 (unattended sitting); four pending todos name A11Y-08 (2026-12-09-a11y-08-c16 to c19). Nothing was observed, so nothing can be called passed"
  - test: "Phase 202's served column walk (row C.20), re-made with the election set visible to voters, and the sv fetch repeated after the 60 s memo"
    expected: "After the memo the served defaultLocale and an election name's fallback both follow projects.default_locale en to fi to sv; a build/column disagreement line only on disagreement"
    why_human: "The walk ran, but the election-name half was not shown (EN_SHOWS_NAME=0, possibly the script's own check: the temporary election was not set open_for_voters) and sv was served on 1 of 2 fetches 65 s after the change. Filed as todo 2026-12-09-c20-served-column-walk-name-fallback-unshown-and-sv-served-once. Needs a staging database write, which only the operator authorises"
  - test: "Record the Supabase plan, compute size, PostgREST pool and the pooler pool size and client limit for the staging project, beside evidence/207-12-session-2.md"
    expected: "The D-85 configuration block (CONTEXT: 'the Supabase plan and compute, the pool settings') names real values; today SUPABASE_PLAN, SUPABASE_COMPUTE, POSTGREST_DB_POOL, POOLER_DEFAULT_POOL_SIZE and POOLER_MAX_CLIENT_CONN read 'unknown source=api-unset' in both sessions (decision 207-09-A)"
    why_human: "The Management API returns these unset; only the operator's dashboard shows them. LOAD-05's 'recorded with the stack's configuration' is met for ECS, autoscaling, auth limits, pooler mode, max rows and build SHA, but not for these five"
---

# Phase 207: Portrait Caching and Election-Scale Load Verification Report

**Phase Goal:** The stack is known, by measurement on staging, to serve the launch-day candidate rush, and the results page does not refetch portraits.
**Verified:** 2026-12-10T07:30:00Z
**Status:** human_needed
**Re-verification:** No, initial verification

The five roadmap success criteria are met and the phase goal is achieved. `human_needed` reflects three items nobody has observed: two roadmap "Carried from" walks and the Supabase half of the D-85 configuration record. None blocks PERF-04, LOAD-05 or LOAD-06.

## Goal Achievement

### Observable Truths

| # | Truth | Status | Evidence |
|---|-------|--------|----------|
| 1 | SC1: portrait caching written and proven locally before any apply; candidate load scripts written and dry-run locally | VERIFIED | `parseStoredImage` fills `formats.thumbnail` (and `urlDark`) with `/storage/v1/render/image/public/...?width=100&height=100&resize=cover`; `url` stays the original (`storageUrl.ts`). `uploadEntityImage` and dev-seed upload with `STORED_IMAGE_CACHE_CONTROL = '31536000, immutable'` to a `crypto.randomUUID()` path. `Avatar.svelte` falls back from thumbnail to original once, then initials. `voter-portrait-cache.spec.ts` (CDP, hard assertions, no route, fresh context) wired as a project in `tests/playwright.config.ts` and listed in `PERM_CHAIN_ANCHOR`. `candidate-journey.js` (469 lines), `candidate-load-check.sh`, `common.sh`, `figure.mjs`, `load` / `load-served` dev-seed templates, `load-accounts` CLI exist. I re-ran the unit files (storageUrl, entityImageUpload, avatar, answerAutosave x2, entityUserDataState: 6 files, 144 passed), `candidate-load-check.sh --self-test` (`cases=35 failed=0`) and `load-check.test.ts` plus `hosted-settings-reference.test.ts` (87 passed) |
| 2 | SC2 (PERF-04): applied to staging; second portrait fetch from browser cache or CDN shown by headers; egress per voter journey against 188-18's ~30 MB | VERIFIED | `evidence/207-09-session-1.md`: `RENDER_STATUS=200:50`, `CDN_STATUS_P1=MISS:50`, `CDN_STATUS_P2=HIT:50`; a new upload and its rendition carry `public, max-age=31536000, immutable`; `bytes_received_per_journey=1816349` against `BASELINE_188_18=30277970` (6.0 %); storage part 158,900 B; probe object written and removed (`PROBE_REMOVED=1`). Existing objects keep `max-age=3600` (no backfill, by design 207-CONTEXT); their proof is the CDN HIT |
| 3 | SC3 (LOAD-05): load test runs against a staging copy; measured limits recorded with configuration and date | VERIFIED (with the gap in human item 3) | Session 1 (2026-12-09): figure 25 sessions a minute, `BOUND=auth`, 5,000 accounts, D-85 block recorded, staging restored (`RESTORE_PLAN=No changes`, `SMOKE_EXIT=0`) and torn down (0/0/0). Session 2 records steps 5 to 75 a minute with per-step latencies, ECS CPU/memory, build SHA `953763b55`, ECS 512 CPU / 1024 MB, autoscaling 1 to 2, auth limits. Five Supabase values are `unknown` |
| 4 | SC4 (LOAD-06): limit below peak raised through Terraform and the re-run shows the peak served | VERIFIED | Session 1 `PEAK_MET=no figure=25 peak=50` (Auth `rate_limit_token_refresh` 150 / 5 min, 0.59 and 0.35 `signin_success` at 50 and 75 a minute). `infra/envs/staging/supabase/terraform.tfvars` now sets `auth_rate_limits = { rate_limit_token_refresh = 600 }`; module default still `optional(number, 150)` in `variables.tf`. Session 2: one-change saved plan, apply, replan `No changes`, API read-back `600`; same command re-run on the same served tree: every step `signin_success=1.0000`, 0 refused, `k6_exit=0`, `PEAK_MET=yes figure=75 peak=50`; ECS CPU peaked at 70.7 % at 75 a minute, 2 tasks at the end. The figure is a lower bound (`BOUND=unnamed`). Served tree is the green tree: `git diff --quiet c07971dfe 953763b55 -- . ':!.planning'` exit 0 per the record |
| 5 | SC5: repeatable from the repository by a documented command | VERIFIED | `infra/scripts/load-check/README.md` "Running it locally" and "Running it on staging": the `load-accounts` ensure/create/teardown/drop/verify-clean sequence plus `candidate-load-check.sh --base-url ... --confirm-target ... --steps 5,10,25,50,75 --max-rate 75`, with the staging refusals and the token-limit sizing note. A self-test case pins the README command |
| 6 | D-86: the autosave follow-up write binds to the entity the text was staged on | VERIFIED | `userData.answerSaver()` in `entityUserDataState.svelte.ts:471`, with `saveAnswers` delegating to it; `answerAutosave.svelte.ts` keeps `targets` and calls the staged saver (lines 86, 116, 123). Regression tests (`answerAutosave.svelte.test.ts`, `.teardown`, `entityUserDataState.svelte.test.ts`) pass in my run. The todo moved to `.planning/todos/completed/`; none is left in `pending/` |

**Score:** 6/6 truths verified (0 behavior-unverified).

### Independent confirmation of the closing evidence

- CI: `gh run view 48484705573` returns `conclusion: success`, `status: completed`, `headSha 984cf30cc7528278c6d4187c1f45f12fab4aa4ca`, `headBranch ci-evidence/207-final-2`, 13 jobs, all `success` (including `supabase-types-drift` and `dependency-audit`, which failed in attempt 1's run 48402901655 and were fixed by `0886c8984` and `216988577`, not rerun).
- Tree equality: `git diff --quiet 984cf30cc HEAD -- . ':!.planning'` exits 0, and `git diff --stat 0886c8984 HEAD -- . ':!.planning'` is empty, so CI judged the tree that is HEAD outside `.planning/`.
- Full local E2E: `tests/e2e-runs/207-final-full-4/head` reads `0886c89845542044c291241d3186f469099813ab`; `evidence/207-13-ci-evidence.md` records 1018 of 1018 passed, 0 failed, 0 did not run, titles equal to `207-final-full-3`, deltas +0. I did not re-run E2E.
- VALIDATION's E2E expectation (973 + 43 + 1 = 1017 at plan 08) reconciles with 1018 after phase 206's count.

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
| `answerAutosave.svelte.ts` | `entityUserDataState.answerSaver` | staged `targets` map | WIRED |
| `candidate-load-check.sh` | `candidate-journey.js`, `common.sh`, `figure.mjs` | pinned k6 image, accounts mount | WIRED (self-test 35/35) |
| staging tfvars `auth_rate_limits` | Supabase root / hosted Auth | Terraform apply, API read-back 600 | WIRED (session 2 record) |
| `voter-portrait-cache` | `tests/playwright.config.ts` project and `PERM_CHAIN_ANCHOR` | project entry | WIRED |

### Data-Flow Trace (Level 4)

Portrait URLs flow from the `StoredImage` JSONB column through `parseStoredImage` to the rendered `<img src>`; the E2E asserts the browser's own network log (render URLs only, 200, `max-age=31536000`, under 20 kB, second load fully from cache), so the value is not static. The load-test figure is computed by `figure.mjs` from k6's summary, not hardcoded. FLOWING.

### Behavioral Spot-Checks

| Behavior | Command | Result | Status |
|----------|---------|--------|--------|
| Rendition URL, upload lifetime, Avatar fallback, autosave binding | `npx vitest run` over the six frontend files | 6 files, 144 passed | PASS |
| Candidate wrapper refusals and figure | `bash infra/scripts/load-check/candidate-load-check.sh --self-test` | `cases=35 failed=0` | PASS |
| Harness static cases, README SC5 case, hosted-settings docs table | `yarn vitest run --config infra/vitest.config.ts infra/scripts/load-check.test.ts infra/scripts/hosted-settings-reference.test.ts` | 87 passed | PASS |
| CI evidence run | `gh run view 48484705573 --json conclusion,headSha,jobs` | success, 13/13, head `984cf30cc` | PASS |

### Probe Execution

Step 7c: SKIPPED. No `scripts/*/tests/probe-*.sh` is declared by the phase's plans; its probes are the harness self-tests above.

### Anti-Patterns Found

Scanned the 64 non-`.planning` files the phase's `(207-` commits touched (excluding `apps/docs`, `yarn.lock`): no `TBD`, `FIXME` or `XXX`; the only `TODO/HACK/PLACEHOLDER` hits are test fixtures and a UUID constant in `dev-seed/src/writer.ts`. No stub or hollow-prop finding. The docs residue under `apps/docs`, `frontend/` and `docs/.svelte-kit` is unrelated and untouched.

### Human Verification Required

1. **Phase 206 rows C.16 to C.19 on staging.** Test: walk the four rows (identity-provider panel at phone width; CI2 three classes; CI1 five variants; CI1 "Use a different address" mis-press) with the provider's test identities, fi and en, keyboard and screen reader, light and dark, phone and desktop. Expected: no overflow, readable contrast, one anchor per surface, contact-support text a link, party option wording as the carry sheet states. Why human: a screen reader, a phone and test identities. Operator decision 2026-12-09: "Mark as not walked"; four pending A11Y-08 todos exist. The roadmap's rule ("a non-pass outcome becomes a pending todo naming A11Y-08") was applied to a not-walked outcome, which is a record, not a pass.
2. **Phase 202 served column walk (C.20).** Test: repeat with the temporary election visible to voters; fetch sv again more than 60 s after the change. Expected: name fallback and `defaultLocale` both follow the column. Why human: the walk's name half was unshown (`EN_SHOWS_NAME=0`, UNCONFIRMED whether script or product) and sv answered once at 65 s; needs a staging write the operator authorises. Todo `2026-12-09-c20-...` is pending.
3. **Supabase plan, compute and pool sizes.** Test: read them from the dashboard and add them beside the session record. Expected: D-85 block complete. Why human: the Management API returned them unset.

#### Addendum (2026-12-10): the three human items routed to phase 210 by operator decision 207-15-A

None of the three was observed; each is routed to phase 210, which owns the launch checks. This addendum changes no
status or fingerprint field above; the verdict is re-run by the orchestrator.

- **Items 1 and 2 (C.16 to C.19, C.20)** are routed by their existing pending todos:
  - `.planning/todos/pending/2026-12-09-a11y-08-c16-identity-provider-panel-at-phone-width-not-walked-on-staging.md`
  - `.planning/todos/pending/2026-12-09-a11y-08-c17-ci2-three-classes-not-walked-on-staging.md`
  - `.planning/todos/pending/2026-12-09-a11y-08-c18-ci1-five-variants-not-walked-on-staging.md`
  - `.planning/todos/pending/2026-12-09-a11y-08-c19-ci1-use-a-different-address-mis-press-not-walked-on-staging.md`
  - `.planning/todos/pending/2026-12-09-c20-served-column-walk-name-fallback-unshown-and-sv-served-once.md`
- **Item 3 (the five D-85 Supabase values)** is routed by the new pending todo
  `.planning/todos/pending/2026-12-10-207-d85-dashboard-values.md`, which reads them from the dashboard for the
  staging and the production project before launch.

The code review's WR-02 (the one-year lifetime on deleted portraits) is routed the same way, by
`.planning/todos/pending/2026-12-10-207-portrait-cache-lifetime-on-delete.md`; plan 207-15 fixed WR-01, WR-03,
WR-04, WR-05 and WR-06 (see `207-15-SUMMARY.md`).

### Gaps Summary

No gaps against the phase goal or its five success criteria. Observations that do not change the verdict:

- The 75 sessions a minute figure is a lower bound: the run's highest step, no bound reached. At that step ECS CPU averaged 61 % and peaked at 71 %, above the 60 % autoscaling target, and the service ended with 2 tasks, which is staging's ceiling. Production capacity needs its own sizing (the hosted-settings page now gives the rule, plan 207-14), which phase 210 carries.
- The `rate_limit_verify` budget (30 per 5 min) was deliberately not raised; the residual is routed to phase 210's pre-launch todo.
- Staging Auth's admin API answered intermittently under sustained admin writes during session 2 (503, network drops); recorded as an observation for phase 210, not a bound.
- Existing staging portraits keep `max-age=3600`; only new uploads carry the one-year lifetime. Intentional (no backfill).
- Two phase-end gates ran red only from workstation residue (207-12-A) and were green in CI on a clean tree.

---

_Verified: 2026-12-10T07:30:00Z_
_Verifier: Claude (gsd-verifier)_
