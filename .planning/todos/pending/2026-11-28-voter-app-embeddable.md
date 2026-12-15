---
created: 2026-11-28
title: Make the Voter App embeddable on other sites
area: frontend
tags: [voter, frontend, infra, feat]
keywords: [embed, iframe, media-partners, frame-ancestors, embedded]
source: "GitHub issue #553"
github_issues: [553]
files:
  - apps/frontend/svelte.config.js
  - apps/frontend/src/hooks.server.ts
  - infra/modules
  - apps/docs/src/routes/(content)/publishers-guide
audit_acknowledged:
  milestone: v2.18
  at: 2026-12-12
triage:
  date: 2026-12-13
  package: "frontend"
  app: "voter"
  type: "feature"
  type2: "security"
  size: L
  prod_risk: M
  user_visible: yes
  needs_decision: yes
  possibly_stale: no
  worked_on_elsewhere: "none"
  note: "Operator ruled 2026-12-15: spike first (iframe storage partitioning and auth cookies across Chrome, Safari, Firefox), then decide iframe vs script embed"
---

# Make the Voter App embeddable on other sites

## Origin

Converted from GitHub issue [#553 feat: make Voter App embeddable](https://github.com/openvaa/voting-advice-application/issues/553) on 2026-11-28.

## Problem

VAAs are commonly embedded in media sites. Nothing in OpenVAA supports or tests this: `apps/frontend/svelte.config.js` does not use `kit.embedded`, no CSP `frame-ancestors`/`X-Frame-Options` policy is set by the app or the CloudFront config under `infra/`, and cookie/localStorage behaviour inside a third-party iframe (SameSite, storage partitioning) is unknown.

## Solution

Decide between iframe embedding (allowlist of embedding origins via a setting -> `frame-ancestors`, auto-height via postMessage, check storage partitioning) and script embedding (`kit.embedded`). Document it in the publishers' guide and add an E2E that loads the app in an iframe.

## Note (2026-12-14, phase 252 review WR-01)

The confirm page at `/auth/confirm` now writes one inline script into the page head (`apps/frontend/src/routes/auth/confirm/earlySubmitGuard.ts`). Any Content-Security-Policy added later needs a hash or nonce for it, or the early-press guard stops running.

## Left pending by phase 253 (2026-12-14)

`needs_decision: yes`: the milestone (v2.22, phases 250-253) was run at low attention and decided nothing that needs the operator, so this todo stays pending as it stands. Its earlier dated notes still hold; nothing in phase 253 changed the files it names.

## Operator ruling (2026-12-15)

**Spike first, decide later.** Before choosing between iframe and script embedding, run one spike that
measures, in Chrome, Safari and Firefox, what the Voter App keeps when served in a third-party iframe:
localStorage (answers, selections), the Supabase auth cookies (SameSite, partitioning/CHIPS), and whether
`frame-ancestors` plus an allowlist setting is enough. The spike's findings decide the approach; this todo stays
pending with `needs_decision: yes` until then.
