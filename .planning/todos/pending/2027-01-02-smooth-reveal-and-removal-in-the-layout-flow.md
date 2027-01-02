---
created: 2027-01-02
title: Reveal and remove elements in the layout flow smoothly with one shared behaviour
area: frontend
tags: [voter, contestant, admin, ui, improvement]
keywords: [animation, transition, slide, fold, smoothHeight, reveal, reduced-motion, layout-shift]
source: "Operator, in the Admin App second-round thread"
files:
  - apps/frontend/src/lib/utils/smoothHeight.ts
  - apps/frontend/src/lib/components/accordionSelect/AccordionSelect.svelte
  - apps/frontend/src/lib/components/expander/Expander.svelte
  - apps/frontend/src/lib/components/errorMessage/LiveErrorMessage.svelte
  - apps/frontend/src/lib/dynamic-components/entityList/EntityListControls.svelte
  - apps/frontend/src/lib/dynamic-components/opinionQuestions/OpinionQuestionComments.svelte
  - apps/frontend/src/lib/dynamic-components/opinionQuestions/OpinionQuestionList.svelte
---

## Problem

The operator asked: "Create a generic component or behaviour for elements that appear in the layout flow so that they're always smoothly revealead and removed."

Most elements that appear in the flow (errors, hints, warnings, conditional fields, banners) are plain `{#if}` blocks, so what is below them jumps. Where the change is animated, each place does it its own way: Svelte's `slide` in `AccordionSelect` and `EntityListControls`, a `fold` transition in the opinion question lists, and `animateHeight` / `holdInPlace` in `smoothHeight.ts`. Durations and the reduced-motion check are repeated per place.

## Solution

One shared transition or a thin wrapper component around it, decided on a test bed. Start from `fold` and `smoothHeight.ts` before writing anything new.

- Animate the height together with the surrounding flex or grid gap, so that nothing jumps at either end.
- No motion on the first render, and none under `prefers-reduced-motion`.
- Content being removed must not take focus or be read, and a live region must still announce at once.
- It must work inside an always-rendered live region (`LiveErrorMessage` takes back the gap with a negative margin today).
- Then move the existing places onto it, and the plain `{#if}` blocks whose appearance moves other content. Overlays (modals, drawers, menus) are out of scope.
- Browser tests must not act on an element that is on its way out.
