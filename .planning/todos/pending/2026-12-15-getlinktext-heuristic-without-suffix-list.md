---
created: 2026-12-15T00:00:00.000Z
title: getLinkText labels links by a small heuristic instead of the tldts public-suffix list, rendered on the server
area: frontend
severity: minor
source: operator ruling on the phase 254 plan 08 trade-off (lazy-loaded tldts), 2026-12-15
files:
  - apps/frontend/src/lib/utils/linkText.ts
  - apps/frontend/src/lib/utils/linkText.test.ts
  - apps/frontend/src/lib/components/infoAnswer/InfoAnswer.svelte
  - apps/frontend/package.json
tags: [frontend, voter, bundle-size, ssr]
triage:
  date: 2026-12-15
  package: "frontend"
  app: "voter"
  type: "tech-debt"
  size: S
  prod_risk: L
  user_visible: yes
  needs_decision: no
  possibly_stale: no
  worked_on_elsewhere: "check feat/voter-production-readiness (v2.20) touches InfoAnswer.svelte"
  note: "Operator ruled 2026-12-15: drop tldts, use a heuristic with no list, import eagerly so link lists are in the server-rendered HTML"
---

## What

Phase 254 plan 08 moved `getLinkText` to `tldts` (with `punycode` for Unicode IDNs). The public-suffix list is
about 113 kB gzipped, so `InfoAnswer` loads it lazily and a link-list answer is missing from the server-rendered
HTML. The operator ruled: drop the list and use a small heuristic, imported eagerly, so link lists render on the
server again.

## Shape

- The label is the registrable name by a heuristic: strip a trailing dot and `www.`; take the second-to-last
  label, or the third-to-last when the last two form a known two-part suffix from a short in-code list
  (for example `co.uk`, `org.uk`, `ac.uk`, `com.au`, `co.jp`, `com.br`, `github.io`, `gitlab.io`,
  `netlify.app`, `vercel.app`, `pages.dev`). Keep `punycode` for Unicode IDNs (it is small).
- `localhost`, an IP address and a bare suffix still give `undefined`.
- `InfoAnswer` imports `getLinkText` statically again; the link list is in the server-rendered HTML.
- Remove `tldts` from `apps/frontend/package.json` if nothing else uses it; `yarn install` and
  `yarn dedupe --check` stay clean.
- Accept and record in the test that an unlisted multi-part suffix gives the wrong label (for example
  `example.gov.pl` gives `Gov`).

## Test

Keep `linkText.test.ts`'s cases, adjust the private-suffix and unlisted-suffix expectations to the heuristic,
red first; restore InfoAnswer's tests to the synchronous render; check the route bundle sizes are back to the
pre-254-08 figures recorded in `254-08-SUMMARY.md`.
