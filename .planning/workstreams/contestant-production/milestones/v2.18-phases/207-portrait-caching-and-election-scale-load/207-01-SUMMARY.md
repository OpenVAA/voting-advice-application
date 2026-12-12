---
phase: 207-portrait-caching-and-election-scale-load
plan: 01
subsystem: portraits
tags: [PERF-04, storage, render-endpoint, cache-control, avatar]
requires:
  - "Supabase Storage image transformations (`[storage.image_transformation] enabled = true` locally; Pro plan or above hosted)"
provides:
  - "parseStoredImage fills formats.thumbnail (and urlDark) with the render-endpoint URL, 100x100 cover"
  - "STORED_IMAGE_CACHE_CONTROL = '31536000, immutable' in @openvaa/app-shared, used by uploadEntityImage and dev-seed uploadPortrait"
  - "Avatar: thumbnail -> original -> initials, reset whenever the entity's image changes"
  - "hosted-settings docs bullet on image transformations and the upload lifetime"
affects: [207-02, 207-08, 207-09]
tech-stack:
  added: []
  patterns:
    - "writable $derived (Svelte >= 5.25) for component state that event handlers overwrite and that starts over when an upstream value changes, instead of an $effect reset"
key-files:
  created:
    - apps/frontend/src/lib/components/avatar/Avatar.svelte.test.ts
  modified:
    - apps/frontend/src/lib/api/adapters/supabase/utils/storageUrl.ts
    - apps/frontend/src/lib/api/adapters/supabase/utils/storageUrl.test.ts
    - apps/frontend/src/lib/api/adapters/supabase/dataWriter/supabaseDataWriter.test.ts
    - apps/frontend/src/lib/api/adapters/supabase/utils/entityImageUpload.ts
    - apps/frontend/src/lib/api/adapters/supabase/utils/entityImageUpload.test.ts
    - packages/app-shared/src/data/schemas/storedImage.schema.ts
    - packages/dev-seed/src/supabaseAdminClient.ts
    - packages/dev-seed/tests/supabaseAdminClient.test.ts
    - apps/frontend/src/lib/components/avatar/Avatar.svelte
    - apps/docs/src/routes/(content)/developers-guide/deployment/hosted-settings/+page.md
decisions:
  - "207-01: one rendition size, width=100&height=100&resize=cover, serving both Avatar sizes at 2x DPR; no format param (Storage negotiates WebP from Accept); no srcset"
  - "207-01: STORED_IMAGE_CACHE_CONTROL = '31536000, immutable' lives in packages/app-shared/src/data/schemas/storedImage.schema.ts, exported through the existing schemas barrel; tests pin the literal"
  - "207-01: no backfill of existing objects; staging's existing portraits keep max-age=3600"
  - "207-01: Avatar falls back to the original once before initials; format and load status are writable $deriveds keyed on the entity's image url, so a reused Avatar starts over on a new image"
metrics:
  duration: "about 35 min"
  completed: 2026-12-06
  tasks: 3
  files: 11
---

# Phase 207 Plan 01: Portrait renditions, immutable uploads and the Avatar fallback Summary

Every parsed image now carries `formats.thumbnail` at Storage's render endpoint (`/storage/v1/render/image/public/public-assets/<path>?width=100&height=100&resize=cover`, plus a dark rendition when `pathDark` exists), so Avatar asks for a 100×100 rendition while `url` stays the original for the full-image link. Every new upload, in the app (`uploadEntityImage`, shared by the contestant and admin writers) and in dev-seed (`uploadPortrait`), is stored with `cacheControl: '31536000, immutable'` from one shared constant. Avatar retries the original once when the rendition fails, and shows initials only after the original fails too.

## Decisions recorded (from the plan)

- One rendition size, `width=100&height=100&resize=cover`, serving both Avatar sizes (50 px and 44 px boxes) at 2× DPR; no `format` param (Supabase negotiates WebP from `Accept`); no `srcset`.
- `STORED_IMAGE_CACHE_CONTROL = '31536000, immutable'` in `packages/app-shared/src/data/schemas/storedImage.schema.ts`, exported through the existing `export * from './storedImage.schema'` barrel. Tests pin the literal value, not the import.
- No backfill of existing objects: staging's existing `smoke_` portraits keep `max-age=3600`.
- Avatar fallback adopted: a deployment without image transformations loses no portrait.

## Tasks

| Task | Commits | What |
|---|---|---|
| 1 | `fa94b7f8d` (red), `ba3b0cd60` (green) | `parseStoredImage` builds `formats.thumbnail` from a module constant `THUMBNAIL_RENDITION_QUERY` and an inner `toRenderUrl`; storageUrl tests pin plain, dark, alt and a `getImageUrl` case; the five whole-Image `toEqual`s of `supabaseDataWriter.test.ts` include the format. |
| 2 | `fdee032e0` (red), `4d34de534` (green) | `STORED_IMAGE_CACHE_CONTROL` in app-shared; `entityImageUpload.ts` and dev-seed `supabaseAdminClient.ts` import it by name. |
| 3 | `e74d565c3` (red), `d0ebba6d7` (green) | `Avatar.svelte`: `format={imageFormat}` at both `<Image>` sites, `handleImgError` drops the format once when a thumbnail exists, then sets `'error'`. Docs bullet in hosted-settings "What the repository does not set". |

## Red runs (before each implementation commit)

Task 1, `npx vitest run src/lib/api/adapters/supabase/utils/storageUrl.test.ts` (exit 1):

```
     × converts path to full URL
     × converts pathDark to urlDark
     × includes alt text
     × includes both pathDark and alt when provided
     × serves the thumbnail rendition through getImageUrl and keeps the original as the default format
      Tests  5 failed | 3 passed (8)
-   "formats": {            (expected member missing from the received Image)
```

