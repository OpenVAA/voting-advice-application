---
created: 2026-12-22T00:00:00.000Z
title: Serve the compiled translations without source maps in development and E2E runs
area: tooling / testing
severity: minor
source: phase 229 (workstream voter-production), decision D-08, 229-D08-SLOW-LOAD.md
files:
  - apps/frontend/vite.config.ts
  - apps/frontend/paraglide.options.ts
  - tests/tests/helpers/timeouts.ts
tags: [vite, dev-server, e2e, performance, i18n]
keywords: [paraglide, source map, unbundled, module, page load, CONTESTANT_PAGE_SHOWN_TIMEOUT, slow host]
---

## Problem

The dev server serves the app unbundled, and every page load fetches the compiled translations whole: `src/lib/paraglide/messages/_index.js` (2.8 MB, sent as 13.4 MB with its inline source map) and then all seven locale files (about 2.9 MB each). That is 33.6 of the 47 MB of a cold load. On a 4-CPU host with three E2E workers, this makes page loads slow for every project and developer; it is not a defect of the app.

Measured on the same dev server with the source maps of these files left out (229-D08-SLOW-LOAD.md § 5), time to the first data request:

| Load | Stock | Without the maps |
| --- | --- | --- |
| Transfer, cold / warm | 47 / 13 MB | 21 / 0.06 MB |
| 1 worker, trace off, cold | 1553 ms | 924 ms |
| 3 workers, trace on, cold | 4021 and 4727 ms | 3215 ms |
| 3 workers, trace on, warm | 3713 and 3971 ms | 2817 ms |

## Solution

1. Add a small serve-only Vite plugin (`apply: 'serve'`) in `apps/frontend/vite.config.ts` that returns an empty source map for the files under `src/lib/paraglide/`. The production build is not affected.
2. The cost is that the generated message files have no source maps in development.
3. Measure a full E2E run before and after. Do not lower any E2E budget on the numbers above: at three workers the slowest page was still shown after 6.8 s, so the 20 s budgets of `timeouts.ts` stay unless a full run shows otherwise.
