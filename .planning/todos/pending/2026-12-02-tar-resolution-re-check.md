---
created: 2026-12-02T00:00:00.000Z
due: 2026-12-09
title: Re-check the tar 8.0.5 resolution under node-gyp once tar 8.0.5 is age-eligible
area: tooling / dependencies
severity: minor
milestone: current
source: plan 190.1.1-01 (workstream deployment), decision D-A1
files:
  - package.json
  - yarn.lock
tags: [security, dependencies, dependency-audit, waiver]
audit_acknowledged:
  milestone: v2.18
  at: 2026-12-12
triage:
  date: 2026-12-13
  package: "repo"
  app: "none"
  type: "security"
  type2: "tech-debt"
  size: XS
  prod_risk: L
  user_visible: no
  needs_decision: no
  possibly_stale: no
  worked_on_elsewhere: "none"
  note: "Age-eligible since 2026-12-09; resolution still in package.json"
---

## Problem

The root `package.json` holds `"resolutions": { "node-gyp/tar": "npm:8.0.5" }`. It clears 17 high tar advisories
(all on `fsevents@2.3.3 -> node-gyp@13.0.2 -> tar`), and it was taken under the operator's release-age waiver for tar
8.0.x only: tar 8.0.5 was published 2026-12-02T00:05:33Z and becomes age-eligible under `npmMinimalAgeGate: 7d` on
**2026-12-09T00:05:33Z**. `.yarnrc.yml` was left unchanged.

The pin has a known cost: node-gyp 13.0.2 asks for `tar ^7.5.4` and its headers-download path pipes the response into
`tar.extract({ strip, cwd, filter, onwarn })`, which tar 8's web-streams API no longer supports (`TypeError: extract
needs input or file`, `node-gyp install` exit 7). `node-gyp install --tarball=<file>` still works. The broken path never
runs in this tree: node-gyp is only Yarn's implicit dependency of fsevents, which ships a prebuilt binary, and
`enableScripts: false` stands. Evidence: `evidence/190.1.1-01-tar-and-claims.md` in phase 190.1.1's directory.

## Solution

On or after 2026-12-09, check, in this order:

1. A node-gyp release that adopts tar 8's API (its `install.js` passes the download as `input`, or its `tar`
   dependency range admits `>=8.0.2`): take it through the normal age gate and delete the resolution.
2. A tar 7.x release that fixes all 17 advisories (none existed on 2026-12-02: five of their vulnerable ranges cover
   every 7.x): if node-gyp's own range admits it, delete the resolution and let the lockfile take it.
3. Otherwise keep the resolution, now age-eligible and no longer under the waiver, and re-date this todo.

In every case `node scripts/assert-dependency-audit.mjs` exits 0 with `security/audit-baseline.json` still `accepted: []`,
and no new package name enters `yarn.lock`.
