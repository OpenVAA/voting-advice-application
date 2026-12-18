# Phase 223: Front Pages and Sharing - Research

**Researched:** 2026-12-18
**Domain:** SvelteKit voter/contestant/admin entry pages, app-shared stored customization and settings, Supabase public settings RPC, Admin branding editor, Open Graph, Web Share API
**Confidence:** HIGH for the code seams (read from the tree at 382ee4833); MEDIUM for crawler behaviour (from platform documentation, not measured)

Research ran inline in the planning session (no researcher subagent was available to it); every claim below names the file it was read from.

## Summary

Almost every seam this phase needs already exists. The voter front page (`apps/frontend/src/routes/(voters)/+page.svelte`) already renders the poster pair through `PosterImage`, the title from `dynamic.appName` and the ingress from `dynamic.frontPage.ingress`, with the `voter-home*` test ids, and `translationOverrides` already reach every `t()` call through `routes/+layout.ts` (`setOverrides`). FRONT-01 is therefore mostly a contract to keep; the new work is the steps list (FRONT-02), the logo strip (FRONT-03), the admin poster and public posters (FRONT-04), and sharing (BAR-05).

The election data the steps list needs is loaded app-wide by `routes/+layout.ts` and pushed into `dataRoot` by an effect in `routes/+layout.svelte`, so the front page can read `voterCtx.electionsSelectable`, `voterCtx.constituenciesSelectable` and `usesSingleConstituencyGroup` exactly as `/intro` does. As on `/intro`, the list renders only after hydration (`dataRoot.elections.length > 0`), because effects do not run during SSR.

The branding store (`app_settings.customization`) is validated by the strict `StoredCustomizationSchema` and read with `parseWithPartialPreserve`, which drops a failing top-level member alone. New members (`adminPoster`, `shareImage`, `partnerLogos`) are added top-level and strict at every level. Settings go into `StoredSettingsSchema` (strict, every member optional, merged over `dynamicSettings` defaults) and `DynamicSettings`.

A project closed for voters answers no settings row to anon; the adapter then reads `get_public_app_settings` (`apps/supabase/supabase/schema/106-app-settings.sql`, last redefined in migration `00033_public_branding.sql`), which answers five branding members and deliberately not the posters. D-07 reverses that for the three posters: a new migration `00035_public_posters.sql`, the schema file, the 301 comment, pgTAP 38 and `PUBLIC_CUSTOMIZATION_KEYS` in `supabaseDataProvider.ts`.

**Primary recommendation:** follow the 219/220 shape exactly: app-shared schema first (with rejection tests), then the migration, then the adapter derive step, then dev-seed refs, then the UI, then the editor's server actions and UI, then E2E in one new `perm-front-page` triad plus extensions of `perm-branding-editor` and `perm-closed-project`.

## User Constraints (from CONTEXT.md)

### Locked Decisions
- Branding lives in `app_settings.customization`, strict `StoredCustomizationSchema` on write, dropped member by member on read (219). New members top-level, strict at every level, each with a rejection test.
- A poster is a light image plus an optional dark one via `<picture media="(prefers-color-scheme: dark)">` (`PosterImage.svelte`); alt per locale (220 D-12).
- The header carries no image; the share action goes in the voter top-bar actions snippet (218).
- Saving branding is live, no draft; only `project.edit_app_settings` holders save (220).
- Every image upload uses `Input type="image"`, every per-locale text `Input type="text-multilingual"`.
- D-01: keep `dynamic.appName`, `dynamic.frontPage.ingress`, `dynamic.frontPage.startButton`, overridable through `translationOverrides`; add share title/description as translation keys; no new text store; keep `voter-home`, `voter-home-start`, `voter-home-info-link`, `voter-home-about-link`.
- D-02: one shared steps component used by `/intro` and the front page, shown on the front page behind a setting, rendered only once election data has loaded.
- D-03: two independent booleans in `app_settings.settings`, both default off; skip on makes Start go where Intro's Continue would; `/intro` stays reachable.
- D-04: ordered `partnerLogos` array: image (light, optional dark), optional replacement image per locale, per-locale alt, optional link; on the Voter App front page.
- D-05: `shareImage` slot, recommend 1200x630 without enforcing, PNG or JPEG only; fallback `shareImage` → voter `poster` → shipped static image; OG and Twitter tags server-rendered on every Voter App page, absolute URLs from `ORIGIN`; title/description from D-01's keys.
- D-06: top-bar icon on every voter page behind `header.showShare` (default on); `navigator.share` where available, else copy the link and announce "Link copied" in a live region; shared URL is the front page in the current locale; no third-party endpoints.
- D-07: `adminPoster` (fallback `/images/hero-admin.png`) on the Admin login; Contestant login keeps `contestantPoster`; both show the project's logo; new migration extends `get_public_app_settings` with `poster`, `contestantPoster`, `adminPoster` plus pgTAP, comment updated; building a customisable closed screen is out of scope.
- D-08: the editor gains `adminPoster` and `shareImage` slots and a partner-logo list editor (add/remove/reorder); settings and texts are set by import, dev-seed or overrides in this phase.

