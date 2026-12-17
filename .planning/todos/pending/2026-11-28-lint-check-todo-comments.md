---
created: 2026-11-28
title: Flag TODO comments in lint or CI
area: ci
tags: [ci, tooling, improvement]
keywords: [todo-comments, lint, no-warning-comments, ci-check, tech-debt]
source: "GitHub issue #563"
github_issues: [563]
files:
  - packages/shared-config/eslint.config.mjs
  - .github/workflows
audit_acknowledged:
  milestone: v2.18
  at: 2026-12-12
triage:
  date: 2026-12-13
  package: "repo"
  app: "none"
  type: "ci-tooling"
  size: XS
  prod_risk: L
  user_visible: no
  needs_decision: no
  possibly_stale: no
  worked_on_elsewhere: "none"
  note: "quick win; ~40 existing TODOs need triage first"
---

# Flag TODO comments in lint or CI

## Origin

Converted from GitHub issue [#563 build: add an automatic check for TODO items marked in comments](https://github.com/openvaa/voting-advice-application/issues/563) on 2026-11-28.

## Problem

About 40 `TODO` comments live in `apps/`, `packages/` and `tests/` (e.g. `apps/frontend/src/lib/api/base/dataWriter.type.ts`, `apps/frontend/src/lib/components/input/Input.svelte`, `apps/frontend/src/lib/contexts/app/appContext.svelte.ts`). Nothing tracks them, so they rot instead of becoming todos/issues.

## Solution

Enable ESLint `no-warning-comments` (warn) in the shared config, or a CI script that fails on new TODOs (diff-based) unless they reference an issue/todo id. Triage the existing ones into `.planning/todos` first.
