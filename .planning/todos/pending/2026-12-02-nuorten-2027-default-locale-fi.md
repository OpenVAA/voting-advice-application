---
created: 2026-12-02
title: Nuorten vaalikone 2027 — BOOTSTRAP_DEFAULT_LOCALE=fi and a Finnish projects.default_locale
area: deployment
tags: [deployment, infra, translations, downstream]
keywords: [default-locale, bootstrap, nuorten-2027, projects-table, paraglide, baselocale]
source: "Phase 202 (202-06), hand-off of the production default"
files:
  - infra/envs/nuorten-2027/ (downstream repository)
audit_acknowledged:
  milestone: v2.18
  at: 2026-12-12
triage:
  date: 2026-12-13
  package: "infra"
  app: "all"
  type: "i18n"
  size: XS
  prod_risk: H
  user_visible: yes
  needs_decision: no
  possibly_stale: maybe
  worked_on_elsewhere: "none"
  note: "Downstream repo task; production default_locale already read fi on 2026-12-11"
---

# Nuorten vaalikone 2027 — BOOTSTRAP_DEFAULT_LOCALE=fi and a Finnish projects.default_locale

**Target repository:** `deploy-nuortenvaalikone`, workstream `nuorten-2027` (not this repository; its allowlist and sync are the operator's).

## What

- Set `BOOTSTRAP_DEFAULT_LOCALE=fi` in `infra/envs/nuorten-2027`, so a fresh bootstrap creates the project with `projects.default_locale = 'fi'`.
- Check the hosted staging and production projects' `projects.default_locale` is `fi`; after boot the frontend server log holds no line with `but this build's base locale is`.
- The instance overlay (`instance/staticSettings.json`) makes `fi` the default of `supportedLocales`.

## Why

After Phase 202 the runtime default follows `projects.default_locale`, and the build's base locale is the overlay's default. A Finnish-overlay deployment whose column is still `en` (the `BOOTSTRAP_DEFAULT_LOCALE` default) logs a build/column error and requires party names in English (the name rule follows the column).

## Hand-off status

The hand-off message was sent to the session working on `deploy-nuortenvaalikone` on 2026-12-01 (operator decisions 2026-12-01 § 3). This todo is the upstream record; close it when the downstream workstream confirms the setting and the hosted column. Phases 207/210 check it (STATE.md § Carried to later phases).
