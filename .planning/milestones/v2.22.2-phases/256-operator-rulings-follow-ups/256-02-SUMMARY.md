---
phase: 256-operator-rulings-follow-ups
plan: 02
subsystem: frontend (link text, InfoAnswer), dependencies
tags: [frontend, bundle-size, ssr, tldts, punycode, red-first]
requires:
  - phase: 256
    plan: 01
    provides: "the tip the bundle base was built and measured at (4ba576474)"
  - phase: 254
    plan: 08
    provides: "getLinkText in linkText.ts, the lazy InfoAnswer import, and the bundle figures this plan is set against"
provides:
  - "getLinkText by a heuristic with an in-code set of eleven two-part suffixes, punycode for IDN labels"
  - "InfoAnswer imports getLinkText statically; a link list is in the server-rendered HTML"
  - "InfoAnswer.ssr.test.ts: a server render of a link list"
  - "tldts is no frontend dependency"
affects: [256-05]
tech-stack:
  added: []
  removed: ["tldts (frontend dependency; still locked through tough-cookie)"]
  patterns:
    - "a component's server render tested in vitest with a `// @vitest-environment node` docblock and `render` from `svelte/server`"
key-files:
  created:
    - apps/frontend/src/lib/components/infoAnswer/InfoAnswer.ssr.test.ts
  modified:
    - apps/frontend/src/lib/utils/linkText.ts
    - apps/frontend/src/lib/utils/linkText.test.ts
    - apps/frontend/src/lib/components/infoAnswer/InfoAnswer.svelte
    - apps/frontend/src/lib/components/infoAnswer/InfoAnswer.svelte.test.ts
    - apps/frontend/package.json
    - yarn.lock
    - apps/docs/src/routes/(content)/developers-guide/frontend/components/generated/components/infoAnswer/InfoAnswer/+page.md
    - .planning/todos/pending/2026-12-15-getlinktext-heuristic-without-suffix-list.md
key-decisions:
  - "The two-part suffix set is exactly D-02's eleven entries; each has its own test case"
  - "IPs are rejected on the WHATWG-normalised hostname: a leading `[` (IPv6) or four dotted decimal labels (IPv4, which also covers `0x7f.1` after normalisation)"
  - "The SSR case runs in vitest's node environment through a docblock; svelte/server imported and rendered there, so no build-output fallback was needed"
requirements-completed: [SC-2, SC-5, SC-6]
e2e_test_delta: 0
metrics:
  duration: "about 85 min (the chain run 55 min of it)"
  completed: 2026-12-15
---

# Phase 256 Plan 02: getLinkText without tldts, link lists in the SSR HTML Summary

**`getLinkText` takes the second-to-last host label, or the third-to-last under one of eleven listed two-part suffixes, with `punycode` for IDN labels; `InfoAnswer` imports it statically, so a link list is in the server-rendered HTML; `tldts` left the frontend's dependencies and the client bundle dropped from 910,815 B to 799,129 B gzip, under the D-22 bar of 808,080 B, with no file holding the public suffix list.**

## Tasks

| Task | Name | Commits |
|------|------|---------|
| 1 | Base bundle measurement; the heuristic, red first; tldts out | `e4e114c90` (red), `52306b92e` (green) |
| 2 | InfoAnswer synchronous and on the server; bundle after | `8750e84ae` (red), `563d167c0` (green, with the docs page) |
| 3 | Targeted run, restack note, todo resolution | records commit |

## Task 1

