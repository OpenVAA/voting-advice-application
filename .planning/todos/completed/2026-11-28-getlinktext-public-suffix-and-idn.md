---
created: 2026-11-28
title: Make getLinkText handle public suffixes and IDNs
area: frontend
resolves_phase: 254
tags: [frontend, improvement]
keywords: [links, domain, punycode, public-suffix, link-text]
source: "GitHub issue #727"
github_issues: [727]
files:
  - apps/frontend/src/lib/utils/links.ts
audit_acknowledged:
  milestone: v2.18
  at: 2026-12-12
triage:
  date: 2026-12-13
  package: "frontend"
  app: "voter"
  type: "bug"
  size: S
  prod_risk: L
  user_visible: yes
  needs_decision: no
  possibly_stale: no
  worked_on_elsewhere: "none"
  note: "quick win; co.uk gives Co today"
---

# Make getLinkText handle public suffixes and IDNs

## Origin

Converted from GitHub issue [#727 Improve Link Text Extraction for International Domains](https://github.com/openvaa/voting-advice-application/issues/727) on 2026-11-28.

## Problem

`getLinkText(url)` in `apps/frontend/src/lib/utils/links.ts` derives a link label from the URL by splitting the host on dots and taking the second-to-last label. It fails for multi-label public suffixes (`https://sub.domain.co.uk` gives `Co`), shows punycode (`xn--...`) for internationalized domains, and does not normalise a trailing dot.

## Solution

Use a public-suffix-aware parser (e.g. the `tldts` or `psl` package, mind bundle size and the dependency age rule) to get the registrable domain, convert punycode to Unicode (`URL` + `domainToUnicode` or a small library), strip trailing dots, and add unit tests for these cases.

## Deferred by phase 252 (2026-12-14)

Not taken. The fix needs a public-suffix and punycode dependency (`tldts` or `psl`): a package choice that needs a legitimacy check, plus a change to `apps/frontend/package.json` and `yarn.lock`, both of which v2.20 (`origin/feat/voter-production-readiness`) changes. Take it up after the v2.20 restack, with the dependency chosen.

## Resolution (phase 254, 2026-12-14)

Fixed by plan 254-08. `getLinkText` now takes the registrable label from `tldts`' `getDomainWithoutSuffix(hostname, { allowPrivateDomains: true })`, after stripping a trailing dot, and shows it in Unicode through `punycode`'s `toUnicode`. `https://sub.domain.co.uk` gives `Domain`, `https://user.github.io` gives `User` (private suffixes count, so a hosted site reads as its owner), `https://xn--mnchen-3ya.de` gives `München`, and `localhost`, an IP address or a bare suffix gives `undefined`.

- Dependencies: `tldts` `^7.0.5` and `punycode` `^2.3.1`, the descriptors `yarn.lock` already held, so both merged into their existing keys (7.4.15, 2.3.1); `yarn dedupe --check` clean. `psl` was not taken (no release since 2024-12, CommonJS, needs `punycode` too). `punycode` is imported as `punycode/punycode.js`, so SSR never resolves Node's deprecated built-in; types in `apps/frontend/src/lib/types/punycode.d.ts`.
- Bundle (client JS+CSS of `apps/frontend/build/client`, gzip -9): before 2,603,587 B raw / 798,058 B gzip, the `links.ts` chunk 518 / 361 B. Eager import: +265,345 / +112,578 B, a 112,888 B gzip chunk in the static closure of 25 of 204 route nodes (the voter results page and every page using `Input`'s `checkUrl`). Over the plan's 50 kB bar, so `getLinkText` moved to `linkText.ts`, which `InfoAnswer` imports dynamically in an `{#await}`: the parser chunk (265,585 / 112,736 B) is in no route's static closure, and the `links.ts` chunk is 296 / 242 B. A link list now renders after that import resolves, not in SSR. `tldts-icann` would have added a new lock entry and still not cover private suffixes.
- Commits: `19c66f457` (red: 6 of 8 cases), `2e3dca165` (green), `ceb691e25` (lazy load).

Closed at the phase's end (2026-12-15): the full run `tests/e2e-runs/254-final` (head `885457405`) is green, 1034/1034 in 139 projects, with the same test identities as `253-final`.
