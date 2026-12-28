---
spike: 045
name: answer-saving-choice
type: comparison
validates: "Given a voter who may be on a shared computer, when they reach the questions, then they choose whether answers stay on the device, and continuing and revisiting results still work"
verdict: VALIDATED (a is the default; b, without a header icon, is an option)
related: [security-audit F-024]
tags: [voter-app, storage, privacy, settings]
---

# Spike 045: Answer-saving choice

- **a** `answerSaving.prompt: 'beforeQuestions'`, the default: a page in place of the first question page (`AnswerSavingPage`, rendered by `questions/+layout.svelte`, so a deep link and an implied election are covered and no route is added).
- **b** `answerSaving.prompt: 'popup'`: the same question in a non-modal popup below the header that points at the menu button (`AnswerSavingPopup`). The operator dropped the header toggle first built here.
- `'never'` asks nothing. The menu always has the switch. `saveByDefault` (default `false`) says where the answers of a voter who has not chosen are kept, and `expireAfterDays` (default `7`, `0` for never), counted from `expireFrom` (`lastElection`, the default, or `lastChange`), when saved answers are removed. With `lastElection` and no election date, or once the removal day has passed, it is 30 days from the last change (`answerExpiry` in `packages/app-shared/src/settings/answerSavingSettings.ts`).

`answerSavingState.svelte.ts` keeps answers and question weights in `localStorage` or `sessionStorage`, and moves them when the choice changes. A yes is stored in `localStorage`, a no in `sessionStorage`, so the next person on a shared computer is asked again. "Clear your answers", in the menu and, after a question, on the results page, also clears the choice.

## How to run

`openvaa-stack-up`, `yarn db:seed:default`, `yarn dev`, then `node .planning/spikes/045-answer-saving-choice/walk.cjs [a|b|results|election|rest]`. It writes the settings to the local database and the pictures to `shots/`. Restart `yarn dev` after a change to `@openvaa/app-shared`: the server keeps the settings schema it started with.

## Results

- `walk.cjs`: every check passes on 390 px and 1280 px (place of storage, reload, new tab, menu switch, expiry by the last change and by the last election, the results page's clear button, the privacy page's text, consent popup before the popup, shipped defaults, `never`). axe finds no WCAG 2.1 AA violation on either, on the results page's question or on the privacy page, light and dark.
- The popup covers the top of the question page until the voter chooses or closes it.
- `sessionStorage` comes back when the browser restores a closed tab, so "Don't save" is not complete on a shared computer whose browser is left open.

## Not done

E2E specs of the choice itself: the E2E seeds set `never`, so existing walks are unchanged. The milestone's browser specs must add axe scans of the question pages with `prompt: 'beforeQuestions'` and with `prompt: 'popup'`, each in both themes. The scans need a dataset of their own, as the consent prompt's scan in `voter-prefs-tracking.spec.ts` has, because `AXE_ROUTES` runs on `e2e/base`, which never asks.
