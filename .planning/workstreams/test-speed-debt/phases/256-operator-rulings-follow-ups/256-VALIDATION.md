---
phase: 256
slug: operator-rulings-follow-ups
status: complete
nyquist_compliant: true
wave_0_complete: true
created: 2026-12-15
revised: 2026-12-15
---

# Phase 256 — Validation Strategy

> Per-phase validation contract for feedback sampling during execution. Derived from `256-RESEARCH.md` § 7.

---

## Test Infrastructure

| Property | Value |
|----------|-------|
| **Framework** | Vitest (frontend, dev-seed, scripts), Playwright through `tests/scripts/e2e-run.sh`, pgTAP (gate only) |
| **Config file** | `apps/frontend/vitest.config.ts`, `packages/dev-seed/vitest.config.ts`, `tests/playwright.config.ts` |
| **Quick run command** | `cd apps/frontend && npx vitest run <file>`; `yarn workspace @openvaa/dev-seed test:unit` |
| **Full suite command** | `yarn test:unit` and `tests/scripts/e2e-run.sh --run-dir tests/e2e-runs/256-final --no-db-reset --no-watch` |
| **Estimated runtime** | quick: under 60 s; `yarn test:unit`: about 150 s; a `perm-closed-project` chain or the full run: about 50-60 min |

---

## Sampling Rate

- **After every task commit:** the touched workspace's quick command, plus `check`/`typecheck` where the task names them.
- **After every plan:** the plan's targeted E2E runs (CONTEXT D-08), judged by the D-10 run check and against `255-final` plus the earlier 256 plans' deltas (D-09); or the recorded no-run reason.
- **Before `/gsd:verify-work`:** plan 05's gates and its full run must be green.
- **Max feedback latency:** 60 s for unit feedback; E2E feedback is per plan.

---

## Per-Task Verification Map

