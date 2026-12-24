---
phase: 223-front-pages-and-sharing
plan: 09
subsystem: voter-link-previews
tags: [open-graph, twitter-card, share-image, i18n, voter-app]
requires: [223-03, 223-06]
provides:
  - shareImageOf(customization), SHARE_DEFAULT_IMAGE, absoluteUrl(url, origin), ShareImage in apps/frontend/src/lib/utils/shareImage.ts
  - OpenGraphTags (dynamic-components/openGraph), rendered by the voter layout outside the closed-project branch
  - static/images/share-default.png (1200x630 PNG, 228 KB)
  - dynamic.share.title and dynamic.share.description in seven catalogues
affects: [223-10 share button (share texts and front-page URL), 223-12 front-page E2E reads the tags with no script]
tech-stack:
  added: []
  patterns: [head tags built in a component from the app context and page.url.origin, never from a load]
key-files:
  created:
    - apps/frontend/src/lib/utils/shareImage.ts
    - apps/frontend/src/lib/utils/shareImage.test.ts
    - apps/frontend/src/lib/dynamic-components/openGraph/OpenGraphTags.svelte
    - apps/frontend/src/lib/dynamic-components/openGraph/OpenGraphTags.type.ts
    - apps/frontend/src/lib/dynamic-components/openGraph/OpenGraphTags.svelte.test.ts
    - apps/frontend/src/lib/dynamic-components/openGraph/index.ts
    - apps/frontend/static/images/share-default.png
  modified:
    - apps/frontend/src/routes/(voters)/+layout.svelte
    - apps/frontend/src/lib/dynamic-components/README.md
    - apps/frontend/messages/{da,en,et,fi,fr,lb,sv}/dynamic.json
    - apps/frontend/src/lib/types/generated/translationKey.ts
key-decisions:
  - "OpenGraphTags reads getAppContext() (t, getRoute, locale, appCustomization), which the voter context extends; nothing voter-specific is needed"
  - "og:locale is the context's locale code as is (`fi`), as the plan specifies"
  - "An empty or null alt omits og:image:alt; width and height are emitted only for the shipped image"
  - "The shipped image is hero.png at 2x centred on #f5f5f4"
metrics:
  duration: ~25min
  completed: 2026-12-18
  tasks: 2
  files: 18
---

# Phase 223 Plan 09: Link-preview tags on every voter page Summary

Every Voter App page, the closed-project maintenance screen included, now carries server-rendered Open Graph and Twitter card tags: the overridable `dynamic.share.title`/`description` texts, the project's share image (else a non-WebP voter poster, else the shipped 1200x630 `share-default.png`) made absolute against the request origin with its alt, and the bare localized front page as `og:url`.

## Tasks

| Task | Name | Commits |
| ---- | ---- | ------- |
| 1 | The image fallback, the static image and the share keys | 5cd4838f0 (RED), fe169db42 (GREEN) |
| 2 | The head tags on every voter page | 211d92928 (RED), 98adf4742 (GREEN) |

No refactor commits were needed.

## Verification

- RED runs: task 1 failed on the missing module; task 2 failed on the missing component.
- `shareImage.test.ts` 7 tests; `OpenGraphTags.svelte.test.ts` 5 tests (SSR render: all twelve tags with a share image, no trace of the current URL's path or query, shipped image absolute with width 1200 and height 630 and no alt, poster fallback with alt, a `"<script>` title stays literal in both title tags); i18n 3456 tests green; `assert:i18n-catalog-namespaces` 0 violations.
- `identify`: `1200 630 PNG`, 228013 bytes (< 300 KB).
- `grep -c "<OpenGraphTags" (voters)/+layout.svelte` = 1, before `{#if !appSettings.projectClosed}`; no commit of the plan touches a `+layout.ts`, `+layout.server.ts` or `+page.ts`.
- svelte-check: 0 errors, 0 warnings.
- Lint chain: `turbo run lint`, `eslint tests`, `typecheck:tests`, `turbo run typecheck` without supabase, supabase typecheck with DENO_CERT, all 24 `assert:*` pass.
- `yarn test:unit` (DENO_CERT set): 27/27 tasks green; frontend 511 files, 13685 tests green.
- E2E: none (operator ruling). Expected delta 0 against 222-full-6: the tags add head content only; no spec counts `<meta>` tags. Plan 12 reads them with no script.

## Deviations from Plan

**1. Context accessor** — the component reads `getAppContext()` rather than `getVoterContext()`: every member it uses is on the app context (the voter context extends it), and the mount test mocks the one module. Behaviour is the same under the voter layout.

**2. [Rule 2 - Docs] dynamic-components README** gained an `OpenGraphTags` row, as the folder's table lists its components (98adf4742).

`translations.test.ts` (in the plan's list) needed no change: every new string is translated, none equals the base locale's.

## Threat mitigations

- T-223-06: every value is a bound attribute (no `{@html}`); the `"<script>` case asserts the raw head holds no `<script>` and the decoded attribute is the literal text.
- T-223-05: `og:url` is `getRoute.current('Home')` made absolute; the test renders under `/fi/results/candidate?answers=secret` and asserts neither `secret` nor `results` appears.
- T-223-06b: the origin is `page.url.origin`, which adapter-node takes from `ORIGIN` in production (documented in the component's docstring).

## Self-Check: PASSED

- All seven created files exist; commits 5cd4838f0, fe169db42, 211d92928, 98adf4742 are on the branch.
