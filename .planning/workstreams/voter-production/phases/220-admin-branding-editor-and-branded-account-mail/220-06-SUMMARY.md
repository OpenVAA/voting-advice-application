---
phase: 220-admin-branding-editor-and-branded-account-mail
plan: 06
subsystem: frontend (admin branding building blocks), Dockerfile
tags: [branding, admin, svg, dompurify, uploads, woff2, body-size-limit]
status: complete
requires:
  - 220-01 (`readWoff2Metrics` on the Node-only `@openvaa/app-shared/fonts` subpath)
  - 220-05
provides:
  - "`#lib/admin/branding/themeForm.ts`: `themeInputFromFields`, `themeFormValues`, `themeFieldName`, `overrideFieldName`, `ThemeFormValues`, `ThemeFieldError`, `DarkMode`"
  - "`#lib/admin/branding/brandingGroups.ts`: `BRANDING_GROUPS`, `BrandingGroup`, `groupOfMember`, `issuesOutsideGroup`, `IMAGE_SLOTS`, `ImageSlot`"
  - "`#lib/server/branding/sanitizeSvg.ts`: `sanitizeSvg`, `isSvgDocument`"
  - "`#lib/server/branding/brandingUpload.ts`: `detectFileType`, `IMAGE_SLOT_RULES`, `checkImageUpload`, `FONT_SLOTS`, `describeFontUpload`, `brandingPrefix`, `brandingObjectPath`, `BRANDING_CONTENT_TYPES`, `referencedBrandingPaths`, `BRANDING_FORM_MAX_BYTES`"
  - "`ENV BODY_SIZE_LIMIT=11M` in the production stage of `apps/frontend/Dockerfile`, guarded by `bodySizeLimit.test.ts`"
affects: [220-07, 220-08, 220-09, 220-10]
tech-stack:
  added: []
  patterns:
    - "SVG upload: strict XML parse -> DOMPurify (own instance on its own jsdom window) on the parsed node -> XMLSerializer -> re-parse and post-check; the decision is taken on the output only"
    - "A Dockerfile ENV value pinned by a unit test that parses it the way its consumer (adapter-node) does"
key-files:
  created:
    - apps/frontend/src/lib/admin/branding/themeForm.ts
    - apps/frontend/src/lib/admin/branding/themeForm.test.ts
    - apps/frontend/src/lib/admin/branding/brandingGroups.ts
    - apps/frontend/src/lib/admin/branding/brandingGroups.test.ts
    - apps/frontend/src/lib/server/branding/sanitizeSvg.ts
    - apps/frontend/src/lib/server/branding/sanitizeSvg.test.ts
    - apps/frontend/src/lib/server/branding/brandingUpload.ts
    - apps/frontend/src/lib/server/branding/brandingUpload.test.ts
    - apps/frontend/src/lib/server/branding/jsdom.d.ts
    - apps/frontend/src/lib/server/branding/bodySizeLimit.test.ts
  modified:
    - apps/frontend/Dockerfile
    - apps/frontend/package.json
decisions:
  - "220-06: the SVG input is parsed as strict XML (`image/svg+xml`) and handed to DOMPurify as a node in its default HTML mode, not with `PARSER_MEDIA_TYPE: 'application/xhtml+xml'`: in XHTML mode DOMPurify matches its lower-case allowlist case-sensitively and drops `viewBox`, `linearGradient`, `gradientUnits` and every other camel-cased SVG name (measured on the dev-seed logo). The output is serialised with jsdom's `XMLSerializer`, which writes `xmlns` (and `xmlns:xlink` when used) itself (RESEARCH A4 resolved: the XMLSerializer path was needed)"
  - "220-06: `<use>` is added to DOMPurify's tags so same-document `<use href=\"#id\">` in exported logos survives; the post-check refuses any `href` that does not start with `#`"
  - "220-06: the post-check refuses rather than repairs: external `href`, `url(` other than `url(#…)` (whitespace, control characters and case ignored), `javascript:`, `on*` attributes, a `style` attribute with `\\`, `@import` or `expression(`, any non-SVG-namespace element, `script`/`style`/`foreignObject`, stray text outside the root, and a root with nothing but `title`/`desc`/`metadata`. A source declaring `<!ENTITY` is refused unparsed"
  - "220-06: jsdom (already in the tree, the runtime dependency of isomorphic-dompurify) moves from the frontend's devDependencies to its dependencies, because server code now imports it; it ships no types, so `jsdom.d.ts` declares the one constructor used. yarn.lock is unchanged"
  - "220-06: `describeFontUpload` refuses an oversize woff2 with `fileSize` (naming the slot) and a wrong signature or unreadable file with `fontFile`, both before or instead of reading metrics; the 400+700/variable rule and the overlap rule stay with `validateStoredCustomization`"
  - "220-06: the infra task definition sets no `BODY_SIZE_LIMIT` (its container environment is the env reference's value list, which does not name it), so the image's ENV applies in ECS; docker-compose.dev.yml sets none either. No infra change"
