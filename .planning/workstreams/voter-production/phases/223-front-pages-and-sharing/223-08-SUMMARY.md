---
phase: 223-front-pages-and-sharing
plan: 08
subsystem: admin-branding-editor
tags: [branding, admin-app, server-actions, uploads, partner-logos, i18n]
requires: [223-01]
provides:
  - BRANDING_GROUPS.images with adminPoster and shareImage; BRANDING_GROUPS.partnerLogos
  - IMAGE_SLOT_RULES.adminPoster (posters' rule), IMAGE_SLOT_RULES.shareImage (PNG/JPEG 2 MiB), PARTNER_LOGO_RULES, PARTNER_LOGO_FORM_MAX_BYTES, checkImageUpload('partnerLogo', …)
  - referencedBrandingPaths walks partnerLogos (path, pathDark, byLocale.*.path/pathDark)
  - BrandingPartnerLogoSummary; BrandingPageData.partnerLogos; customized.partnerLogos
  - BrandingNotice partnerLogoSaved | partnerLogoMoved | partnerLogoRemoved | resetPartnerLogos (catalogue strings in seven locales); BrandingActionFailure file.entry
  - partnerLogoActions.ts: savePartnerLogo, movePartnerLogo, removePartnerLogo, removePartnerLogoImage; route actions of the same names behind requireBrandingEditor
  - exported save helpers of brandingActions.ts: readForSave, uploadAndCommit, commit, refused, uploadedFileOf, textOf, altOf, CurrentBranding, PendingObject
  - editor UI: adminPoster and shareImage ImageSlots (alt per locale; share image accepts PNG/JPEG only) with names and info lines in seven catalogues
affects: [223-11 partner logo list UI (posts to these actions, page notices already mapped), 223-13 E2E of the editor]
tech-stack:
  added: []
  patterns: [one partner entry per request addressed by uuid id, raw stored list read leniently and the whole row validated before upload]
key-files:
  created:
    - apps/frontend/src/lib/server/branding/partnerLogoActions.ts
    - apps/frontend/src/lib/server/branding/partnerLogoActions.test.ts
  modified:
    - apps/frontend/src/lib/admin/branding/brandingGroups.ts
    - apps/frontend/src/lib/admin/branding/brandingGroups.test.ts
    - apps/frontend/src/lib/admin/branding/brandingAction.type.ts
    - apps/frontend/src/lib/server/branding/brandingUpload.ts
    - apps/frontend/src/lib/server/branding/brandingUpload.test.ts
    - apps/frontend/src/lib/server/branding/bodySizeLimit.test.ts
    - apps/frontend/src/lib/server/branding/brandingActions.ts
    - apps/frontend/src/lib/server/branding/brandingActions.test.ts
    - apps/frontend/src/routes/admin/(protected)/branding/+page.server.ts
    - apps/frontend/src/routes/admin/(protected)/branding/page.server.test.ts
    - apps/frontend/src/routes/admin/(protected)/branding/+page.svelte
    - apps/frontend/src/routes/admin/(protected)/branding/page.svelte.test.ts
    - apps/frontend/src/lib/admin/branding/components/imageSlotInfo.ts
    - apps/frontend/src/lib/admin/branding/components/imageSlotInfo.test.ts
    - apps/frontend/src/lib/admin/branding/components/ImageSlot.svelte
    - apps/frontend/src/lib/admin/branding/components/ImageSlot.type.ts
    - apps/frontend/src/lib/admin/branding/components/ImageSlot.svelte.test.ts
    - apps/frontend/messages/{da,en,et,fi,fr,lb,sv}/adminApp.branding.json
    - apps/frontend/src/lib/types/generated/translationKey.ts
key-decisions:
  - "removePartnerLogoImage answers the existing `imageRemoved` notice; removing a variant the entry does not hold (no dark, no image for the locale) answers `invalid`"
  - "Removing the last partner logo drops the `partnerLogos` member, so `customized.partnerLogos` turns false (an empty list is never stored)"
  - "A file refusal names `entry` only for an update; a new entry has no id the client knows"
  - "The stored list is read leniently (plain-object entries); the whole row is validated with validateStoredCustomization before any upload, so an out-of-shape stored entry is refused as `invalid` of the group"
  - "isWebUrl stays unexported from the app-shared root: the frontend relies on validateStoredCustomization for the href check"
metrics:
  duration: ~45min
  completed: 2026-12-18
  tasks: 3
  files: 28
---

# Phase 223 Plan 08: Branding editor server for the new slots and partner logos Summary

The branding editor's server saves and removes the admin poster and the link preview image (PNG/JPEG up to 2 MiB) like the posters, and a new `partnerLogoActions.ts` creates, updates, reorders and removes partner logos one entry per request with the editor's 220 safety order (gate, version check before any file is read, magic-byte and size checks, whole-row validation, upload last, clean-up after the write); the editor UI shows the two new image slots, labelled in seven locales.

## Tasks

| Task | Name | Commits |
| ---- | ---- | ------- |
| 1 | Groups, upload rules, path collection and the new image slots | b63817d58 (RED), 0eb32860a (GREEN) |
| 2 | Partner logo actions and their routes | 817bd4eb5 (RED), faedee09e (GREEN) |
| 3 | The two new image slots in the editor's browser side | f61e37122 (RED), abc66ff19 (GREEN) |

No refactor commits were needed.

## Verification

- RED runs: task 1 failed 16 tests over 4 files; task 2 failed on the missing module and 9 route tests; task 3 failed its 7 new tests.
- Branding server, admin branding, route and i18n tests: 23 files, 3701 tests green; `partnerLogoActions.test.ts` 32 tests.
- `grep -c "requireBrandingEditor(event)" +page.server.ts` = 9; `shareImage: { png: 2 * MIB, jpeg: 2 * MIB }` present; each of the seven catalogues holds the four new slot keys.
- `yarn workspace @openvaa/frontend check`: 0 errors, 0 warnings.
- Lint chain: `turbo run lint` 14/14, `eslint tests` 0 errors (1 pre-existing warning), `typecheck:tests` 0, `turbo run typecheck` without supabase 24/24, supabase typecheck with DENO_CERT 0, all 24 `assert:*` pass.
- `yarn test:unit` (DENO_CERT set): 27/27 tasks green; frontend 505 files, 13640 tests green.
- E2E: none (operator ruling). Expected delta 0 against 222-full-6: the editor page gains two image slots and the server four actions, but no spec counts the editor's image forms (the vitest page test does, updated 4 -> 6); plan 13 adds the editor E2E.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 3 - Blocking] The branding page's records keyed by group and notice**
- **Found during:** Task 1 (svelte-check)
- **Issue:** `+page.svelte` types `GROUP_KEYS`, `generations` and `NOTICE_KEYS` as total records over `BrandingGroup`/`BrandingNotice`; the new group and notices broke the build. The page is plan 11's file.
- **Fix:** `GROUPS` is a const tuple and `GROUP_KEYS`/`groupHead` are keyed by the shown groups only (plan 11 adds the partner logos section and its keys); `generations` gains `partnerLogos: 0`; `NOTICE_KEYS` maps the four new notices to `adminApp.branding.notices.*`, whose strings (plan 11's texts: "Partner logo saved." etc.) were added in seven catalogues now.
- **Files modified:** `+page.svelte`, the seven `adminApp.branding.json`, `translationKey.ts`
- **Commit:** 0eb32860a

**2. [Rule 3 - Blocking] The page test's editor data**
- **Found during:** Task 1
- **Issue:** `page.svelte.test.ts`'s `editorData` lacked the two new image summaries, `partnerLogos` and `customized.partnerLogos`, and pinned four image forms.
- **Fix:** fixture extended, the count pinned at six, and a case that a saved link preview image is named in the notice.
- **Commits:** 0eb32860a, abc66ff19

**3. [Rule 2 - Missing] `ImageSlot.type.ts` docstring** named "a front page image" for the alt text; updated with the `ImageSlot.svelte` docstring (abc66ff19).

Between the task 1 and task 3 commits the `imageSlotInfo` pin test and svelte-check were red on the two missing slot entries, as the plan expected.

## Threat mitigations

- T-223-04: `requireBrandingEditor` runs before the form read in all four new actions; route tests for each (gate first, form unread on denial).
- T-223-04b: every partner file goes through `checkImageUpload('partnerLogo', …)` (magic bytes, per-type size, SVG sanitiser); `PARTNER_LOGO_FORM_MAX_BYTES <= BRANDING_FORM_MAX_BYTES` guard test, `BODY_SIZE_LIMIT=11M` unchanged.
- T-223-01: a `javascript:` href is refused as `invalid` at `partnerLogos.<i>.href` by `validateStoredCustomization`, nothing uploaded.
- T-223-04e: a stale version answers 409 before any file is read (spy on `File.arrayBuffer`).
- T-223-04f: `referencedBrandingPaths` collects partner paths; saving the colours and resetting the images keep every partner file (tests).

## Self-Check: PASSED

- `partnerLogoActions.ts` and its test exist; commits b63817d58, 0eb32860a, 817bd4eb5, faedee09e, f61e37122, abc66ff19 are on the branch.
