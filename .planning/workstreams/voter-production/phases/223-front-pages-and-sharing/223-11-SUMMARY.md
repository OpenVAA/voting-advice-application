---
phase: 223-front-pages-and-sharing
plan: 11
subsystem: admin-branding-editor
tags: [branding, admin-app, partner-logos, forms, a11y, i18n]
requires: [223-08, 223-10]
provides:
  - PartnerLogoForm (one entry; shared Input for every file, the alt text and the link; posts savePartnerLogo, removes stored dark and locale images via removePartnerLogoImage)
  - PartnerLogoList (ordered entries with previews, Edit, Move up/down, Remove; Add disabled at the limit with the reason shown)
  - PARTNER_LOGO_LIMITS, PARTNER_LOGO_MAX_BYTES, partnerLogoTypes, partnerLogoTypesText, partnerLogoMaxSizeText in imageSlotInfo.ts (pinned to PARTNER_LOGO_RULES)
  - the branding page's fourth group `branding-partner-logos` with its head, Reset, notices, refusals and move focus
  - adminApp.branding.partnerLogos.* (34 strings incl. a plural) in seven catalogues
  - apps/frontend/src/lib/admin/branding/components/README.md
affects: [223-13 editor E2E (test ids below), 223-15 full run (perm-branding-editor axe scan and 320 px check now cover the new group)]
tech-stack:
  added: []
  patterns: [inputs tied to the save form by `form` and hidden fields so removal confirmations sit beside them, one form open at a time, focus restored by entry id after a reload]
key-files:
  created:
    - apps/frontend/src/lib/admin/branding/components/PartnerLogoForm.svelte
    - apps/frontend/src/lib/admin/branding/components/PartnerLogoForm.type.ts
    - apps/frontend/src/lib/admin/branding/components/PartnerLogoForm.svelte.test.ts
    - apps/frontend/src/lib/admin/branding/components/PartnerLogoList.svelte
    - apps/frontend/src/lib/admin/branding/components/PartnerLogoList.type.ts
    - apps/frontend/src/lib/admin/branding/components/PartnerLogoList.svelte.test.ts
    - apps/frontend/src/lib/admin/branding/components/README.md
  modified:
    - apps/frontend/src/lib/admin/branding/components/index.ts
    - apps/frontend/src/lib/admin/branding/components/imageSlotInfo.ts
    - apps/frontend/src/lib/admin/branding/components/imageSlotInfo.test.ts
    - apps/frontend/src/routes/admin/(protected)/branding/+page.svelte
    - apps/frontend/src/routes/admin/(protected)/branding/page.svelte.test.ts
    - apps/frontend/messages/{da,en,et,fi,fr,lb,sv}/adminApp.branding.json
    - apps/frontend/src/lib/types/generated/translationKey.ts
key-decisions:
  - "Followed the plan over the UI-SPEC where they differ: entries are a read-only list with Edit swapping in the form (not always-open fieldsets), and Move up/down are absent at the ends (not disabled)"
  - "A partner refusal is recognised by the action name (savePartnerLogo), not by `entry`, because a new entry's refusal carries no entry id"
  - "The fileSize refusal states 128 kB when the posted file is an SVG (by type or .svg name), else 512 kB"
  - "A landed savePartnerLogo bumps generations.partnerLogos, which closes the open form; moves and removals do not re-key the list"
  - "The dark preview image in the list has an empty alt (it repeats the light one); the light preview carries the alt of the current locale, or empty with a visible No alternative text note"
  - "fi `partnerLogos.light` is 'Logokuva' (the plan's 'Logo' equals the base string and the translations test refuses it)"
metrics:
  duration: ~60min
  completed: 2026-12-18
  tasks: 2
  files: 21
---

# Phase 223 Plan 11: Partner logos in the branding editor Summary

The branding page gains a fourth group, Partner logos, after Images: an ordered list in which an administrator adds (up to 12, the limit stated when reached), edits, reorders and removes partner logos, each with light and dark images, per-language replacements in a disclosure, alt text and a link, all through the shared `Input`; every result is announced in the page's status line, a refused file names its input and the partner limits, and a move keeps focus on the moved entry.

## Tasks

| Task | Name | Commits |
| ---- | ---- | ------- |
| 1 | PartnerLogoForm and PartnerLogoList components | 24d0527b2 (RED), bbb8902de (GREEN) |
| 2 | The page's Partner logos group | 8a6ed11d5 (RED), 1714b2e42 (GREEN) |

No refactor commits were needed.

## Test ids (for plan 13)

