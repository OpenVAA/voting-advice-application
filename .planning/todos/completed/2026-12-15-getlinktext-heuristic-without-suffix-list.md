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
resolves_phase: 256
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

## Resolution (phase 256, 2026-12-15)

Done in plan 256-02 on `feat/test-speed-and-debt`.

- Commits: `e4e114c90` (red: one case per listed two-part suffix, IPv6, bare private suffix, single label, empty selected label, and `example.gov.pl` → `Gov`, which was the one red case on `tldts`), `52306b92e` (green: the heuristic with an in-code `ReadonlySet` of eleven two-part suffixes, `punycode` kept, `tldts` out of `apps/frontend/package.json`; the lock lost only the workspace line, `tough-cookie` still locks `tldts`), `8750e84ae` (red: `InfoAnswer.ssr.test.ts` through `svelte/server`, and the DOM link-list cases mounted synchronously; the SSR body was the empty `{#await}` pending branch), `563d167c0` (green: static import, the generated docs page regenerated).
- Bundle (`apps/frontend/build/client` JS+CSS, `gzip -9`): base at `4ba576474` 2,870,155 raw / 910,815 gzip with the parser chunk 265,585 / 112,735; after 2,606,730 / 799,129, under the D-22 bar of 808,080; no client file holds `zachpomor`. Against 254-08's pre-change figure (798,058 gzip) the client is 1,071 B larger, which covers `punycode`, the heuristic and the code later plans added.
- E2E: `tests/e2e-runs/256-02-perm-closed-project`, 1034/1034 in 139 projects, identities equal to `255-final`'s; delta 0.
- **Full run.** `tests/e2e-runs/256-final` (plan 256-05, no `--project`, head `cf5ea00d1`): 1034/1034 in 139 projects, identities equal to `255-final`'s, in 55.2 min.