| Task ID | Plan | Wave | Requirement | Threat Ref | Secure Behavior | Test Type | Automated Command | File Exists | Status |
|---------|------|------|-------------|------------|-----------------|-----------|-------------------|-------------|--------|
| 256-01-01 | 01 | 1 | SC-1 | T-256-01, T-256-03, T-256-SC | modules only from vendored, git-tracked bundles (D-01c, D-18) whose SHA-256 equals `apps/frontend/i18n-plugins/PROVENANCE.json` (jsDelivr URL, npm tarball URL, version, bytes, sha256 per bundle; D-19); no dependency added | unit (guard) + provenance + tool exclusions | `npx vitest run scripts/i18n/inlangModules.test.ts`, `git ls-files --error-unmatch` and not `git check-ignore` per bundle, `sha256sum -c` of both fixed hashes, `git diff --quiet ceaa24c27 -- yarn.lock package.json apps/frontend/package.json`, `yarn workspace @openvaa/frontend lint`, `yarn assert:comment-hygiene` | ✅ (created red first) | ✅ green |
| 256-01-02 | 01 | 1 | SC-1 | T-256-02 | the guard's remedy names the missing vendored files and the `git restore` command | unit | `npx vitest run scripts/i18n/` (instance rebasing to `../i18n-plugins/…`, guard remedy), `check` | ✅ (cases added red first) | ✅ green |
| 256-01-03 | 01 | 1 | SC-1, SC-5, SC-6 | T-256-02 | offline compile and build byte-identical to the online base compile, after a mandatory control (failing `fetch`, base settings giving the 95-byte index) | build proof + Turbo + E2E targeted | offline `paraglide:compile` and `build`, `turboBuildInputsGate` (new case: the bundles are `@openvaa/frontend#build` inputs), the dry run's `inputs` listing `i18n-plugins/*.js`, `256-01-*` D-10 check skipping `x-*`, `e2e_test_delta` in the SUMMARY | ✅ | ✅ green |
| 256-02-01 | 02 | 2 | SC-2 | T-256-04, T-256-06 | label is text only | bundle base + unit | base build measured at 256-01's tip before any edit (`bundle-base.env`), `npx vitest run src/lib/utils/linkText.test.ts` (incl. empty selected label → `undefined`), dedupe, `yarn why tldts` | ✅ (cases added red first) | ✅ green |
| 256-02-02 | 02 | 2 | SC-2 | T-256-05 | no markup from an item, also on the server | unit (DOM + SSR) + bundle | `npx vitest run src/lib/components/infoAnswer/`, `check`, `yarn docs:components`, `! grep -rl zachpomor apps/frontend/build/client`, total gzip ≤ base − base parser chunk + 10,000 B (D-22) | ✅ (`InfoAnswer.ssr.test.ts` created red first) | ✅ green |
| 256-02-03 | 02 | 2 | SC-5, SC-6 | — | N/A | E2E targeted | `256-02-*` D-10 check skipping `x-*`, `e2e_test_delta` in the SUMMARY | ✅ | ✅ green |
| 256-03-01 | 03 | 3 | SC-3 | T-256-07 | N/A | unit | `yarn workspace @openvaa/dev-seed test:unit`, `typecheck` | ✅ (`defaultElectionName.test.ts` created red first) | ✅ green |
| 256-03-02 | 03 | 3 | SC-5, SC-6 | — | N/A | record | reach grep; no run (no gate project seeds `default`); `e2e_test_delta: 0` | ✅ | ✅ green |
| 256-04-01 | 04 | 4 | SC-4 | T-256-08, T-256-09, T-256-10 | harness on loopback, state restored | spike measurement | `m1-default.json` … `m5-blocked.json` (one per measurement and cookie mode), `control-http-loopback.json`, `control-csrf.json`, `environment.json` (binary and version); `git status` clean for product paths | n/a (scratchpad) | ✅ green |
| 256-04-02 | 04 | 4 | SC-4, SC-6 | — | N/A | record | spike note checks (`not measured`, recommendation); the todo's frontmatter holds `  needs_decision: yes` and `resolves_phase: null`; `e2e_test_delta: 0` | ✅ | ✅ green |
| 256-05-01 | 05 | 5 | SC-5 | — | N/A | gates | install, dedupe, build, typecheck, test:unit, test:db, db:lint:sql, lint:workflows, lint:check, format:check, frontend check, supabase typecheck, planning-refs ≤ base measured from `git archive ceaa24c27` | ✅ | ✅ green |
| 256-05-02 | 05 | 5 | SC-5 | T-256-12 | every test one result | full E2E | judged run = SUMMARY `judged_run` = latest non-void, non-`x-` `256-final*` by `sort -V`; made without `--project` (`wrapper-stdout.log`); `counts.total == 1034 + Σ e2e_test_delta`; every `255-final` project present | ✅ | ✅ green |
| 256-05-03 | 05 | 5 | SC-1..SC-6 | T-256-11 | no force push | record | todo ledger check (`resolves_phase: 256` set on one, added on two), STATE, akita ancestor of HEAD or divergence recorded | ✅ | ✅ green |

*Status: ⬜ pending · ✅ green · ❌ red · ⚠️ flaky (not admitted: a flaky test blocks, CLAUDE.md E2E Hard Rule)*

---

## Wave 0 Requirements

- [x] `apps/frontend/scripts/i18n/inlangModules.test.ts` — the modules guard (256-01 Task 1, red on the CDN URLs)
- [x] `apps/frontend/src/lib/components/infoAnswer/InfoAnswer.ssr.test.ts` — the server render of a link list (256-02 Task 2, red on the lazy component)
- [x] `packages/dev-seed/tests/templates/defaultElectionName.test.ts` — the year pin (256-03 Task 1, red on 2026)

Each is created by the task that needs it, red first, before the implementation; no separate Wave 0 plan.

---

## Manual-Only Verifications

| Behavior | Requirement | Why Manual | Test Instructions |
|----------|-------------|------------|-------------------|
| Firefox and Safari behaviour of the Voter App in a third-party iframe | SC-4 | Neither browser is installed here and `playwright install` is not run (CONTEXT D-05) | The operator's measurement list in `256-SPIKE-EMBEDDING.md` |

---

## Validation Sign-Off

- [x] All tasks have `<automated>` verify or a recorded measurement
- [x] Sampling continuity: no 3 consecutive tasks without automated verify
- [x] Wave 0 covers all MISSING references
- [x] No watch-mode flags
- [x] Feedback latency < 60 s for unit feedback
- [x] `nyquist_compliant: true` set in frontmatter

**Approval:** approved 2026-12-15 (gates green at `cf5ea00d1`; `256-final` 1034/1034, identities equal to `255-final`)
