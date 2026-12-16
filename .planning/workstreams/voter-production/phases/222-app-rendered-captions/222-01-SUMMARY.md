---
phase: 222-app-rendered-captions
plan: 01
subsystem: app-shared
tags: [video, captions, zod, i18n, schema]
requires: []
provides:
  - StoredVideoContentSchema, StoredVideoLocaleMapSchema, StoredVideoFieldSchema (+ StoredVideoContent, StoredVideoField types)
  - resolveVideoContent, ResolvedVideoContent, ResolvedVideoCaptions
affects: [222-06 VideoController.load, 222-07 dev-seed video writer]
tech-stack:
  added: []
  patterns: [z.strictObject at every level, key-dispatched union via z.unknown().transform]
key-files:
  created:
    - packages/app-shared/src/data/schemas/storedVideo.schema.ts
    - packages/app-shared/src/data/schemas/storedVideo.schema.test.ts
    - packages/app-shared/src/data/resolveVideoContent.ts
    - packages/app-shared/src/data/resolveVideoContent.test.ts
  modified:
    - packages/app-shared/src/data/schemas/index.ts
    - packages/app-shared/src/index.ts
key-decisions:
  - "D-03 flag named noSpeech (literal true); a noSpeech video needs a non-empty description and must not carry captions"
  - "StoredVideoFieldSchema dispatches on a `sources` key instead of a z.union, so a refused value's issue paths belong to the form it was meant as (`captions`, `fi.captions`)"
  - "Root-relative video URLs exclude `//` and `/\\` (protocol-relative) besides non-http(s) schemes"
  - "An empty-string entry in a caption map stands for a locale without a file and is skipped by resolution; at least one entry must be non-empty"
metrics:
  duration: ~15min
  completed: 2026-12-16
  tasks: 2
  files: 6
---

# Phase 222 Plan 01: Stored video schema and per-locale resolver Summary

One zod 4 schema for `custom_data.video` (caption locale map or legacy string, `noSpeech` + localized description, strict at every level, root-relative/http(s) URL allowlist) and a never-throwing `resolveVideoContent` that picks the locale's whole video, texts and caption file in the order locale, language subtag, default locale, first key, with `lang` taken from the file's key.

## Tasks

| Task | Name | Commit |
| ---- | ---- | ------ |
| 1 | RED: schema and resolver tests (54 cases) | 73a13736c |
| 2 | GREEN: schema, resolver and exports | 4fe01511f |

No refactor commit was needed.

## Verification

- `yarn workspace @openvaa/app-shared test:unit src/data`: 13 files, 275 tests green (RED run failed on the missing modules first).
- `yarn workspace @openvaa/app-shared lint`, `yarn build --filter=@openvaa/app-shared`, `tsc --noEmit -p packages/app-shared`, `yarn assert:comment-hygiene`: all green.
- `z.object(` count in the schema file is 0; `customData.type.ts` untouched.
- No E2E: nothing served consumes the modules yet (delta 0 against `220-full-3`).

## Deviations from Plan

**1. [Rule 3 - Blocking] Data barrel is `src/index.ts`**
- The plan names `packages/app-shared/src/data/index.ts`, which does not exist; the package barrel `packages/app-shared/src/index.ts` exports every `data/*` module, so `resolveVideoContent` is exported there.

**2. [Rule 2 - Security] Protocol-relative URLs refused**
- `//host/x` and `/\host/x` start with `/` but browsers resolve them off-origin; the URL regex excludes both, pinned by a test case for `//evil.example/x.webm`.

**3. [Rule 1 - Design] Field schema dispatches on `sources`**
- A plain `z.union` of the single and per-locale forms reports one `invalid_union` issue at the root, losing the `captions` / `fi…` paths the plan's tests require. The field schema dispatches on the `sources` key (as the plan's contract describes) and forwards the chosen schema's issues. Its declared type is `z.ZodType<StoredVideoField, unknown>`.

The helper schemas (`VideoUrlSchema`, the text and caption schemas) stay module-local to avoid colliding with the private `LocalizedTextSchema` in `nominationReview.schema.ts`.

## Requirement status

VIDEO-06 is left Pending in REQUIREMENTS.md: this plan closes only its data half, and plans 02, 04-08 carry the rest (plan 08 proves it in the browser).

## TDD Gate Compliance

RED `test(222-01)` commit 73a13736c precedes GREEN `feat(222-01)` commit 4fe01511f.

## Known Stubs

None.

## Self-Check: PASSED
