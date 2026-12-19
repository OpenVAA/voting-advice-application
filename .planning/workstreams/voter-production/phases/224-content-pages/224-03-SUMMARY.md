---
phase: 224-content-pages
plan: 03
subsystem: frontend
tags: [markdown, marked, dompurify, sanitisation, xss]
requires: [224-01]
provides:
  - marked 18.4.1 (exact pin, apps/frontend dependencies)
  - sanitizeContentHtml
  - renderMarkdown
  - Markdown base component
affects: [224-05, 224-06, 224-09]
tech-stack:
  added: [marked@18.4.1]
  patterns: [per-call DOMPurify hook added and removed around one sanitize call]
key-files:
  created:
    - apps/frontend/src/lib/utils/markdown.ts
    - apps/frontend/src/lib/utils/markdown.test.ts
    - apps/frontend/src/lib/components/markdown/Markdown.svelte
    - apps/frontend/src/lib/components/markdown/Markdown.type.ts
    - apps/frontend/src/lib/components/markdown/index.ts
    - apps/frontend/src/lib/components/markdown/Markdown.svelte.test.ts
  modified:
    - apps/frontend/package.json
    - yarn.lock
    - apps/frontend/src/lib/utils/sanitize.ts
    - apps/frontend/src/lib/utils/sanitize.test.ts
key-decisions:
  - "The link hook is added to the shared isomorphic-dompurify instance for one sanitize call and removed in finally, instead of a second DOMPurify instance: isomorphic-dompurify exposes no window to build one on the server"
  - "Headings shift down one level (h1 -> h2), clamped at h4, so an author's top heading stays a heading under the page's own h1"
metrics:
  duration: 25 min
  completed: 2026-12-19
---

# Phase 224 Plan 03: Markdown render path Summary

This plan adds `marked@18.4.1` with an exact pin, and builds `renderMarkdown` on it. `renderMarkdown` shifts headings down one level, turns images into their alt text and sends raw HTML to a tight allow-list. The allow-list is `sanitizeContentHtml`, which forces `rel="noopener noreferrer"` on every link. A small `Markdown` component renders a text through this path.

## What was built

- **Dependency:** `"marked": "18.4.1"` in `apps/frontend` `dependencies`. The lockfile gains only marked's own entry and the workspace's dependency line, and `yarn install --immutable` passes.
- **`sanitizeContentHtml`** (`sanitize.ts`):
  - It allows `h2`-`h4`, `p`, `ul`, `ol`, `li`, `a`, `strong`, `em`, `b`, `i`, `br` and `blockquote`, the attributes `href`/`rel`/`target`, no data attributes, and links to `http:`, `https:`, `mailto:`, `tel:`, a root-relative path or a fragment. Protocol-relative links are refused.
  - An `afterSanitizeAttributes` hook sets `rel` on every link, sets `target="_blank"` on absolute http(s) links and removes any other `target`.
  - `sanitizeHtml` is unchanged; a test calls it after a content sanitise and confirms it still keeps `<img>` and adds no `rel`.
- **`renderMarkdown`** (`markdown.ts`): a module-level `new Marked({ gfm: true, breaks: false, async: false })`, with renderer overrides for `heading` (depth + 1, at most 4) and `image` (escaped alt). Raw HTML keeps marked's default handling, as Kalle's verdict asks, and the result always passes `sanitizeContentHtml`. Nothing calls `marked.use` or `setOptions`.
- **`Markdown`** (`lib/components/markdown/`): `<div {...concatClass(restProps, '')}>{@html renderMarkdown(text)}</div>`, with an `@component` docstring.

## Deviations from Plan

1. **[Rule 3 - Blocking] A per-call hook instead of a dedicated instance.** isomorphic-dompurify's server build keeps its jsdom window private. A second instance would need the frontend to import `jsdom` itself on the server and `window` on the client. So `sanitizeContentHtml` adds its hook, runs one synchronous `sanitize` with the content config, and removes the hook in `finally`. No other call can run while the hook is in place, and the `sanitizeHtml`-unchanged test proves nothing leaks. The plan's grep criterion "`DOMPurify.addHook` matches nothing" therefore does not hold; `addHook` still appears exactly once. Threat T-224-06 stays mitigated.
2. **[Verdict] Raw HTML sanitised.** There is no `html` renderer override. The payload table runs in sanitise mode, and allowed raw tags such as `<strong>` survive.
3. **[Rule 1] Heading shift added** (224-SPIKE.md P1 finding): `# Top` renders `<h2>Top</h2>` rather than loose text.
4. **[Rule 1] Node check in the hook.** The first version checked `instanceof` against the node's window, but DOMPurify's working document has none, so `defaultView` is null. The hook now checks `nodeName === 'A'`. ESLint's `func-style` rule also required a function declaration.

## TDD Gate Compliance

Red commit c9df25a28 `test(224-03)` comes before the green commit 297a13dc2 `feat(224-03)`.

## Verification

- `vitest run src/lib/utils/sanitize.test.ts src/lib/utils/markdown.test.ts src/lib/components/markdown`: 57 tests green, including the axe run.
- `yarn workspace @openvaa/frontend check`: 0 errors, 0 warnings. ESLint on the touched files is clean. `assert:unit-coverage`, `assert:comment-hygiene` and `assert:declared-imports` pass.
- No page uses the path yet. Nothing served changes, no E2E run, delta 0.

## Flags for Kalle's localized-images branch

None of these changed: storedImage, storedCustomization or staticSettings schemas, ImageSlot.svelte, brandingActions.ts, brandingUpload.ts, the provider's customization resolution, account mail settings.

## Self-Check: PASSED

All created files exist; commits 8f7d969d6, c9df25a28 and 297a13dc2 are in `git log`.
