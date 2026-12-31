---
created: 2026-12-31
title: Show contestant stats per question on demand
area: frontend
tags: [voter, frontend, ui, feat]
keywords: [statistics, answer-distribution, question, contestants, parties, on-demand]
source: "Operator, on PR #1041"
files:
  - apps/frontend/src/lib/components/questions/OpinionQuestionInput.svelte
  - apps/frontend/src/lib/components/questions/QuestionActions.svelte
  - apps/frontend/src/lib/dynamic-components/entityComparison/
---

## Problem

The voter sees what one contestant or a few compared ones answered to a question, but not how the contestants answered as a whole.

## Solution

Show, when the voter asks for it, how the contestants' answers to a question are spread. TBD in detail.

To decide:

- where it is offered: the question pages, the opinions in an entity's details, the comparison or all of them. On the question pages it may sway an answer not yet given, so offer it there only after answering;
- which contestants count: those of the voter's election and constituency, or all, and whether the parties are shown apart;
- the form for each question type: choices and scales as shares, numbers as a distribution, rankings as an average or the most common first choices;
- how few answers are too few to show, and how missing answers are told;
- an app setting that turns it on;
- where the numbers come from: the nominations are not loaded before the results.