### Claude's Discretion
Setting names, component boundaries, the static fallback share image, the logo strip's responsive layout, test-fixture shape.

### Deferred Ideas (OUT OF SCOPE)
Content model for About/Info/Privacy and the intro video (224); BAR-03/BAR-04; an Admin App editor for dynamic settings; an editor preview of voter pages; a customisable closed screen.

## Phase Requirements

| ID | Description | Research Support |
|----|-------------|------------------|
| FRONT-01 | Front page on the branding store: hero, poster pair, title, intro text; keeps the `data-testid` contract | Already rendered by `(voters)/+page.svelte`; overrides reach it via `setOverrides` in `routes/+layout.ts`; E2E proves override + contract |
| FRONT-02 | Steps list on the front page; Start can skip `/intro` (L10) | `/intro` steps logic in `(voters)/intro/+page.svelte`; `usesSingleConstituencyGroup` in `#lib/routes`; settings via `StoredSettingsSchema` |
| FRONT-03 | Partner logo strip per locale with alts (F9) | New `partnerLogos` member; derive per locale in `resolveCustomization`; editor list in `/admin/branding` |
| FRONT-04 | Contestant/Admin front and login pages: logo, poster pair, admin poster | `contestant/login/+page.svelte` already uses `contestantPoster`; `admin/login/+page.svelte` hard-codes `/images/hero-admin.png`; header `AppLogo` on both; `get_public_app_settings` needs the posters |
| BAR-05 | Share from the top bar (Web Share API / copy fallback); OG title, description, image | `VoterTopBarActions.svelte` + `TopBarAction` union in `layoutContext.type.ts`; head tags in `(voters)/+layout.svelte` |

## Architectural Responsibility Map

| Capability | Primary Tier | Secondary Tier | Rationale |
|------------|-------------|----------------|-----------|
| Stored shapes and settings defaults | app-shared | — | One schema for writer (dev-seed, editor) and reader (adapter) |
| Public posters before launch | Database (definer RPC) | Frontend adapter | RLS hides the row from anon on a closed project; only the RPC can answer |
| Per-locale logo choice, URL resolution | Frontend adapter (derive step) | — | Same place posters resolve alt and storage URLs today |
| OG tags | Frontend SSR (voter layout head) | — | Crawlers do not run scripts |
| Share action | Browser (top-bar component) | — | `navigator.share` / Clipboard are browser APIs |
| Editor uploads and validation | Frontend server (form actions) | Storage | 220 pattern: check, validate whole row, upload, commit, clean up |

## Findings

### 1. Front page and `/intro` (FRONT-01, FRONT-02)
- `(voters)/+page.svelte` uses `getAppContext()`; it must switch to `getVoterContext()` to read `electionsSelectable`/`constituenciesSelectable` (voter context is initialised by `(voters)/+layout.svelte`). Read them as `voterCtx.X` (Context Destructuring Rule).
- `/intro` computes `constituencyFirst = !!usesSingleConstituencyGroup({ appSettings, constituencyGroups: voterCtx.dataRoot.constituencyGroups })` and links Continue to `Constituencies` or `Elections`. Extract both the step list and the continue target: a dynamic component `IntroSteps` (`lib/dynamic-components/introSteps/`) and a pure helper `introContinueRoute(...)` returning `'Constituencies' | 'Elections'` in `lib/routes/` (unit-tested), used by `/intro`'s Continue and the front page's Start when the skip setting is on.
- The list wording stays on `dynamic.intro.list.*` (overridable), so both pages say the same thing.
- SSR: `dataRoot` is filled by an effect, so with no script the list is absent and `constituencyFirst` is false (Start links to `Elections`). This is `/intro`'s behaviour today and the Elections page's own load decides further redirects.

