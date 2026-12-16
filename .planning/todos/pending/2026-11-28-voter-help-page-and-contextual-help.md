---
created: 2026-11-28
title: Add a voter Help page and contextual help
area: frontend
tags: [voter, frontend, ui, translations, feat]
keywords: [help, contextual-help, voter-help-page, about-page, onboarding]
source: "GitHub issue #369"
github_issues: [369]
files:
  - apps/frontend/src/routes/(voters)
  - apps/frontend/src/routes/contestant/help
audit_acknowledged:
  milestone: v2.18
  at: 2026-12-12
triage:
  date: 2026-12-13
  package: "frontend"
  app: "voter"
  type: "feature"
  type2: "ux"
  size: M
  prod_risk: L
  user_visible: yes
  needs_decision: yes
  possibly_stale: no
  worked_on_elsewhere: "adj v2.20:PAGES-02"
  note: "Help content could use the v2.20 content-page model; Help button currently points to About"
---

# Add a voter Help page and contextual help

## Origin

Converted from GitHub issue [#369 feat: help function](https://github.com/openvaa/voting-advice-application/issues/369) on 2026-11-28.

## Problem

The Voter App's Help button currently links to the About page; there is no real voter help. The Contestant App has its own help page (`apps/frontend/src/routes/contestant/help`), so the pattern exists. The original issue asked for a help function: short, page-specific help (e.g. a popover or drawer per route explaining what to do on that page) that links to a full Help page.

## Solution

Add a voter Help route (content from app customization, localized), point the Help button at it, and consider a per-route contextual help snippet (drawer/popover) whose text comes from customization keyed by route. Reuse the Contestant App help page structure where possible.
