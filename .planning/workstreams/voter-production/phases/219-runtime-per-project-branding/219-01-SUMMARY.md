---
phase: 219-runtime-per-project-branding
plan: 01
subsystem: frontend-theming / fonts (spike)
tags: [spike, theme, css-cascade, ssr, fonts, woff2, storage-cors]
requires: []
provides:
  - 219-SPIKE.md: Q1-Q6 verdicts, selector decision, culori decision, font constants, weighting table, CORS record, memo decision
affects: [219-02, 219-04, 219-05, 219-06, 219-09, 219-10]
tech-stack:
  added: []
  patterns:
    - "Runtime theme selectors :root:root / [data-theme='dark']:root / @media dark :root:root:not([data-theme]) win by specificity, not order"
    - "Size-matched fallback face from weighted xWidthAvg (a-z + space, Lewand frequencies, space 18)"
key-files:
  created:
    - .planning/workstreams/voter-production/phases/219-runtime-per-project-branding/219-SPIKE.md
  modified:
    - .planning/workstreams/voter-production/phases/219-runtime-per-project-branding/219-05-PLAN.md
decisions:
  - "219-01: the runtime theme selectors are confirmed (24/24 in all 16 dev/prod x JS off/on x scheme x first-paint/after-nav cells); no @layer base fallback"
  - "219-01: culori is not needed (144 inputs, 0 NaN, 0 non-hex, 0 foreign exceptions)"
  - "219-01: fallback constants Liberation Sans {2048, 1854, -434, 67, 915}, Liberation Serif {2048, 1825, -443, 87, 830}; xWidthAvg weighting = Lewand a-z + space 18, Math.round"
  - "219-01: no memo for deriveTheme + CSS (p95 0.26-0.37 ms)"
  - "219-01: hosted Storage CORS check deferred to a post-deploy curl (staging host unreachable from the session)"
metrics:
  duration: ~45 min
  completed: 2026-12-14
  tasks: 3
  files: 2
---

# Phase 219 Plan 01: Opening Spike Summary

The spike measured each assumption the later Phase 219 plans rely on. `:root:root` and `@media (prefers-color-scheme: dark){:root:root:not([data-theme])}` carry a runtime theme 24/24 in dev and production, with JavaScript off and on, at first paint and after a client navigation. A plain `:root` loses `--line-color`, `--progress-color` and `--progress-label-color`. Local Storage serves woff2 cross-origin: one request with a `crossorigin` preload, two without. `culori` is not needed. The weighted `xWidthAvg` formula gives a fallback within 0.4% of Inter's width. The SSR cost is 0.26-0.37 ms at p95, so there is no memo.

## Tasks

| Task | Name | Commit | Files |
|------|------|--------|-------|
| 1 | Cascade, order and hydration probes (Q1, Q2, Q4, Q6) | none: probe-only, scripts in the git-ignored `tests/e2e-runs/219-01-spike/`, temporary layout edit reverted | — |
| 2 | Font probes (Q3, Q5) and the fallback constants | none: probe-only, git-ignored | — |
| 3 | Write 219-SPIKE.md and apply the spike exit | 4b08607c2 | 219-SPIKE.md, 219-05-PLAN.md |

## Verdicts (details in 219-SPIKE.md)

- **Q1 PASS:** 24/24 in light and in a born-dark context with JS off on dev. The control gives 21/24 in each scheme, missing exactly the three unlayered custom variables.
- **Q2 PASS:** 16/16 cells at 24/24. There is one `#project-theme` per page and no hydration warning. The runtime style sits before every app stylesheet in dev (index 3, against 6 and 8+) and in production (index 65, against 68, 70 and 71).
- **Q3 PASS (local):** `Access-Control-Allow-Origin: *` on GET, HEAD and OPTIONS, with `cache-control: max-age=31536000, immutable`. A `crossorigin="anonymous"` preload gives 1 request and no `crossorigin` gives 2. `fonts.check` is true. The hosted check is deferred, with its curl command recorded. The probe object was deleted and the branding prefix lists 0 objects.
- **Q4 PASS:** no `culori`.
- **Q5 PASS:** Inter's `xWidthAvg` is 984 (+0.61% against 978). The override fallback is +0.39% wide (serif −0.62%) with equal line counts. The control's ≥10% width threshold was not met as written: it measured −6.55%, which is about the 7.5% gap the font metrics allow. The control still changes the line count, so the overrides matter (see the SPIKE.md note).
- **Q6 PASS:** p95 is 0.258 ms with an explicit dark scheme and 0.370 ms with a derived one. No memo.

## Deviations from Plan

1. **[Rule 1, probe correctness] The theme input covers all 46 values.** The plan suggested a primary-only input, but that would have left 41 of the 46 values equal to `STATIC_THEME`, so a dropped declaration could pass unseen. The input sets every brand input and overrides every `*-content`, `line-color` and `progress-*` in both schemes: 0 values equal the static theme.
2. **[Rule 1, probe correctness] Q4 ran two lightness bands (L=0.5 and L=0.6).** At L=0.6, 48 of 72 primaries were rejected on light contrast, which left the derived-dark path under-tested. Both bands are recorded, 144 inputs in all.
3. **[Probe correction] The header bar was re-measured.** The first runs read the nearest painted ancestor of `<header>`, not the bar (`header > div`). A final dev run measured the bar directly: brand base-300 in every cell. Production was not re-measured, because every production variable cell was 24/24 and the bar's classes compile the same way.
4. **The production server ran on port 5173, not another free port.** Links in the server-rendered HTML are absolute to the configured frontend URL, so a client navigation on another port would have left the server. The dev server had been stopped first (by its own PID).
5. **[Spike exit] One rewrite in plan 05.** Its reader tests gain a synthetic transformed-`hmtx` case, because neither Inter file exercises that branch. The case also states the measured Inter values (984 and 1015) and the rounding. Plans 02, 04 and 06 are unchanged.
6. **Weighting table.** capsize's weightings are not available offline (no package install allowed). The recorded table is Lewand's English letter frequencies plus a space weight of 18. Plan 05 implements exactly that table, and the Liberation constants were computed with it.

## Checks

- `git status --short apps packages tests` is empty. No production file changed.
- `yarn format:check` exit 0; `yarn lint:check` exit 0.
- `yarn workspace @openvaa/frontend check`: 0 errors, 0 warnings.
- `yarn assert:comment-hygiene`: 0 violations.
- `yarn workspace @openvaa/app-shared test:unit`: 23 files, 395 tests passed.
- E2E: no run. This plan keeps no production code (219-VALIDATION § Sampling Rate), so nothing differs from the 221-full-2 baseline (1041/1041 at 358deb2da).

## Known Stubs

None.

## Self-Check: PASSED

- FOUND: 219-SPIKE.md (six verdict rows, "Plan rewrites", Liberation Sans constants)
- FOUND: commit 4b08607c2
- FOUND: tests/e2e-runs/219-01-spike/{q1q2,q3,q4,q5,q6,woff2}.mjs
