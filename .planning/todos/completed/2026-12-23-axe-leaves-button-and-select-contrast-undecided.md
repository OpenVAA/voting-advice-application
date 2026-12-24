---
created: 2026-12-23T00:00:00.000Z
title: The accessibility scans do not judge the contrast of button and select labels
area: testing
severity: minor
source: phase 229 (workstream voter-production)
files:
  - tests/tests/utils/axeScan.ts
tags: [tests, a11y, e2e]
keywords: [axe, incomplete, color-contrast, daisyui, btn, select, background-image]
---

## Problem

axe does not decide the contrast of text on an element with a background image or gradient, and reports it under `incomplete`. daisyUI's buttons have a background image, and its native selects draw their arrow with gradients, so the labels of both are left undecided on every scanned page. The suite asserts `violations` only and does not read `incomplete`, so a button label with too little contrast passes every scan.

The theme's contrast table holds the button colours at rest to 4.5:1. It does not know what a component combines on one element: a chosen weight option once had a white label on a light fill, 1.24:1.

## Solution

Judge these texts in the scan core, as it already does for dialogs their backdrop covers: a second pass of the `color-contrast` rule with the background images removed. Then decide what to do with the rest of `incomplete`: fail on it, or attach it to the report. Count the entries over a full run first.

## Resolution

Done 2026-12-24 in 80bf244831. Every scan judges these labels in a second pass, and a button or select label that stays undecided fails. No product text failed. What else stays undecided is attached to each scan and counted in `229-12-CONTRAST.md`; whether any of it should fail is left to Kalle.