`branding-partner-logos` (section), `branding-partnerLogos-state`, `branding-reset-partnerLogos`, `branding-partner-logos-list`, `branding-partner-logos-empty`, `branding-partner-logo` (`data-partner-id`), `branding-partner-logo-edit|up|down|remove` (`-remove-confirm` inline), `branding-partner-logo-add`, `branding-partner-logo-limit`, `branding-partner-logo-form` (the save `<form>`), `branding-partner-logo-save|cancel`, `branding-partner-logo-file-<light|dark|locale-<code>-light|dark>`, `branding-partner-logo-locales` (`<details>`), `branding-partner-logo-alt`, `branding-partner-logo-href`, `branding-partner-logo-remove-<dark|locale-<code>|locale-<code>-dark>`.

## Verification

- RED: both component files failed on the missing components (29 tests); the page file failed its 15 new partner tests (19 old passed).
- Component tests: PartnerLogoForm (new: action/enctype/version/no id/required light; partner `accept` and the fileInfo line on all 16 file inputs; dark enabled after a light file; locale disclosure labelled by language; alt per locale and href posted; Cancel; stored: id/alt/href posted, previews in their schemes; dark and locale removal after confirmation, none for an image not held; Save blocked and described; `aria-busy` while pending; axe light and dark for new and stored); PartnerLogoList (empty; order, previews, alt, noAlt, link; moves absent at the ends and named with the position; move and remove posts; Edit/Cancel swap with focus return; one form at a time; Add disabled at the limit with the reason; only the moving entry busy; axe with 0, 1 and 3 entries in light and dark). 29 tests.
- `imageSlotInfo.test.ts`: partner types and limits equal `PARTNER_LOGO_RULES`; text in the locale.
- Page test: four headings; section order; empty state without Reset; three entries counted with Reset and axe; each of the four notices; save closes the form; only the moving entry busy; a partner `fileSize` refusal names `locale.fi.light` by its label with 512 kB; an SVG named by file with 128 kB; a `fileType` refusal with `entry` lists PNG, JPEG, WebP, or SVG; move focus (same button, and the other one at an end); remove falls back to the heading; blocking both ways. 34 tests.
- Branding, server branding and i18n suites: 25 files, 3827 tests green; `assert:i18n-catalog-namespaces` 0 violations (1412 keys).
- Grep: `type="file"` 0, `type="text-multilingual"` 1, `type="url"` 1 in PartnerLogoForm.svelte; `partnerLogos` 21 times in `+page.svelte`.
- svelte-check: 0 errors, 0 warnings. Lint chain (turbo lint, eslint tests, typecheck:tests, turbo typecheck without supabase, supabase typecheck with DENO_CERT, all 24 asserts): pass.
- `yarn test:unit` (DENO_CERT set): 27/27 tasks green; frontend 514 files, 13812 tests green.
- E2E: none (operator ruling). Expected delta 0 against 222-full-6: no spec counts the editor's sections, headings or forms; `perm-branding-editor`'s axe scan (light and dark) and 320 px overflow check now also cover the new group, which on that project shows only the empty note and Add. Plan 13 adds the partner editor E2E.

## Deviations from Plan

**1. `type="image"` grep count** — the acceptance asks for at least 3 literal `type="image"` in PartnerLogoForm.svelte; it has 1, inside one `fileField` snippet rendered for all 16 file inputs (light, dark, and a light and dark per supported locale). Every file field is the shared `Input type="image"`, which is the criterion's intent; duplicating the markup three times only to meet the count was not done.

**2. Required light file** — the image `Input` shows the required badge but does not set `aria-required` on its file input (its documented behaviour), so the test asserts the badge.

**3. [Rule 2 - Missing] Partner limits pinned** — `imageSlotInfo.ts` gained the partner types and limits with a test against the server's `PARTNER_LOGO_RULES`, so the editor's stated limits cannot drift from the server's (bbb8902de).

**4. README** — `components/README.md` did not exist; created with a row per branding component.

**5. Extra strings** — besides the plan's list: `info` (group info line), `entry` ("Partner logo {position}"), `new` (new form legend), `removeImageConfirm`; `current.custom` is a plural; `limitReached` takes `{max}`.

`translations.test.ts` needed no allowlist entry (the one identical string was retranslated).

## Threat mitigations

- T-223-11-01: the link is a URL `Input` with `validate={false}` posting as typed; plan 08's `isWebUrl` check on the server refuses non-http(s).
- T-223-11-02 (accept): Add is disabled at 12 as UX; the action and schema enforce the limit.
- T-223-11-03: previews are `<img>` of public storage URLs; SVGs are sanitised on upload (plan 08).

## Self-Check: PASSED

- All seven created files exist; commits 24d0527b2, bbb8902de, 8a6ed11d5, 1714b2e42 are on the branch.
