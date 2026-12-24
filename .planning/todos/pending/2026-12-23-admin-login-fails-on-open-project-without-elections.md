---
created: 2026-12-23
title: Admin login fails on an open project without elections
area: frontend
files:
  - apps/frontend/src/routes/+layout.svelte
---

## Problem

A project that is open for voters and has no elections shows "Something went wrong" on every route, `/admin/login` included, so nobody can sign in there to set it up. The root layout refuses an empty election list unless the project is closed to voters (`isValidResult(data.electionData, { allowEmpty: voterAppInaccessible })`). The rule is the same on `akita-ship-wip`; it is not a change of milestone v2.20. Found while running phase 229, plan 10.

## Solution

Needs the operator's decision. Likely: accept the empty list at the root and show the error in the Voter App's layout only, so that the Admin App and the Contestant App stay reachable. Workaround: close the project to voters until it has an election.
