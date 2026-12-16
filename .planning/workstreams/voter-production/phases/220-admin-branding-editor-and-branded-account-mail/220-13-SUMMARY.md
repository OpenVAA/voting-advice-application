---
phase: 220-admin-branding-editor-and-branded-account-mail
plan: 13
subsystem: docs, admin branding editor, shared Input
tags: [branding, docs, human-review, e2e, full-run]
status: complete
requires:
  - 220-01..220-12
provides:
  - "Docs: the branding editor (developers' App customization, publishers' App settings), branded account mail, deployment's BODY_SIZE_LIMIT and PUBLIC_ASSETS_URL"
  - "Shared `Input` image kind: `accept`, `imageFit`, `imageInfo`, `form`; every branding image slot uses it"
  - "Poster alt edited through the shared `text-multilingual` Input"
affects: []
key-files:
  modified:
    - apps/docs/src/routes/(content)/developers-guide/configuration/app-customization/+page.md
    - apps/docs/src/routes/(content)/publishers-guide/app-settings/+page.md
    - apps/docs/src/routes/(content)/developers-guide/deployment/+page.md
    - apps/frontend/src/lib/components/input/Input.svelte
    - apps/frontend/src/lib/components/input/Input.type.ts
    - apps/frontend/src/lib/components/input/parts/ImagePart.svelte
    - apps/frontend/src/lib/admin/branding/components/ImageSlot.svelte
    - apps/frontend/src/lib/admin/branding/components/ColourForm.svelte
    - apps/frontend/src/routes/admin/(protected)/branding/+page.svelte
    - tests/tests/specs/perm/perm-branding-editor.spec.ts
commits: [b55715420, b8ec30786, 390efe925, 6fd908be0, 2657c36ff]
---

# 220-13 Summary

**Task 1 (docs)** b55715420. **Task 2 (human check)**: screenshots of the editor (light, dark, 320 px), the contrast refusal, the voter pages and the branded mail in Mailpit. Kalle's review asked for the shared Inputs: every image slot now uses the image `Input` (each variant previewed whole in its own scheme), and the poster alt the `text-multilingual` Input (390efe925, 6fd908be0). The squeezed file input was fixed first (b8ec30786). The colour form's preview-background callback and four catalogue keys went with the old fields.

**Defect found by the targeted run:** the poster alt typed into the editor was lost when the page data reloaded after an earlier save (the alt was a `$derived` of `current.alt`, recomputed on every new `current`). It is now derived from the stored alt's content (2657c36ff), with a unit test red without the fix.

**Task 3 (full run)** at 2657c36ff:
- `220-13-perm-branding-editor` exit 1 (poster alt), `-2` stopped by the tool's time limit, `-3` green 420/420.
- `220-full` exit 9 (edge container stopped by a manual mail check), `220-full-2` stopped for the review changes.
- **`220-full-3` green 1085/1085, 147 projects, exit 0, no void marker.** Equal to `220-12-perm-closed-project` (1085/147) = `219-full-2` (1059/141) + the `perm-branding-editor` and `perm-branding-mail` triads (+6 projects, +26 tests: 220-11 +15, 220-12 +11). No other project differs, no title renamed.
- `yarn test:unit` green. `test:db` 86 files / 3922 tests green on a reset database; on the database the E2E runs had used, 66 and 67 count audit rows across all projects and saw the E2E project's six `link.copy` rows (test isolation, not this phase).
