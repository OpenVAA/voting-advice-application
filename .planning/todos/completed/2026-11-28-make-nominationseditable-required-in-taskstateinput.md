---
created: 2026-11-28
title: Make nominationsEditable required in TaskStateInput
area: frontend
tags: [contestant, frontend, improvement]
keywords: [task-state, nominations-editable, contestant-home, typing]
resolves_phase: 201
---

# Make nominationsEditable required in TaskStateInput

## Origin

Split from loose end 4.4 of `2026-10-11-177-small-rulings-and-loose-ends-the-plans-left-open.md` (closed 2026-11-28).

## Problem

`nominationsEditable` is optional in `TaskStateInput` (177-19): when left out it reads as "not editable", which silently hides the nominations task if a caller forgets it.

## Solution

Make the field required and pass it explicitly from every caller (the profile page and the question page among them).

## Resolution (Phase 201, 2026-12-01)

The field is named `nominationEntryOffered` in the tree, not `nominationsEditable` (D-201-07: the name stays, since the fact also asks for an admissible election). It is a required `boolean` of `TaskStateInput`; the contestant context computes it once and exposes it as the reactive accessor `contestantCtx.nominationEntryOffered`; all three production callers of `taskStateOf` pass it, the profile and question pages as `contestantCtx.nominationEntryOffered` (commit `0e099393e`). A `@ts-expect-error` cell in `taskState.test.ts` makes omission a compile error, seen red with the field optional (`19f42443e`, svelte-check "Unused '@ts-expect-error' directive") and recorded again as a negative control.