### 2. Settings (D-03, D-06)
- `StoredSettingsSchema` (`packages/app-shared/src/data/schemas/storedSettings.schema.ts`) is strict at every level, every member optional, with an unknown-key rejection test per object. `header` is a strict object with `showFeedback`, `showHelp`, `background`; add `showShare: z.boolean().optional()`.
- New top-level `frontPage: z.strictObject({ showSteps, skipIntro })` (both optional booleans). Defaults in `dynamicSettings.ts`: `header.showShare: true`, `frontPage: { showSteps: false, skipIntro: false }`. Type docs in `dynamicSettings.type.ts`.
- dev-seed Pass 0b parses every template's settings with `StoredSettingsSchema`, so the template can carry the new keys once plan 01 lands.

### 3. Customization members (D-04, D-05, D-07)
- `StoredPosterSchema` (`storedImage.schema.ts`) = `StoredImageSchema` with localized `alt`. Use it for `adminPoster` and `shareImage` (so the share image can carry an `og:image:alt` per locale).
- `partnerLogos`: `z.array(StoredPartnerLogoSchema).max(12)`; entry strict: `path`, optional `pathDark`, optional `byLocale: z.record(z.string(), z.strictObject({ path, pathDark? }))`, optional localized `alt`, optional `href` (http/https URL only; reuse the safe-URL check in `packages/app-shared/src/settings/cssSafe.schema.ts` if it fits, else a `URL`-parse refine). One bad entry drops the whole `partnerLogos` member on read (partial preserve is per top-level member); the write side refuses it with its path.
- The app type `AppCustomization` (`apps/frontend/src/lib/contexts/app/appCustomization.type.ts`) gains `adminPoster?: Image`, `shareImage?: Image`, `partnerLogos?: Array<PartnerLogo>` where `PartnerLogo = { url: string; urlDark?: string; alt: string; href?: string }`, already resolved for the request's locale (locale replacement, then the default image; alt by `getLocalized` with the project default locale).
- Divergence list in the schema's docblock grows (9: `partnerLogos` stored per locale, resolved per request).

### 4. Public posters (D-07)
- `get_public_app_settings` builds `customization` with `jsonb_build_object` from per-member `CASE` columns. Add `poster`, `contestantPoster`, `adminPoster` (and `shareImage`, see assumption A2) with the publisher-logo rule (object or JSON null as stored, else `"invalid"`).
- Files: `apps/supabase/supabase/schema/106-app-settings.sql` (function + comment: "the translation overrides and the FAQ may hold content not yet published"; posters no longer excluded), `schema/301-auth-functions.sql` line ~45 census comment ("five fixed branding members" → the new count), new `migrations/00035_public_posters.sql` (CREATE OR REPLACE with the header block used by 00033), `tests/database/38-get-public-app-settings.test.sql` (extend; bump `plan(N)`), `07-rpc-security.test.sql` unchanged (signature unchanged).
- Frontend: `PUBLIC_CUSTOMIZATION_KEYS` in `supabaseDataProvider.ts` and the docblocks of `storedPublicCustomization` and `_getAppCustomization`.
- `yarn db:types`: the function returns `jsonb`, so `packages/supabase-types` should not change; run it and record "no diff".

### 5. Open Graph (D-05)
- `ORIGIN` is a private env var (`apps/frontend/src/env.ts`, required by `lib/server/startup/requiredEnv.ts`). Under adapter-node, SvelteKit takes `url.origin` from `ORIGIN`, so `page.url.origin` during SSR equals `ORIGIN` in production and the request origin in dev. Reading `page.url` in a layout component is not a load read, so the `(located)` invariant is untouched; the root server load must keep reading no URL (it runs once per document).
- Head tags in `(voters)/+layout.svelte` `<svelte:head>` (outside the `projectClosed` branch, so a closed project still previews): `og:type website`, `og:site_name` (`dynamic.appName`), `og:title`/`twitter:title` (`dynamic.share.title`), `og:description`/`twitter:description`/`meta name=description` (`dynamic.share.description`), `og:url` (front page in the current locale), `og:image` + `og:image:alt`, `og:locale`, `twitter:card summary_large_image`.
- Image fallback as a pure helper `shareImageOf(customization)`: `shareImage` (only PNG/JPEG are accepted on upload) → `poster` unless its URL ends `.webp` → `/images/share-default.png` (1200x630, committed; made with ImageMagick from the shipped hero art: tooling only, no dependency). Relative URLs are made absolute with the origin; storage URLs are already absolute (`constants.PUBLIC_SUPABASE_URL`).
- Crawlers (Facebook, LinkedIn, Slack, WhatsApp, X) read only server HTML, ignore WebP/SVG, and WhatsApp drops large images (keep the static image small, under 300 KB).