Task 2, the three upload expectations changed to `'31536000, immutable'`:

```
 FAIL  supabaseDataWriter.test.ts > updateAnswers with File upload > uploads File objects to Storage and replaces with path in answers
 FAIL  entityImageUpload.test.ts > uploadEntityImage > stores the file in public-assets under <project>/<table>/<id>/<uuid>.<ext> and returns that path
      Tests  2 failed | 350 passed (352)
 FAIL  tests/supabaseAdminClient.test.ts > uploadPortrait > uploads to public-assets bucket with 3-segment RLS-compliant path + jpeg contentType + upsert=true + immutable cacheControl
      Tests  1 failed | 11 passed (12)
```

Task 3, `npx vitest run src/lib/components/avatar/` (exit 1):

```
     × falls back to the original image when the thumbnail fails, without showing initials
     × shows initials only after the original fails too
     × keeps the original image once it loads after the fallback
     × links the full image to the original before and after the fallback
     × asks for the thumbnail again when it is given another entity after a fallback
      Tests  5 failed | 2 passed (7)
```

(The two passing cases, "asks for the thumbnail first" and "an image without formats shows the original, then initials", describe behaviour the old Avatar already had for those inputs; they guard it.)

## Checks

| Check | Result |
|---|---|
| storageUrl, parseJsonbColumn, supabaseDataProvider, supabaseDataWriter tests | 495/495 |
| `npx vitest run src/lib/api/adapters/supabase/` | 796 passed, 33 skipped |
| entityImageUpload + supabaseDataWriter; dev-seed `tests/supabaseAdminClient.test.ts` | 352/352; 12/12 |
| avatar + image component tests | 8/8 |
| `yarn workspace @openvaa/app-shared test:unit` | 275/275 |
| `yarn workspace @openvaa/frontend test:unit` | exit 0, 409 files, 11714 passed, 33 skipped |
| `yarn workspace @openvaa/dev-seed test:unit` | exit 0, 74 files, 1174 passed |
| `yarn workspace @openvaa/frontend check` | 0 errors, 0 warnings |
| `yarn assert:comment-hygiene` | 0 violations |
| `TURBO_ENV_MODE=loose yarn lint:check` | exit 0 |
| Acceptance greps | render path 1, query 1 in storageUrl.ts; `format={imageFormat}` 2, `format="thumbnail"` 0 in Avatar.svelte; constant 2 / 3 uses; 7 Avatar cases; docs `render/image` present |

## E2E

No run of its own (phase E2E budget). Browser proof: **pending 207-02**, which records `git diff --stat d0ebba6d7 HEAD -- <files_modified>` and makes the red/green `voter-portrait-cache` and covering `perm-closed-project` runs. Project test-count deltas of this plan against 209-full-2 (973) + 206 deltas (1016): **+0 everywhere**, no title changes.

## Deviations from Plan

1. **[Rule 3 - Blocking] `ImageBase` is not exported by `@openvaa/data`.** The thumbnail object is built inline in the `Image` literal rather than as a typed `ImageBase` local. No behaviour difference.
2. **`parseJsonbColumn.test.ts` and `supabaseDataProvider.test.ts` needed no change.** They assert `.url` with `toBe`, not whole Images with `toEqual`; they pass unchanged. Only `supabaseDataWriter.test.ts` had whole-Image expectations (five).
3. **Reset mechanism (the plan left the choice):** neither an `$effect` nor `{#key}`. `{#key}` would remount the img but not reset component state, and an `$effect` on `avatarData` would rerun on every re-derivation (new object identity) and undo the fallback. Instead `imageUrl = $derived(unwrapEntity(entity).entity.image?.url)` (a string, so equality-stable) feeds two writable `$derived.by`s (`imageStatus`, `imageFormat`) that the handlers overwrite. This also fixes a latent defect: a reused Avatar previously kept `'error'` from a previous entity's image.
4. **Docs placement:** the page has no Storage section; the paragraph is a bullet of "What the repository does not set" (image transformations come with the subscription tier, not from the module).
5. **Commit split:** each TDD task is a `test(...)` red commit followed by a `feat(...)` green commit.

## Operator decisions

None; no entry in `207-OPERATOR-DECISIONS.md`.

## Notes for later plans

- **207-02:** the local render endpoint needs the imgproxy container that `[storage.image_transformation] enabled = true` starts; if `/storage/v1/render/...` answers non-200 locally, Avatar silently shows originals, so the voter-portrait-cache spec should assert the request URL is the render URL and that it returned 200, not just that an img rendered.
- **207-08 / visual:** the opt-in `visual-regression` voter-results baselines (re-captured in 206-09 with seeded portraits) now load renditions instead of originals; resampling may change pixels. Re-capture if that project is run.
- `parseStoredImage` is shared by every image column (election banners, logos, question images), so all of them carry a thumbnail format now; only Avatar requests it, so no other component's request changes.
- Pre-existing lint finding (not touched, `yarn lint:check` passes): `packages/dev-seed/tests/supabaseAdminClient.test.ts:58` func-style and `:128` import-x/first, reported by direct `eslint` on the file.

## Known Stubs

None.

## Self-Check: PASSED

- Files: `Avatar.svelte.test.ts`, `storageUrl.ts`, `storedImage.schema.ts`, `entityImageUpload.ts`, `supabaseAdminClient.ts`, `Avatar.svelte`, hosted-settings `+page.md` all present.
- Commits: `fa94b7f8d`, `ba3b0cd60`, `fdee032e0`, `4d34de534`, `e74d565c3`, `d0ebba6d7` all in `git log`.
