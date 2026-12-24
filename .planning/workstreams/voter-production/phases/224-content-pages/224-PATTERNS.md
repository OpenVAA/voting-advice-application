# Phase 224: Content Pages - Pattern Map

Written by the plan-phase session (no pattern-mapper subagent was available). Each new or changed file is mapped to its closest analog in the tree at 7a53bd313.

| New / changed file | Role | Closest analog | What to copy |
|--------------------|------|----------------|--------------|
| `packages/app-shared/src/data/schemas/storedImage.schema.ts` (+ `StoredLocalizedImageSchema`, `StoredLocalizedPosterSchema`) | stored shape | same file's `StoredPosterSchema` (`.extend`), `storedPartnerLogo.schema.ts` `StoredPartnerLogoImageSchema` | `z.strictObject`, nested strict `focalPoint`, TSDoc per field, exported type |
| `packages/app-shared/src/data/utils/pickLocaleImage.ts` (+ test) | pure helper | `parsePartnerLogos.ts:24` rule; `data/utils/isPlainObject.ts` layout | one exported function with TSDoc, generic over the image shape |
| `packages/app-shared/src/data/schemas/storedContentPages.schema.ts` (+ test) | stored shape | `storedPartnerLogo.schema.ts` (own file, strict at every level, docblock "Stored, not application") | `z.discriminatedUnion('type', [z.strictObject(...)])`, one rejection test per level |
| `storedCustomization.schema.ts` (+ `pages`) | stored shape | its `partnerLogos` member and divergence list | optional member, docblock divergence 11 and strictness list |
| `storedSettings.schema.ts` (+ `about`, `info`) | stored settings | `frontPage` member | strict object of optional booleans, docblock list of objects with a rejection case |
| `settings/dynamicSettings.type.ts`, `dynamicSettings.ts` | defaults | `frontPage` | TSDoc per member, defaults `true` |
| `apps/frontend/src/lib/utils/sanitize.ts` (+ `sanitizeContentHtml`) | sanitiser | same file's `sanitizeHtml` | dedicated DOMPurify instance, explicit config object, TSDoc |
| `apps/frontend/src/lib/utils/markdown.ts` (+ test) | renderer | `lib/utils/sanitize.ts` | small pure util, module-level `new Marked(...)` instance |
| `apps/frontend/src/lib/components/markdown/Markdown.svelte`, `Markdown.type.ts`, `index.ts` (+ `.svelte.test.ts`) | base component | `lib/components/heroEmoji/` (tiny presentational component), `PosterImage` | `@component` docstring, `.type.ts` extending `SvelteHTMLElements['div']`, `concatClass`, mount test with axe |
| `apps/frontend/messages/<7>/about.json` | catalogue | same files | Markdown values with the same visible text |
| `apps/frontend/src/lib/contexts/app/appCustomization.type.ts` (+ `pages`, `ResolvedPageHero`) | app type | `PartnerLogo` type in same file | TSDoc per member |
| `apps/frontend/src/lib/api/adapters/supabase/utils/parseContentPages.ts` (+ test) | derive step | `parsePartnerLogos.ts`, `storageUrl.ts` `parseStoredPoster` | storage path → URL through `toPublicAssetUrl`, `getLocalized` for alt |
| `supabaseDataProvider.ts` `resolveCustomization` | provider | its `partnerLogos` line | one line per member |
| `apps/frontend/src/lib/dynamic-components/pageHero/PageHero.svelte`, `.type.ts`, `index.ts` (+ test) | dynamic component | `partnerLogos/PartnerLogoStrip.svelte` (reads customization), question category page's `$effect(() => video.load(...))` | read `appCtx` in place, `getLayoutContext().video`, `data-testid`, mount + axe test |
| `routes/(voters)/{about,info,privacy,intro}/+page.svelte` | pages | themselves | replace `HeroEmoji` with `PageHero`, `{@html sanitizeHtml(t(...))}` with `<Markdown text={t(...)} />` |
| `routes/(voters)/(located)/results/[[electionTab]]/+layout.svelte` | layout | itself | same replacements; no change to any `load` |
| route mount tests (`(voters)/about/page.svelte.test.ts` etc.) | mount tests | `routes/(voters)/page.svelte.test.ts` | context stubs, settings overrides |
| `lib/admin/branding/brandingGroups.ts` (+ `pages`, `PAGE_HERO_SLOTS`) | groups | same file | group → members, slot list, type |
| `lib/server/branding/pageHeroActions.ts` (+ test) | form actions | `partnerLogoActions.ts` | `readForSave`, `checkImageUpload`, `brandingObjectPath`, `altOf`, `uploadAndCommit`, `commit`; refusals with issue paths |
| `lib/server/branding/brandingUpload.ts` (+ page hero rule, `referencedBrandingPaths`) | upload rules | `IMAGE_SLOT_RULES`, partner logo path loop | rule entry, nested path collection |
| `lib/server/branding/brandingActions.ts` (`loadBranding`, `RESET_NOTICES`, notices) | loader | its `images` and `partnerLogos` summaries | `imageSummary` for each page hero |
| `routes/admin/(protected)/branding/+page.server.ts` | actions | `savePartnerLogo` entries | `requireBrandingEditor` then `respond(...)` |
| `lib/admin/branding/components/ImageSlot.svelte`, `ImageSlot.type.ts`, `imageSlotInfo.ts` | editor UI | same files | widened slot type, action names by slot kind, labels and limits per slot |
| `routes/admin/(protected)/branding/+page.svelte` | editor page | its Images section | section, group head, notices |
| `apps/frontend/messages/<7>/adminApp.branding.json` | catalogue | same files | new keys in all 7 |
| `apps/docs/src/routes/(content)/developers-guide/configuration/app-customization/+page.md`, `publishers-guide/app-settings/+page.md` | docs | their partner-logo and front-page sections | member tables, examples |
| throwaway `tests/tests/specs/perm/224-content-pages.throwaway.spec.ts` (not committed; parked copy under the phase dir) | throwaway E2E | `perm-front-page.spec.ts` writer tests (`SupabaseAdminClient`, `finally` restore) | write `customization.pages` and settings, assert, restore |
