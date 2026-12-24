---
created: 2026-12-23T00:00:00.000Z
title: A 7-point answer scale splits words on a 320 px screen
area: apps/frontend/src/lib/components/questions
severity: minor
source: phase 229 (workstream voter-production)
files:
  - apps/frontend/src/lib/components/questions/QuestionChoices.svelte
tags: [voter, contestant, frontend, a11y, design]
keywords: [question-choices, likert, 320px, reflow, labels]
---

## Problem

On a 320 px wide screen, seven horizontal answer choices leave each label so little room that words break: "Strongl/y", "Disagre/e". Nothing overlaps or leaves the screen, and every label can be read, but it reads badly. Five choices do not have the problem in the same measure. The Voter App and the Contestant App share the component.

## Solution

A design choice, waiting for the operator's walk through the app on a phone. Options:

- labels at the two ends only, with each choice's full label for screen readers and on the chosen choice
- the vertical layout below a width that depends on the number of choices
- leave it as it is

## Resolution (2026-12-23, phase 229, workstream voter-production)

The operator chose the vertical list. Below 576 px a scale of more than five answers is one (eb898db252).
