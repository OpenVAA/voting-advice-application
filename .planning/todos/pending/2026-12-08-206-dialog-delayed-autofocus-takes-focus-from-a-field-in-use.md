---
created: 2026-12-08
title: A dialog's delayed autofocus takes focus from a field already in use
area: frontend
severity: minor
tags: [queued-v2.19, frontend, accessibility, keyboard, modal, bug]
keywords: [modal-container, autofocus, handle-open, delay-sm, focus, dialog]
source: "Phase 206 (206-06 deferred-items.md)"
files:
  - apps/frontend/src/lib/components/modal/ModalContainer.svelte
milestone: v2.19
audit_acknowledged:
  milestone: v2.18
  at: 2026-12-12
triage:
  date: 2026-12-13
  package: "frontend"
  app: "all"
  type: "a11y"
  type2: "bug"
  size: XS
  prod_risk: M
  user_visible: yes
  needs_decision: no
  possibly_stale: no
  worked_on_elsewhere: "adj v2.21:KIT-02"
  note: "Text lands in wrong field; guard on activeElement inside dialog; v2.21 kit dialog uses it"
---

# A dialog's delayed autofocus takes focus from a field already in use

## Problem

`ModalContainer.svelte` (`handleOpen`) focuses the dialog's first focusable descendant, or its `autofocusId`, in a
`setTimeout` of `DELAY.sm` (225 ms) after `showModal()`. It does so even when focus is already on another control
inside the dialog. In the 206-06 run `206-06-perm-contestant-nominations`, `admin-nomination-review.spec.ts:1013`
("name: a request sent from the profile waits, …") typed the last name 142 ms after the dialog was visible; the timer
then moved focus to the first-name field and the text landed there ("RevisedRenamed Golf Renamed Foxtrot"). Commit
`f8a4f3962` makes that spec wait for the dialog's focus before typing; the product behaviour is unchanged.

A fast keyboard or assistive-technology user who moves into a later field within 225 ms has focus pulled back.

## Fix direction

Skip the delayed focus when `document.activeElement` is already a descendant of the dialog other than the dialog
itself. Other specs that fill a second field of a dialog right after opening it may carry the same race.

The change touches every dialog, so it needs its own plan and a covering run (`--project perm-closed-project`).

## Queued for v2.19 (operator, 2026-12-12)

Queued for milestone v2.19, the first production release of Akita, from the v2.18 close (`v2.18-MILESTONE-AUDIT.md`).