### 6. Share action (D-06)
- `TopBarAction` (`layoutContext.type.ts`) gains `'share'`; default `'hide'` in `layoutContext.svelte.ts`; `(voters)/+layout.svelte` adds `share: appSettings.header.showShare ? 'show' : 'hide'` to its `useTopBar` effect (same pattern as help/feedback).
- `ShareAction.svelte` in `lib/dynamic-components/topBarActions/` (exported from its `index.ts`, rendered by `VoterTopBarActions.svelte` before `HelpAction`): `Button variant="icon" icon="share"`, text `components.share.button`. URL = `new URL(getRoute.current('Home'), page.url.origin).href` (`buildRoute` localizes through Paraglide's `localizeHref`). `navigator.share({ title, text, url })` when `typeof navigator.share === 'function'`; `AbortError` does nothing; any other rejection falls back to copying. Copy via `navigator.clipboard.writeText`; status in a `role="status"` polite region (pattern: `lib/admin/contestants/components/CopyableValue.svelte`), cleared after a few seconds; failure says so.
- Icon: add Material round `share` to `lib/components/icon/svg/material/share.ts` and `ICONS.share` (follow the file's header instructions).
- No analytics event (assumption A8).

### 7. Login pages (FRONT-04)
- Header `AppLogo` (inside the menu button, `aria-hidden`) shows the project logo on every page of all three apps, both login pages included; `perm-closed-project` already asserts it (`expectHeaderLogo`).
- `admin/login/+page.svelte`: `<PosterImage src="/images/hero-admin.png" />` → `src={ctx.appCustomization.current.adminPoster?.url ?? '/images/hero-admin.png'}`, `srcDark`, `alt`.

### 8. Branding editor (D-08)
- `BRANDING_GROUPS.images` (`lib/admin/branding/brandingGroups.ts`) gains `adminPoster`, `shareImage`; a new group `partnerLogos: ['partnerLogos']`.
- Server rules `IMAGE_SLOT_RULES` (`lib/server/branding/brandingUpload.ts`): `adminPoster` like the posters (PNG/JPEG/WebP 5 MiB), `shareImage` PNG/JPEG 2 MiB; partner logos raster 512 KiB, SVG 128 KiB (sanitised). With 1 light + 1 dark + 7 locales × 2 = 16 files × 512 KiB = 8 MiB, a partner form stays under `BRANDING_FORM_MAX_BYTES` (10.25 MiB), so `BODY_SIZE_LIMIT=11M` is unchanged; add a guard test.
- `POSTER_SLOTS` in `brandingActions.ts` and `isPoster` in `ImageSlot.svelte` include `adminPoster` and `shareImage` (localized alt).
- `referencedBrandingPaths` must collect partner-logo paths (default, dark and every locale's) or the cleanup after a save deletes them.
- New actions (one entry per request, as image slots save one slot): `savePartnerLogo` (create with `id` absent or update by `id`; files `light`, `dark`, `locale.<code>.light`, `locale.<code>.dark`; `alt.<code>`; `href`), `removePartnerLogo` (`id`), `movePartnerLogo` (`id`, `direction` up/down), `removePartnerLogoImage` (`id`, `variant` dark or `locale.<code>`). Each goes through `requireBrandingEditor`, the 409 version check and `validateStoredCustomization` on the whole row, as the existing actions do.
- Entry ids: a `crypto.randomUUID()` `id` per stored entry gives the editor stable keys and lets an action address an entry independent of order. It is part of the stored shape (strict schema includes `id`).
- UI: `PartnerLogoList.svelte` + `PartnerLogoForm.svelte` in `lib/admin/branding/components/`, each image an `Input type="image"`, alt an `Input type="text-multilingual"`, link an `Input type="url"`, Move up / Move down / Remove buttons (no drag; keyboard and screen-reader operable), language versions in a `<details>`.

### 9. dev-seed
- `TemplateCustomization` (`packages/dev-seed/src/brandingAssets.ts`) omits the image members and re-adds them as asset refs; add `adminPoster`, `shareImage` (`TemplatePosterRef`) and `partnerLogos` (`TemplatePartnerLogoRef` with `asset`, `assetDark?`, `byLocale?: Record<locale, {asset, assetDark?}>`, `alt?`, `href?`, `id`), and resolve them in `resolveBrandingAssets`. Asset extensions allowed: woff2, svg, png.
- `PERM_BRANDING_CUSTOMIZATION` (used by `perm-branding` and `perm-closed-project`) gains `contestantPoster` and `adminPoster` with alts, so `perm-closed-project` can prove the public posters.
- New template `perm-front-page` (prefix `e2e-perm-front-page-`) registered in `packages/dev-seed/src/templates/index.ts`.

### 10. E2E
- `PERM_CHAIN` in `tests/playwright.config.ts` takes a new entry `{ name: 'perm-front-page' }` after `perm-branding-mail`; `dataTriad` creates setup, spec and teardown projects (148 → 151 projects).
- Navigator stubs: `page.addInitScript` defining `navigator.share` that records its argument on `window`; Chromium headless on Linux has no `navigator.share`, so the copy path runs natively; `context.grantPermissions(['clipboard-read', 'clipboard-write'])` to read the clipboard back.
- Re-seeding settings or customization inside a spec follows `perm-access-disable` / `perm-branding-editor` (admin client writes, `afterAll` restores).
- Visual regression (`tests/tests/specs/visual/`, CI job blocking, not in the local default run): the voter-results screenshots include the header, which gains the share icon, so `voter-results-desktop.png` and `voter-results-mobile.png` must be re-captured from CI's Linux actuals (the 222-16 route) or with `tests/scripts/visual-container.sh --update-snapshots-all`.

## Common Pitfalls
1. **Destructuring reactive accessors** on the front page (`electionsSelectable`, `appSettings`, `appCustomization`): read off the context.
2. **Partial preserve granularity**: a single bad partner logo drops all logos on read. Write-side validation must name the entry (`partnerLogos.<i>.<field>`).
3. **Orphan cleanup**: forgetting partner-logo paths in `referencedBrandingPaths` deletes live files after the next save of any group.
4. **Catalogue churn**: seven catalogues and the generated `translationKey.ts` are shared files; plans that add keys must not run in parallel.
5. **OG on a closed project**: tags must sit outside the `projectClosed` branch; overrides are not public before launch, so a closed project previews with compiled share texts (acceptable).
6. **Visual baselines**: the share icon changes the voter-results screenshots; CI's visual job fails until re-baselined.
7. **WebKit `navigator.share`** exists in Safari; a cancelled share rejects with `AbortError` and must not fall back to copying.

## Validation Architecture

### Test Framework
| Property | Value |
|----------|-------|
| Framework | Vitest (app-shared, dev-seed: node; frontend: jsdom) + pgTAP + Playwright 1.63 |
| Config file | `packages/*/vitest` defaults, `apps/frontend/vitest.config.ts`, `apps/supabase/supabase/tests/database/`, `tests/playwright.config.ts` |
| Quick run command | `yarn workspace @openvaa/app-shared vitest run src/data/schemas` / `yarn workspace @openvaa/frontend vitest run <dir>` |
| Full suite command | `yarn test:unit`; pgTAP `scripts/stack-slot.sh exec supabase test db` (or `yarn workspace @openvaa/supabase test:db` if defined); E2E full run `tests/scripts/e2e-run.sh --run-dir tests/e2e-runs/223-full --no-db-reset --no-watch` |

### Phase Requirements → Test Map
| Req ID | Behavior | Test Type | Automated Command | File Exists? |
|--------|----------|-----------|-------------------|-------------|
| FRONT-02/03/04, BAR-05 | New customization members and settings parse; unknown keys rejected at every level; bad href rejected | unit | `yarn workspace @openvaa/app-shared vitest run src/data/schemas` | ✅ extend |
| FRONT-04 | `get_public_app_settings` answers the posters as stored, `"invalid"` for a non-object | pgTAP | `supabase test db` (38) | ✅ extend |
| FRONT-03/04, BAR-05 | Adapter resolves adminPoster/shareImage/partnerLogos per locale; closed project copies the posters | unit | `yarn workspace @openvaa/frontend vitest run src/lib/api/adapters/supabase` | ✅ extend |
| FRONT-02 | `introContinueRoute`; `IntroSteps` items; front page shows steps only with the setting; Start skips with the setting | unit + mount | `yarn workspace @openvaa/frontend vitest run src/lib/routes src/lib/dynamic-components/introSteps` | ❌ new |
| FRONT-03 | Strip renders per-locale image, alt, link, dark source; axe clean | mount | `… vitest run src/lib/dynamic-components/partnerLogos` | ❌ new |
| BAR-05 | `shareImageOf` fallback; OG tag set; ShareAction share/copy/abort paths | unit + mount | `… vitest run src/lib/utils/share src/lib/dynamic-components/topBarActions src/lib/dynamic-components/openGraph` | ❌ new |
| FRONT-03/04, BAR-05 | Editor actions: new slots, WebP refused for shareImage, partner save/move/remove, referenced paths | unit | `… vitest run src/lib/server/branding` | ✅ extend |
| all | Browser proof | e2e | full run (perm-front-page, perm-branding-editor, perm-closed-project) | ❌ new triad |

### Sampling Rate
- Per task commit: the task's vitest file(s).
- Per plan: the touched workspace's `vitest run`, plus `yarn lint:check` on the plan's files.
- Phase gate: `yarn build`, `yarn lint:check`, `yarn test:unit`, pgTAP, full E2E run green.

### Wave 0 Gaps
None outside the tasks themselves: every new test file is created in the plan that adds the code (red first).

## Security Domain
| ASVS | Applies | Control |
|------|---------|---------|
| V4 Access control | yes | Branding actions keep `requireBrandingEditor`; RPC exposes only image members, never overrides/FAQ |
| V5 Input validation | yes | Strict zod on write; magic-byte file types; SVG sanitiser; `href` http(s) only; alt as text, never `{@html}` |
| V12 Files | yes | Per-slot size limits; fresh UUID paths; form max under `BODY_SIZE_LIMIT` |
| V14 Config | yes | OG tags expose only public branding and compiled/override texts |

Threats: reverse-tabnabbing on partner links (use `rel="noopener noreferrer"`), `javascript:` URLs in `href` (schema refuses), pre-launch content leak through the RPC (only images; overrides stay private), clipboard/share leaking voter state (URL is the bare front page).

## Assumptions Log
| # | Claim | Risk if Wrong |
|---|-------|---------------|
| A1 | The header `AppLogo` satisfies "both login pages show the project's logo" | Operator wanted a second logo in the page body: small follow-up |
| A2 | `shareImage` is public through the RPC too | Pre-launch share image visible to anon: it is promotional by nature |
| A3 | `adminPoster` and `shareImage` use the localized-alt poster shape | — |
| A4 | `og:url` is the front page in the current locale | Crawlers group shares of deep pages under the front page (intended) |
| A5 | Names `header.showShare`, `frontPage.showSteps`, `frontPage.skipIntro` | Renames are cheap before release |
| A6 | Partner logos: max 12, raster 512 KiB, SVG 128 KiB, entry `id`, one http(s) link, Move up/down | — |
| A7 | `shareImage` PNG/JPEG 2 MiB; a WebP poster is skipped in the OG fallback | — |
| A8 | No analytics event for sharing | Would need the event schema's privacy review (Phase 228) |
| A9 | The closed-project maintenance screen is unchanged | D-07 says "may"; the customisable screen is a later phase |
| A10 | Voter-results visual baselines are re-captured | CI visual job red otherwise |
| A11 | The steps list reuses `dynamic.intro.list.*` | — |

## Sources
- Tree at 382ee4833: files named inline above.
- `.planning/workstreams/voter-production/research/FEATURES.md` (L10, F9, share prior art in `deploy-kisam-vaa-2026` `94f52af5b`, `5223cbc8b`; that repository is not on this machine, so the prior art was not read).
- 222-11/222-16 summaries for the CI evidence recipe and the visual re-baseline from CI actuals.
