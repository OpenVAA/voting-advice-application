---
phase: 223-front-pages-and-sharing
plan: 10
subsystem: voter-top-bar
tags: [share, web-share-api, clipboard, top-bar, i18n, a11y]
requires: [223-01, 223-09]
provides:
  - ICONS.share (Material round share)
  - TopBarAction 'share' (default 'hide'); the voter layout sets it from header.showShare
  - ShareAction (topBarActions), exported from the folder index and rendered before HelpAction in VoterTopBarActions
  - components.share.button / linkCopied / copyFailed in seven catalogues
affects: [223-12 front-page E2E (header-share, header-share-status), 223-15 CI visual baselines of voter pages (one more header icon)]
tech-stack:
  added: []
  patterns: [Web Share API first with copy fallback; the shared URL built from route names and page.url.origin only]
key-files:
  created:
    - apps/frontend/src/lib/components/icon/svg/material/share.ts
    - apps/frontend/src/lib/dynamic-components/topBarActions/ShareAction.svelte
    - apps/frontend/src/lib/dynamic-components/topBarActions/ShareAction.svelte.test.ts
  modified:
    - apps/frontend/src/lib/components/icon/icons.ts
    - apps/frontend/src/lib/contexts/layout/layoutContext.type.ts
    - apps/frontend/src/lib/contexts/layout/layoutContext.svelte.ts
    - apps/frontend/src/routes/(voters)/+layout.svelte
    - apps/frontend/src/routes/contestant/layout.svelte.test.ts
    - apps/frontend/src/lib/dynamic-components/topBarActions/VoterTopBarActions.svelte
    - apps/frontend/src/lib/dynamic-components/topBarActions/index.ts
    - apps/frontend/src/lib/dynamic-components/topBarActions/TopBarActions.svelte.test.ts
    - apps/frontend/messages/{da,en,et,fi,fr,lb,sv}/components.json
    - apps/frontend/src/lib/types/generated/translationKey.ts
key-decisions:
  - "The status element exists whenever the button does; empty it is `sr-only`, with text it is the toast (`bg-base-100 … shadow text-sm`) under the icon. No animation at all, so nothing to reduce"
  - "A new announcement restarts the 4 s timer; the timer is cleared on destroy"
  - "Only an `AbortError` DOMException counts as a cancel; any other rejection falls through to the copy"
metrics:
  duration: ~30min
  completed: 2026-12-18
  tasks: 2
  files: 21
---

# Phase 223 Plan 10: Share action in the voter top bar Summary

Every Voter App page now shows a share icon before Help while `header.showShare` is on (the default): a press hands the share texts and the absolute localized front-page URL to `navigator.share`, does nothing on a cancel, and otherwise copies that URL and announces "Link copied" (or that copying failed) in a polite status that clears after 4 s; no third-party endpoint and no analytics event.

## Tasks

| Task | Name | Commits |
| ---- | ---- | ------- |
| 1 | The share icon and the top-bar action plumbing | 024eda0f8 (RED, with task 2), 4e6edeb14 (GREEN, with task 2) |
| 2 | ShareAction with its share, copy and announce paths | 024eda0f8 (RED), 4e6edeb14 (GREEN) |

Task 1 was committed with task 2, as the plan directs. No refactor commits were needed.

## Verification

- RED: `ShareAction.svelte.test.ts` failed on the missing component; the top-bar "share follows its action while it is show" case failed (no `header-share`).
- `ShareAction.svelte.test.ts` 8 tests: hidden while off; accessible name `components.share.button` (the icon button's `aria-label`); `navigator.share` called once with `{ title, text, url: 'https://vaa.example.org/fi' }` from a results URL with a query, clipboard untouched, no status; `AbortError` does nothing; another rejection copies and announces; no Web Share API copies, `role="status"` `aria-live="polite"`, text kept at 3999 ms and empty at 4000 ms (fake timers); a failed `writeText` announces `copyFailed`; axe passes with the status shown; no tracking function (`track`, `startPageview`, `submitAllEvents`, `resetAllEvents`, `setPageVisible`) called on any path.
- `TopBarActions.svelte.test.ts`: share follows its action, shown before help.
- Icon, layout context, voter route, i18n tests: 19 files, 3534 tests green; `assert:i18n-catalog-namespaces` 0 violations.
- `grep` gates: `navigator.share` and `clipboard` both in `ShareAction.svelte`; no `track(` and no `http(s)://` URL there; `header.showShare` read inside the voter layout's `useTopBar` effect.
- svelte-check: 0 errors, 0 warnings.
- Lint chain: `turbo run lint`, `eslint tests`, `typecheck:tests`, `turbo run typecheck` without supabase, supabase typecheck with DENO_CERT, all 24 `assert:*` pass.
- `yarn test:unit` (DENO_CERT set): 27/27 tasks green; frontend 512 files, 13701 tests green.
- E2E: none (operator ruling). Expected delta 0 against 222-full-6: no spec counts the header's buttons, and every existing selector is a test id. The share icon now appears on every voter page by default, so the CI visual baselines of voter pages change (plan 15, A10). Plan 12 adds the share browser checks.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 3 - Blocking] Contestant layout test fixture typed as `TopBarSettings`**
- **Found during:** Task 2 (svelte-check)
- **Issue:** `routes/contestant/layout.svelte.test.ts` declares a full `TopBarSettings` literal, which lacked the new required `share` member.
- **Fix:** `share: 'hide'` added to the fixture.
- **Commit:** 4e6edeb14

**2. Test import** — `ShareAction.svelte.test.ts` imports the component file directly rather than the folder index, because the index pulls in the modal code that needs a `matchMedia` stub; it mocks the component context the `Button` reads.

`translations.test.ts` (in the plan's list) needed no change: every new string is translated and none equals the base locale's.

## Threat mitigations

- T-223-05: the URL is `getRoute.current('Home')` made absolute with `page.url.origin`; the test runs from `/fi/results/candidate/abc?answers=secret` and asserts the shared and copied URL is `https://vaa.example.org/fi`.
- T-223-05c: only `navigator.share` and `navigator.clipboard.writeText`; no external URL in the component (grep).
- T-223-05d (accept): no analytics event; the test asserts no tracking function is called, and grep finds no `track(`.

## Self-Check: PASSED

- `share.ts`, `ShareAction.svelte` and its test exist; commits 024eda0f8 and 4e6edeb14 are on the branch.
