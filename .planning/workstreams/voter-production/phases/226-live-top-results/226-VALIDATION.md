---
phase: 226
slug: live-top-results
status: draft
nyquist_compliant: true
wave_0_complete: true
created: 2026-12-20
---

# Phase 226 — Validation Strategy

> Per-phase validation contract for feedback sampling during execution. Source: 226-RESEARCH.md § Validation Architecture.

---

## Test Infrastructure

| Property | Value |
|----------|-------|
| **Framework** | Vitest (app-shared: node; frontend: jsdom with `mount`, `expectNoAxeViolations`); Playwright for targeted and throwaway runs only |
| **Config file** | the workspace `vitest.config.ts` files; `tests/playwright.config.ts` |
| **Quick run command** | `yarn workspace <ws> vitest run <path>` |
| **Full suite command** | `yarn test:unit` (the full E2E suite is deferred to Phase 229 by the standing rule of 2026-12-18) |
| **Estimated runtime** | quick < 60 s; `yarn test:unit` about 10 min |

---

## Sampling Rate

- **After every task commit:** the task's vitest files (red first, then green)
- **After every plan:** the workspace's vitest, `yarn workspace @openvaa/frontend check` for frontend plans, plus lint and format
- **Phase gate:** `yarn build`, `lint:check`, `format:check`, `test:unit` and the asserts; the throwaway E2E green and parked; targeted runs green at the `223-full` counts
- **Max feedback latency:** 60 s per task

---

## Per-Requirement Verification Map

| Requirement | Behaviour | Test type | Automated command | File exists |
|-------------|-----------|-----------|-------------------|-------------|
| LIVE-01 | The setting is off by default; the strict schema parses a bad value as absent; the resolver caps `numResults` and raises the threshold | unit | `yarn workspace @openvaa/app-shared vitest run src/data/schemas/storedSettings.schema.test.ts src/settings/resultsPreview.test.ts` | schema ✅ / resolver ❌ W-new |
| LIVE-01 | The strip is hidden when off; the placeholder shows n; N chips show rank and % after the threshold; `contents: []` hides the % | mount + axe | `yarn workspace @openvaa/frontend vitest run src/lib/dynamic-components/resultsPreview` | ❌ W-new |
| LIVE-02 | The split equals the whole tree; a single-cell read calls `match` once; a keys-only read calls it zero times; imputation is cached | unit | `yarn workspace @openvaa/frontend vitest run src/lib/contexts/voter` | ✅ extend |
| LIVE-02 | Cost per answer on `e2e/base` and at scale, before and after | bench (scratch) | the 226-RESEARCH § 1 method through the new API; numbers recorded in 226-VERIFICATION | — |
| LIVE-03 | Accessible names; no `aria-live`; flip duration 0 under reduced motion; a chip opens the drawer; `openEntityDrawer` options | mount + unit + throwaway E2E | `yarn workspace @openvaa/frontend vitest run src/lib/dynamic-components/entityDetails src/lib/dynamic-components/resultsPreview` | ✅ extend / ❌ W-new |
| LIVE-04 | No load rerun (no fetch, node identity); no named view transition while the dialog is open; the `(located)` load stays untracked | throwaway E2E + existing guards | `tests/scripts/e2e-run.sh --run-dir tests/e2e-runs/226-throwaway --no-db-reset --no-watch --project perm-org-matching`, then `--project` `voter-results-redraw`, `cold-entry-dataroot`, `a11y-smoke`; unit `src/routes/(voters)/(located)/layout.tracking.test.ts` | guards ✅ / throwaway ❌ W-new |

*Status: ⬜ pending · ✅ green · ❌ red*

---

## Wave 0 Requirements

Existing infrastructure covers all phase requirements. Each task creates its new test file red-first.

---

## Manual-Only Verifications

| Behaviour | Requirement | Why manual | Test instructions |
|-----------|-------------|------------|-------------------|
| A screen-reader pass of the disclosure and the chips | LIVE-03 | Automated axe checks don't hear the announcements | With VoiceOver or NVDA, answer past the threshold: the strip is not announced on re-rank, and each chip reads its rank, name and score |
| The re-rank looks right with and without reduced motion | LIVE-03 | Visual judgement | Toggle the OS reduced-motion setting and answer two questions |

---

## Validation Sign-Off

- [x] All tasks have an `<automated>` verify
- [x] Sampling continuity: no 3 consecutive tasks without an automated verify
- [x] No watch-mode flags
- [x] `nyquist_compliant: true` set in the frontmatter

**Approval:** planner sign-off 2026-12-20 (every task of 226-01..08 has an automated verify)
