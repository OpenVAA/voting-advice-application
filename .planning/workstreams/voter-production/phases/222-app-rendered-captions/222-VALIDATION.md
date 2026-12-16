---
phase: 222
slug: app-rendered-captions
status: planned
nyquist_compliant: true
wave_0_complete: false
created: 2026-12-16
---

# Phase 222 — Validation Strategy

> Per-phase validation contract for feedback sampling during execution.

---

## Test Infrastructure

| Property | Value |
|----------|-------|
| **Framework** | Vitest (frontend jsdom; app-shared, dev-seed node; `tests/vitest.config.ts`) + Playwright 1.63 |
| **Config file** | `apps/frontend/vitest.config.ts`, package vitest defaults, `tests/vitest.config.ts`, `tests/playwright.config.ts` |
| **Quick run command** | `yarn workspace @openvaa/frontend test:unit src/lib/components/video` (plus `yarn workspace @openvaa/app-shared test:unit src/data`, `yarn workspace @openvaa/dev-seed test:unit`) |
| **Full suite command** | `yarn test:unit`; E2E per project through `flock -o "$HOME/.openvaa-e2e-v2.lock" bash -c 'tests/scripts/e2e-run.sh --run-dir tests/e2e-runs/<name> --no-db-reset --no-watch --project <p>'`; the full run only in plan 16 |
| **Estimated runtime** | unit about 3 min; `perm-question-video` targeted run a few minutes; full run about 42 min on this host |

---

## Sampling Rate

- **After every task commit:** the quick vitest command for the touched modules.
- **After every plan:** red-then-green one-project runs for new or rewritten E2E tests, then one targeted green run per affected project (`perm-question-video` for player/spec/template/fixture changes; `voter-prefs-tracking` for the storage key and player-wide reads in plans 09 and 10).
- **Before `/gsd:verify-work`:** plan 16's full run green against `220-full-3` (1085, 147 projects) plus the summed deltas, and CI `webkit-video` green.
- **Max feedback latency:** one quick vitest run per task.

---

## Per-Task Verification Map

| Task ID | Plan | Wave | Requirement | Threat Ref | Secure Behavior | Test Type | Automated Command | File Exists | Status |
|---------|------|------|-------------|------------|-----------------|-----------|-------------------|-------------|--------|
| 222-01-01/02 | 01 | 1 | VIDEO-06 | T-222-07/08/09 | strict schema, safe URLs, no throw | unit | `yarn workspace @openvaa/app-shared test:unit src/data` | ❌ W0 (plan creates) | ⬜ pending |
| 222-02-01/02 | 02 | 1 | VIDEO-06 | T-222-01/03 | hostile cue as text; caps; no backtracking | unit | `yarn workspace @openvaa/frontend test:unit src/lib/components/video/captions` | ❌ W0 | ⬜ pending |
| 222-03-01/02 | 03 | 1 | VIDEO-07 | T-222-02 | sanitised prefs; contrast ≥ 4.5 | unit | `… test:unit src/lib/components/video` | ❌ W0 | ⬜ pending |
| 222-04-01/02 | 04 | 2 | VIDEO-06/07 | T-222-03/04/06 | byte cap, abort, VTT escaping | unit | `… test:unit src/lib/components/video` | ❌ W0 | ⬜ pending |
| 222-05-01/02 | 05 | 3 | VIDEO-06/07 | T-222-01 | no `{@html}`, `aria-hidden`, axe | mount | `… test:unit src/lib/components/video` | ❌ W0 | ⬜ pending |
| 222-06-01..03 | 06 | 4 | VIDEO-06 | T-222-07/09/11 | invalid content hidden and reported | unit + e2e | controller tests; `--project perm-question-video` | ✅ | ⬜ pending |
| 222-07-01..03 | 07 | 5 | VIDEO-06/08 | T-222-08/12 | seed refusal; description as text | unit + e2e | `yarn workspace @openvaa/dev-seed test:unit`; `--project perm-question-video` | ❌ W0 | ⬜ pending |
| 222-08-01..03 | 08 | 6 | VIDEO-06 | T-222-01/03/04/06/14 | hostile cue E2E; stale load ignored | mount + e2e | `--project perm-question-video` | ✅ (extend) | ⬜ pending |
| 222-09-01..03 | 09 | 7 | VIDEO-07 | T-222-02/10/15 | allowlisted key; sanitised read | unit + e2e | `yarn vitest run --config tests/vitest.config.ts tests/tests/utils/privacyAllowlists.test.ts`; `--project voter-prefs-tracking` | ✅ | ⬜ pending |
| 222-10-01..03 | 10 | 8 | VIDEO-07/08 | T-222-02/10/16 | no analytics fields; allowlisted rates | mount + e2e | `--project perm-question-video`; `--project voter-prefs-tracking` | ✅ | ⬜ pending |
| 222-11-01..03 | 11 | 9 | VIDEO-07/08 | T-222-17/18 | fullscreen only on press | mount + e2e | `--project perm-question-video`; early CI `webkit-video` on `ci-evidence/222-webkit-video-early` | ✅ | ⬜ pending |
| 222-12-01..03 | 12 | 10 | VIDEO-08 | T-222-19/20 | clamped seek | mount + e2e | `--project perm-question-video` | ✅ | ⬜ pending |
| 222-13-01..03 | 13 | 11 | VIDEO-08 | T-222-SC/22 | approved installs; gated projects | list + guard | `yarn assert:voiceover-wiring`; `--list` comparison | ❌ (port) | ⬜ pending |
| 222-14-01..03 | 14 | 12 | VIDEO-06/07/08 | T-222-23/24 | docs duty; gitignored media | docs gate | `yarn workspace @openvaa/docs generate:docs` | ✅ | ⬜ pending |
| 222-15-01..03 | 15 | 13 | VIDEO-08 | T-222-25 | recorded device evidence | manual + e2e | operator runs `yarn test:e2e:voiceover`; checklist; targeted runs for fixes | ✅ | ⬜ pending |
| 222-16-01..03 | 16 | 14 | all | T-222-25/26 | full suite + WebKit CI | e2e | `tests/e2e-runs/222-full`; CI `webkit-video` | ✅ | ⬜ pending |

*Status: ⬜ pending · ✅ green · ❌ red · ⚠️ flaky*

---

## Wave 0 Requirements

Each TDD plan (01-05) creates its own test files first (RED commit) before the implementation; plans 07-12 write their E2E and mount tests in Task 1 and prove them red in a one-project run before the code.

---

## Manual-Only Verifications

| Behavior | Requirement | Why Manual | Test Instructions |
|----------|-------------|------------|-------------------|
| macOS VoiceOver walk | VIDEO-08 | needs macOS, VoiceOver and the operator's Mac | plan 15 Task 1: `yarn test:e2e:voiceover` |
| iOS VoiceOver, native fullscreen captions, Low Power Mode, Increase Contrast, text size | VIDEO-07/08 | needs a real iPhone | plan 15 Task 2: `222-DEVICE-WALK.md` |

---

## Validation Sign-Off

- [x] All tasks have `<automated>` verify or are operator checkpoints with recorded evidence
- [x] Sampling continuity: no 3 consecutive tasks without automated verify
- [x] Wave 0 covers all MISSING references (test-first tasks in each plan)
- [x] No watch-mode flags
- [x] Feedback latency within one quick vitest run
- [x] `nyquist_compliant: true` set in frontmatter

**Approval:** pending

## Source

The per-requirement test map is `222-RESEARCH.md` § Validation Architecture.
