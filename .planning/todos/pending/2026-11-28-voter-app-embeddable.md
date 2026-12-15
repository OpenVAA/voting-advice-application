---
created: 2026-11-28
title: Make the Voter App embeddable on other sites
area: frontend
tags: [voter, frontend, infra, feat]
keywords: [embed, iframe, media-partners, frame-ancestors, embedded]
source: "GitHub issue #553"
github_issues: [553]
resolves_phase: null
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
  note: "Operator ruled 2026-12-15: spike first (iframe storage partitioning and auth cookies across Chrome, Safari, Firefox), then decide iframe vs script embed. Spike done in phase 256 (256-SPIKE-EMBEDDING.md): Chromium measured, Firefox and Safari documented only; the decision is the operator's"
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

## Spike findings (phase 256, 2026-12-15)

The spike ran per the ruling above, and it decides nothing (phase 256 D-06). The full note is
[`256-SPIKE-EMBEDDING.md`](../../workstreams/test-speed-debt/phases/256-operator-rulings-follow-ups/256-SPIKE-EMBEDDING.md).

**What was measured.** Full Chromium 158 framed the app from two other sites on loopback, once with default cookie settings and once with third-party cookies blocked. Firefox and Safari are documented only and **not measured**. The findings:

- **Framing.** Any site can frame the app today; nothing sends `X-Frame-Options` or a CSP.
- **Answers.** The answers (`VoterContext-answerStore` in localStorage) work in the iframe in both modes. They survive a reload of the embedding page. They are partitioned by the embedding site, so neither the standalone app nor a second embedder sees them. Blocking third-party cookies does not remove the partitioned storage.
- **Voter cookies.** The voter journey needs no cookie. The only cookie the voter side writes, the Paraglide locale cookie, is dropped silently in the iframe.
- **Contestant and Admin sign-in.** Sign-in fails silently inside an iframe in both modes: the Supabase session cookie is `SameSite=Lax` and Chromium rejects it there. `SameSite=None; Secure` would work only while third-party cookies are allowed, and it is shared with every embedder. `Partitioned` (CHIPS) works in both modes, one session per embedder.
- **Allowlist.** `Content-Security-Policy: frame-ancestors <list>` admits a listed embedder and refuses an unlisted one. It leaves the top-level app alone, and leaves the confirm page's inline early-submit guard running.
- **Harness caveat.** Playwright turns Chromium's storage partitioning off by default. Any E2E embedding test must turn it back on.

**Recommendation (advice only).** Iframe embedding for the Voter App, with an embedder-origin setting delivered as `frame-ancestors`. Framing would be refused on `/contestant`, `/admin` and `/auth` rather than changing the session cookie's `SameSite`. A script embed (`kit.embedded`) would put the voter's answers in the host page's origin, where the host's scripts can read them, and needs CORS, `csrf.trustedOrigins` and style and script isolation. The options are A (iframe, voter routes only), B (iframe plus CHIPS session cookies), C (script embed) and D (no embedding). They are set out in note § 7.

**The operator's measurement list** (note § 8). Run it in Firefox, Safari and a stock Chrome profile, against a deployed `APP` and one local `embed.html` reached as `http://localhost:8444` (embedder A) and `http://127.0.0.1:8444` (embedder B):

1. The app renders in A and in B.
2. Answer two questions in A's iframe, then read `VoterContext-answerStore` in DevTools storage.
3. Reload A: are the answers kept?
4. Open `APP` top-level: is the key empty?
5. Open B: is the key empty?
6. Run `await document.hasStorageAccess()` in the iframe's console.
7. Write `t_lax`, `t_none`, `t_part` and `t_default` with `document.cookie` in the iframe, then read them in the iframe, top-level and in B.
8. Sign in as a contestant inside the iframe: are you back on the login page with no session?
9. Chrome only: repeat 2-8 with "Block third-party cookies" on.
10. Safari only: the 7-day storage cap, rechecked after 8 days.
11. Once a build sends `frame-ancestors`: A frames the app, B is refused, top-level and `/auth/confirm` are unaffected.