metrics:
  duration: about 20 min
  completed: 2026-12-15
  tasks: 3 of 3
  files: 12
---

# Phase 220 Plan 06: Branding form mapping, SVG sanitiser, upload rules and BODY_SIZE_LIMIT Summary

Plans 08 to 10 build on these blocks, and each one is unit-tested on its own. `themeInputFromFields` turns the colour form's fields (`{scheme}.{key}`, `{scheme}.overrides.{key}`, `darkMode`) into the `ThemeInput` that both the browser grid and the form action evaluate. `themeFormValues` prefills those fields from the stored theme, or from `staticSettings.colors` when nothing is stored. `brandingGroups.ts` maps the editor's three groups to the customization members each one saves, for the per-group save gate (D-11). On the server side, `sanitizeSvg` cleans logo and favicon SVGs with DOMPurify and then decides on the re-parsed output. `brandingUpload.ts` tells a file's type from its bytes only, applies each slot's type and size limits, describes a woff2 set as stored faces with the regular face's metrics before anything is uploaded, builds `<project>/project/branding/<uuid>.<ext>` paths, and lists the paths a customization references. `BRANDING_FORM_MAX_BYTES` (10.25 MiB) is the largest form body. The production image now sets `ENV BODY_SIZE_LIMIT=11M`, and a unit test fails when that value drops below `BRANDING_FORM_MAX_BYTES`.

## Tasks

| Task | Name | Commits | Files |
|------|------|---------|-------|
| 1 | themeForm and brandingGroups | b326be37e (red), ffe797631 (green) | `src/lib/admin/branding/{themeForm,brandingGroups}{,.test}.ts` |
| 2 | SVG sanitiser and upload rules | 40c58bffd (red), f554c59b4 (green) | `src/lib/server/branding/{sanitizeSvg,brandingUpload}{,.test}.ts`, `jsdom.d.ts`, `package.json` |
| 3 | BODY_SIZE_LIMIT and its guard | 0195628ca | `apps/frontend/Dockerfile`, `src/lib/server/branding/bodySizeLimit.test.ts` |

## Verification

- RED: both test commits failed on the missing modules (`Test Files 2 failed`) before their implementations.
- `vitest run src/lib/admin/branding src/lib/server/branding`: 5 files, 67 tests green (themeForm 10, brandingGroups 5, sanitizeSvg 25, brandingUpload 24, bodySizeLimit 3).
- Sanitiser corpus: 13 malicious cases plus the benign dev-seed `logo.svg` and a gradient/`use` case. Outcomes: script, root `onload`, shape `onclick`, `foreignObject`, `xlink:href="javascript:"`, `<style>@import` and `<animate to="javascript:">` are cleaned (the payload is gone from the output). `<use href="https://…">`, `<image href="data:…">`, `style="fill:url(https://…)"`, `fill="url('https://…')"`, `<a href="https://…">` and an `<!ENTITY>` declaration are refused. Plain text, an html root, an svg without the SVG namespace, malformed XML, an empty svg, an svg that is empty once sanitised, and an empty string are all refused. The logo keeps `xmlns`, `viewBox="0 0 240 64"`, its rect, path and text.
- Guard check: with `ENV BODY_SIZE_LIMIT=512K` set temporarily (not committed), `admits the largest branding form` failed with `expected 524288 to be greater than or equal to 10747904`. Restored to `11M`: green.
- Acceptance greps: no `server`, `$env` or `node:` in the two browser-safe modules. 0 `luminance|calcContrast` in `themeForm.ts`, 0 `DOMPurify.removed`, 0 `file.type|.name.endsWith|mimetype` in `brandingUpload.ts`, 1 `@openvaa/app-shared/fonts`, 1 `ENV BODY_SIZE_LIMIT=`.
- Gates: `yarn build` 0. `yarn lint:check` 0. `yarn format:check` 0. `yarn assert:comment-hygiene` 0. Frontend `check` 0 errors, 0 warnings. `yarn test:unit` 27/27 tasks; the frontend has 447 files passed and 1 skipped, 12718 tests passed and 33 skipped. The dev-seed `ciDockerImageBuildGate` passed. `yarn install --immutable` passed after the dependency move.

