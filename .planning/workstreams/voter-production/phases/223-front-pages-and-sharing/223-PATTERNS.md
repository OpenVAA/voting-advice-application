# Phase 223: Front Pages and Sharing - Pattern Map

Written by the plan-phase session (no pattern-mapper subagent was available). Each new or changed file is mapped to its closest analog in the tree at 382ee4833.

| New / changed file | Role | Closest analog | What to copy |
|--------------------|------|----------------|--------------|
| `packages/app-shared/src/data/schemas/storedCustomization.schema.ts` (+ `adminPoster`, `shareImage`, `partnerLogos`) | stored shape | same file's `poster`/`favicon` members; `storedImage.schema.ts` `StoredPosterSchema` | top-level optional members, `z.strictObject` at every level, docblock divergence list |
| `storedCustomization.schema.test.ts` | rejection tests | its `describe('rejects an unknown key inside each branding member')` | one unknown-key case per new object level |
| `storedSettings.schema.ts` (+ `header.showShare`, `frontPage`) | stored settings | `header` and `video` members | strict object, optional booleans, the docblock's list of objects with a rejection case |
| `apps/supabase/supabase/migrations/00035_public_posters.sql` | migration | `00033_public_branding.sql` | header block WHAT IT CHANGES / WHAT IT LEAVES, full `CREATE OR REPLACE`, unchanged grant |
| `tests/database/38-get-public-app-settings.test.sql` | pgTAP | same file's branding cases | `is(...)` on the answer's `customization` member; bump `plan (36)` |
| `apps/frontend/src/lib/api/adapters/supabase/utils/parsePartnerLogos.ts` | derive step | `parseStoredPoster` (`utils/storageUrl.ts` area) | storage path → URL via `PUBLIC_SUPABASE_URL`, `getLocalized` for alt |
| `apps/frontend/src/lib/routes/introContinueRoute.ts` | pure route helper | `usesSingleConstituencyGroup` in `#lib/routes` | pure function over `{ appSettings, constituencyGroups }` |
| `apps/frontend/src/lib/dynamic-components/introSteps/IntroSteps.svelte` | dynamic component | the `<ol>` in `(voters)/intro/+page.svelte` | `@component` docstring, `.type.ts`, `index.ts`, `concatClass`, read `voterCtx.X` |
| `apps/frontend/src/lib/dynamic-components/partnerLogos/PartnerLogoStrip.svelte` | dynamic component | `appLogo/AppLogo.svelte` | `<picture>` by `prefers-color-scheme`, alt fallback, `AppLogo.svelte.test.ts` mount + axe |
| `apps/frontend/src/lib/utils/shareImage.ts` | pure helper | `lib/utils/color/staticTheme.ts` style of small typed utils | pure function + unit test |
| `apps/frontend/src/lib/dynamic-components/openGraph/OpenGraphTags.svelte` | head tags | `routes/+layout.svelte` `<svelte:head>` branding block | `<svelte:head>` with `meta` tags, read context in place |
| `apps/frontend/src/lib/dynamic-components/topBarActions/ShareAction.svelte` | top-bar action | `HelpAction.svelte` + `lib/admin/contestants/components/CopyableValue.svelte` | `topBarSettings.current.actions.<x> === 'show'` gate; clipboard + polite status |
| `apps/frontend/src/lib/components/icon/svg/material/share.ts` | icon | any `svg/material/*.ts` | `export default '<path …/>'` and an `ICONS` entry |
| `routes/admin/login/+page.svelte` | page | `contestant/login/+page.svelte` hero snippet | `PosterImage src={…?.url ?? fallback} srcDark alt` |
| `lib/admin/branding/brandingGroups.ts` | groups | same file | add members and the `partnerLogos` group |
| `lib/server/branding/brandingActions.ts` (+ partner actions) | form actions | `saveImage`, `removeImage`, `uploadAndCommit`, `commit` | read-for-save, 409, check files, validate whole row, upload, commit, cleanup |
| `lib/server/branding/brandingUpload.ts` | upload rules | `IMAGE_SLOT_RULES`, `referencedBrandingPaths` | per-slot limits; path collection |
| `lib/admin/branding/components/PartnerLogoList.svelte`, `PartnerLogoForm.svelte` | editor UI | `ImageSlot.svelte` | inputs bound to a form by `form=` attribute, hidden remove forms, `ButtonWithConfirmation`, `blockedReasonId` |
| `routes/admin/(protected)/branding/+page.svelte` | editor page | same file's Images section | group section, enhance callback, notices |
| `packages/dev-seed/src/brandingAssets.ts` | template refs | same file's `TemplatePosterRef` and `resolveBrandingAssets` image loop | asset ref → stored path |
| `packages/dev-seed/src/templates/e2e/perm/perm-front-page.ts` | template | `perm-branding.ts` | `buildMinimal` + `settingsOverlay` + `customization` |
| `tests/tests/specs/perm/perm-front-page.spec.ts` (+ setup/teardown) | E2E triad | `perm-branding.spec.ts`, `setup/perm/perm-branding.setup.ts`, `perm-branding.teardown.ts` | template seeding, `brandingUrlsOf`, scheme loops, axe helper |
| `tests/playwright.config.ts` | project graph | `PERM_CHAIN` entries | `{ name: 'perm-front-page' }` with a one-line comment |
