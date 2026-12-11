---
phase: "216"
slug: "ranking-questions-end-to-end-seed-data-specs-sign-off-and-do"
status: validated
nyquist_compliant: true
wave_0_complete: true
validated: "2026-12-11"
created: "2026-12-11"
---

# Phase 216 — Validation Strategy

> Per-phase validation contract. Source: `216-RESEARCH.md` § Validation Architecture.

## Test Infrastructure

| Property | Value |
|----------|-------|
| **Framework** | vitest (dev-seed, frontend i18n), Playwright (E2E, axe through `tests/tests/utils/axeScan.ts`) |
| **Config file** | `packages/dev-seed/vitest.config.ts`; `tests/playwright.config.ts` |
| **Quick run command** | `cd packages/dev-seed && npx vitest run tests/templates` |
| **Full suite command** | `yarn build && yarn test:unit && yarn lint:check && yarn format:check` |
| **Estimated runtime** | ~10 s quick; small targeted E2E projects 3–8 min each, `contestant-entry-phone` / `contestant-a11y-scan` ~10–15 min; full E2E ~45–56 min |

## Sampling Rate

- **After every task commit:** the quick run (216-01), `yarn lint:check` scoped by its typecheck of `tests/` (216-02, 216-04), `validate:links` (216-03)
- **After every plan:** each new or rewritten E2E test red (recorded mutation or the seed change itself), then green; one targeted run per project the plan touches, after its last code commit
- **Before `/gsd-verify-work`:** the closing full run green at 1018 + 9 = 1027
- **Max feedback latency:** 10 seconds (unit)

## Per-Task Verification Map

| Plan | Task | Requirement | Automated command |
|------|------|-------------|-------------------|
| 216-01 | 1 base info ranking | DEV-01 | `cd packages/dev-seed && npx vitest run tests/templates/base.test.ts` |
| 216-01 | 2 demo rankings | DEV-01 | `cd packages/dev-seed && npx vitest run tests/templates/default.test.ts` + `yarn db:reset-with-data` count |
| 216-01 | 3 specs the seed turns red, targeted runs, visual | DEV-01, DEV-02 | the plan's verify block over `tests/e2e-runs/216-01-*` |
| 216-02 | 1 voter "ranking matching" | DEV-02 | red/green `voter-journey` run dirs |
| 216-02 | 2 contestant info ranking + preview | DEV-02 | red/green `contestant-journey` run dirs |
| 216-02 | 3 targeted runs | DEV-02 | the plan's verify block |
| 216-03 | 1 docs site | DEV-03 | `yarn workspace @openvaa/docs validate:links` |
| 216-03 | 2 README and skills | DEV-03 | grep acceptance + `yarn format:check` |
| 216-04 | 1 voter scans | INPUT-05 | red/green `a11y-smoke` run dirs |
| 216-04 | 2 contestant scans | INPUT-05 | red/green `contestant-a11y-scan` run dirs |
| 216-04 | 3 locale inventory + VoiceOver walk script | INPUT-05 | `npx vitest run src/lib/i18n/tests/translations.test.ts` + file checks |
| 216-04 | 4 gates and closing full run | all | the plan's verify block |

## Wave 0 Requirements

Existing infrastructure covers all phase requirements.

## Manual-Only Verifications

| Behavior | Requirement | Why Manual | Test Instructions |
|----------|-------------|------------|-------------------|
| VoiceOver on macOS Safari: rank, reorder, remove, Start over, announcements, focus, comparison table, info list | INPUT-05 | Screen-reader output on macOS cannot be driven from this Linux host | `216-VOICEOVER-WALK.md` § macOS; deferred by operator ruling 2026-12-11 (`.planning/todos/pending/2026-12-11-automate-the-ranking-question-voiceover-and-touch-walk.md`) |
| VoiceOver on iOS Safari, and touch (handle drag, tap adds, swipe on pool scrolls) | INPUT-05 | Needs a real iOS device | `216-VOICEOVER-WALK.md` § iOS and § Touch; deferred with the macOS walk (`.planning/todos/pending/2026-12-11-automate-the-ranking-question-voiceover-and-touch-walk.md`) |
| Visual re-baseline, if the pinned image cannot be obtained here | DEV-01 | The container image may be unreachable through the proxy | Done in 216-01: all four baselines re-captured in the pinned container |

## Validation Sign-Off

- [x] All tasks have `<automated>` verify or Wave 0 dependencies
- [x] Sampling continuity: no 3 consecutive tasks without automated verify
- [x] Wave 0 covers all MISSING references
- [x] No watch-mode flags
- [x] `nyquist_compliant: true` set in frontmatter

**Approval:** approved 2026-12-11 (retroactive review at the v2.19 milestone audit; operator away, recommended options taken)

## Validation Audit 2026-12-11

Out of draft at the v2.19 milestone audit's tech-debt pass: the contract already read `nyquist_compliant: true` and `wave_0_complete: true`, every task has an automated command, and the tests it names exist and pass. dev-seed `tests/templates` passed 323 tests on 2026-12-11; the scans, journeys and the closing run `216-full` (1027/1027) are green. The visual baselines were re-captured in the pinned container in 216-01, so that manual row is closed. The remaining manual rows are the INPUT-05 VoiceOver and touch walk, deferred by operator ruling.

| Metric | Count |
|--------|-------|
| Gaps found | 0 |
| Resolved | 0 |
| Escalated | 0 |