## E2E

E2E deltas: none (no served change). No route imports these modules yet, and the dev server, which E2E uses, enforces no body limit. Moving jsdom between dependency sections changes nothing that is served. No run was made, as the plan specifies. The production body-limit check stays in 220-VALIDATION.md § Manual-Only.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 1 - Bug] The plan's DOMPurify options dropped camel-cased SVG names**
- **Found during:** Task 2 (prototype before the RED tests)
- **Issue:** `PARSER_MEDIA_TYPE: 'application/xhtml+xml'` with `NAMESPACE` set to SVG made DOMPurify drop `viewBox`, `role`, `linearGradient` and its stops' parent, and every `<use>`. A sanitised logo would lose its scaling and gradients. An XML prolog plus DOCTYPE produced an empty result.
- **Fix:** The source is parsed as strict XML with jsdom's `DOMParser`, and the parsed root is handed to DOMPurify, which keeps the real node names and matches its allowlist against them lower-cased. The output is serialised with `XMLSerializer`. The planned FORBID_TAGS, the SVG profiles and the output post-check are kept, and `<use>` is added for same-document use only.
- **Files modified:** `apps/frontend/src/lib/server/branding/sanitizeSvg.ts`
- **Commit:** f554c59b4

**2. [Rule 3 - Blocking] No DOMParser or XMLSerializer is exposed by isomorphic-dompurify**
- **Issue:** isomorphic-dompurify keeps its jsdom window private. Documents built by DOMParser have no `defaultView`, so the window cannot be reached through DOMPurify's results. jsdom was a frontend devDependency and ships no types.
- **Fix:** `sanitizeSvg.ts` creates one jsdom window lazily and a DOMPurify instance of its own on it, which also keeps the global instance's hooks and config out. jsdom moved to the frontend's `dependencies` (same range, `^30.1.1`; yarn.lock unchanged). `jsdom.d.ts` declares the `JSDOM` constructor and `window`. No new package was added.
- **Files modified:** `apps/frontend/package.json`, `apps/frontend/src/lib/server/branding/jsdom.d.ts`
- **Commit:** f554c59b4

**3. [Rule 2 - Missing critical] Defence additions to the planned post-check and helpers**
- An `<!ENTITY` declaration is refused before parsing (entity-expansion DoS).
- `on*` attributes, a `style` attribute with `\`, `@import` or `expression(`, and stray text outside the root are refused.
- `brandingPrefix` and `brandingObjectPath` throw unless the project id is a lowercase UUID (T-220-03).
- `checkImageUpload` refuses a file larger than the slot's largest limit before detecting its type, so no oversize text is parsed (T-220-06).

## Deferred Issues

- `infra/local/check-proxy-sigterm.sh:57` still says "the adapter's BODY_SIZE_LIMIT of 512K". The claim it makes (that every test body is far below the limit) still holds at 11M, but the number is stale. The operator asked that `infra/` not be edited here, so this is left for the docs plan (220-13) or an infra pass.

## Threat Flags

None beyond the plan's register. T-220-01, -03, -06, -13 and -20 are mitigated as planned. T-220-SV stays accepted.

## Known Stubs

None.

## Self-Check: PASSED

- All 12 created/modified files are present.
- Commits b326be37e, ffe797631, 40c58bffd, f554c59b4 and 0195628ca are on `feat/voter-production-readiness`.
