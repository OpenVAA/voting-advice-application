---
created: 2026-12-11
title: "The production project holds no dynamic.appName translation override, so its account-access mails do not carry the deployment's name"
area: deployment
severity: major
requirement: OPS-04
tags: [queued-v2.19, deployment, mail, translations, downstream, launch]
keywords: [ops-04, translationOverrides, dynamic.appName, account-access, app_settings, nuorten-2027, phase-203]
source: "Phase 210 sitting, production step 10 (record line APP_NAME_OVERRIDE=absent)"
files:
  - .planning/workstreams/contestant-production/phases/210-launch-runbook/evidence/210-session.md
milestone: v2.19
audit_acknowledged:
  milestone: v2.18
  at: 2026-12-12
triage:
  date: 2026-12-13
  package: "infra"
  app: "contestant"
  type: "i18n"
  size: XS
  prod_risk: H
  user_visible: yes
  needs_decision: no
  possibly_stale: no
  worked_on_elsewhere: "none"
  note: "Pre-launch ops step in downstream project; adj v2.20 BRAND-06 mail branding"
---

# The production project holds no `dynamic.appName` translation override

## Problem

On 2026-12-11 the read-only production check 5 of the runbook found
`customization #> array['translationOverrides','dynamic.appName']` absent (`APP_NAME_OVERRIDE=absent`). Since
phase 203 the account-access mails read the name from `app_settings`' translation overrides, so the production
project's mails name no deployment until the override is set. The phase-203 hand-off to the downstream workstream
(`deploy-nuortenvaalikone`, `nuorten-2027`) asked for it.

## What to do

Before launch, the downstream workstream or the operator sets `translationOverrides['dynamic.appName']` in the
production project's imported `app_settings` (fi, sv, en), and runbook check 5 is made again: expected `t`.
Record the date and the result here and close.

## Queued for v2.19 (operator, 2026-12-12)

Queued for milestone v2.19, the first production release of Akita, from the v2.18 close (`v2.18-MILESTONE-AUDIT.md`).