- **Base (D-22), before any edit:** built at `4ba576474` (256-01's tip, clean tree). Recorded in `/tmp/claude-0/s/265529498115/scratchpad/256-02/bundle-base.env`: `BASE_TOTAL_GZIP=910815`, `BASE_PARSER_GZIP=112735`.
- **Red:** the new cases ran against the `tldts` implementation. 20 passed and one failed: `example.gov.pl` gave `Example`, not `Gov`. Every other new case (the eleven listed suffixes, IPv6, `github.io`, `com.`, a single label, the empty labels) already held on `tldts`.
- **Green:** 21 of 21. `linkText.ts` takes `new URL(url).hostname` and rejects an IPv6 literal or a dotted-decimal IPv4 host. It strips trailing dots and one leading `www.`, then picks the label (an empty label gives `undefined`). The suffix set's TSDoc records the `gov.pl` → `Gov` mislabel.
- **Dependencies:** `git grep tldts` over the frontend's sources was empty before removal. The lock diff is the single workspace line `tldts: "npm:^7.0.5"`. `yarn install --immutable` and `yarn dedupe --check` are clean, and `yarn why tldts` lists only `tough-cookie@npm:6.0.2`.

## Task 2

- **Red:** with the lazy component, all 4 sync DOM link-list cases and all 3 SSR cases failed with no anchors. A debug render confirmed the server body was `<!--[--><!--[2--><!--[0--><!--[--><!--]-->…`, the empty `{#await}` pending branch, under `typeof window === 'undefined'`.
- **Green:** 33 of 33 across `src/lib/components/infoAnswer/` and `linkText.test.ts`.
  - The SSR file checks the hrefs, the `getLinkText` labels, that an invalid item is dropped, and that no item injects markup or an `onmouseover` (T-256-05).
  - `check` 0 errors, `lint:check` and `format:check` clean.
- **Docs page:** `yarn docs:components` writes into the gitignored `apps/docs/scripts/.temp/`. The generated InfoAnswer page there differed from the committed route page by exactly the docstring line, so it was copied into place. This is the same single-line change 254-08 committed, and no other docs file changed.

## Bundle (client JS+CSS of `apps/frontend/build/client`, `gzip -9`)

| Build | Total raw | Total gzip | Chunk holding `linkText.ts` | Parser chunk (`zachpomor`) | Route nodes whose static closure holds it |
|-------|-----------|------------|-----------------------------|----------------------------|-------------------------------------------|
| 254-08 before (`f431e8d7a`) | 2,603,587 | 798,058 | 518 / 361 (`links.ts`) | - | - |
| 254-08 eager (`2e3dca165`) | 2,868,932 | 910,636 | 265,863 / 112,888 | same chunk | 25 of 204 |
| 254-08 lazy (`ceb691e25`) | 2,869,602 | 910,980 | 296 / 242 | 265,585 / 112,736, dynamic | 0 of 204 |
| **256-02 base (`4ba576474`)** | 2,870,155 | 910,815 | 265,585 / 112,735 (`linkText.ts`, `punycode` and `tldts` in one dynamic chunk) | same chunk, exactly one file | 0 of 204 (dynamic) |
| **256-02 after (`563d167c0`)** | 2,606,730 | **799,129** | 22,497 / 8,342 (a shared component chunk that also holds InfoAnswer's neighbours; `punycode` and the heuristic are in it) | none | 5 of 204: voter results entity page, voter nominations, contestant protected home, contestant preview, contestant nomination details |

- **Bar (D-22):** 910,815 − 112,735 + 10,000 = **808,080**; the after total is 799,129, 8,951 B under it. The client is 1,071 B above 254-08's "before" figure; that covers `punycode`, the heuristic and code later plans added.
- `vite build` printed no `punycode` deprecation, and neither did the E2E run's dev server: `devserver.log` has 0 matches for `punycode`.

## E2E

**Mapping:**
- `InfoAnswer` renders through `EntityInfo` / `EntityCard` on the voter results and entity details, the voter nominations page, and the contestant preview and nomination pages.
- Specs that drive those routes are in the `voter`, `contestant`, `perm`, `a11y`, `visual` and `voiceover` folders, so the set spans the chain.
- `perm-closed-project`'s closure is all 139 non-probe projects (`e2e-project-graph.mjs`). One chain run covers them, as in 254-08.
- No seeded data has a `linkList` answer, and no spec pins a link text.

| Run | Exit | Void | Total | Passed | Failed | Flaky | Skipped | Did not run | Wall |
|-----|------|------|-------|--------|--------|-------|---------|-------------|------|
| `tests/e2e-runs/256-02-perm-closed-project` | 0 | no | 1034 | 1034 | 0 | 0 | 0 | 0 | 55.3 min (11:05:27Z to 12:00:46Z), restore ok; head `563d167c0` |

**Deltas against `255-final` plus 256-01's zero delta:**
- 139 projects, and every project total is equal.
- The 1034 sorted identities (project, file, suite path, title) are equal, so no title pins changed.
- `e2e_test_delta: 0`. The running expectation stays at 1034 in 139 projects.
- No superseded or `x-` run directory.

## Restack note

Measured with `git diff --name-only origin/akita-ship-wip...origin/<branch>` after fetching the four refs. v2.21 (`feat/admin-content-editing`) and `feat/multi-tenant-foundations` share none of this plan's files. v2.20 (`feat/voter-production-readiness`) shares five:

- **`InfoAnswer.svelte`:** v2.20 still has the pre-254-08 `import { checkUrl, getLinkText } from '#lib/utils/links.ts'`.
  - A restack keeps this branch's `import { checkUrl } from '#lib/utils/links.ts';` + `import { getLinkText } from '#lib/utils/linkText.ts';`.
  - It also keeps `formatLinkListItem(item: string)` with its one-parameter TSDoc, and the plain `{@html sanitizeHtml(question.formatAnswer({ answer, separator: ' ', map: formatLinkListItem }))}` in the link-list branch.
  - It keeps the docstring's "one `<a>` per link," with no SSR caveat.
- **`InfoAnswer.svelte.test.ts`:** keep `import { getLinkText } from '#lib/utils/linkText.ts'` and the synchronous `render(items)` in the link-list cases. There is no `renderLinks` helper and no `async`.
- **254-08's restack instructions for the lazy `{#await import('#lib/utils/linkText.ts')}` block and the `renderLinks` helper are void.**
- **`apps/frontend/package.json` and `yarn.lock`:** v2.20 adds `axe-core` and never had `tldts`. This plan removes `"tldts": "^7.0.5"` and the workspace lock line `tldts: "npm:^7.0.5"`, so the frontend has no `tldts` in either branch. A restack re-runs `yarn install` and `yarn dedupe --check`; the `tldts@npm:^7.0.5` entry stays for `tough-cookie`.
- **The generated InfoAnswer docs page:** regenerate it from the merged docstring (`yarn docs:components`, then copy the page from `apps/docs/scripts/.temp/components/` into the route).
- `InfoAnswer.ssr.test.ts`, `linkText.ts` and `linkText.test.ts` are on no other branch.

## Deviations from Plan

**1. [Rule 3 - Blocking] `yarn docs:components` does not write the route page**
- **Found during:** Task 2
- **Issue:** the script writes to the gitignored `apps/docs/scripts/.temp/components/`. The route page is produced only by `move-generated` within the full `generate:docs`.
- **Fix:** the generated InfoAnswer page was diffed against the committed one; only the docstring line differed, so it was copied into place. No other docs file changed.
- **Commit:** `563d167c0`

No other deviation. The plan's SSR fallback (proving through the built server bundle) was not needed.

## Known Stubs

None.

## Self-Check: PASSED

- The created and modified files exist.
- Commits `e4e114c90`, `52306b92e`, `8750e84ae` and `563d167c0` are in `git log`.
- `tests/e2e-runs/256-02-perm-closed-project` has `wrapper-exit` 0, no void marker, and counts 1034/0/0/0/0.
