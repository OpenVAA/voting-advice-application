---
created: 2026-12-23
title: Contestant profile is replaced by an error page when its background refresh fails
area: frontend
files:
  - apps/frontend/src/routes/contestant/(protected)/[entityType=servedEntityType]/[entityId=uuid]/+layout.svelte
---

## Problem

A move between sections of the Contestant App refreshes the entity's data in the background. When that request fails on the network, the page is replaced by "Internal server error, sorry!". The layout means to keep the last good data and log the failure, but SvelteKit applies its error page instead of rejecting `invalidate()`, so the `catch` in `refreshEntity` never runs. What happens to an unsaved edit was not measured.

The refresh is the same on `akita-ship-wip`; it is not a change of milestone v2.20. Found while diagnosing a hanging test in phase 229; see `229-10-FOLLOWUP.md` section 1.

## Solution

TBD. First measure whether an unsaved edit is lost, and reproduce it by cutting the refresh's connection after its headers.
