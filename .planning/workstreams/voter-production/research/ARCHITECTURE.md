# Architecture Patterns: v2.20 Voter App — Readiness for Production Release

**Domain:** Integrating per-project branding, a refactored app shell, a reworked video player, live results and voter-set question weights into the existing OpenVAA SvelteKit + Supabase stack
**Researched:** 2026-12-12
**Overall confidence:** HIGH for integration points. Every file:line below was read at `d2ae16e65` on `feat/voter-production-readiness`. MEDIUM for SSR stylesheet ordering, which needs a phase spike (see Pitfalls A1).

---

## 0. Headline findings

1. **The branding pipeline exists; only its theme half is still build-time.** `app_settings.customization` already carries the logo, posters, publisher name and translation overrides. It is read by `getAppCustomization` *first* and *awaited* in `routes/+layout.ts:30`, then folded synchronously into `AppContext` state at `appContext.svelte.ts:81-85` ("SSR-correct, no flash"). Colours and fonts are the part that is still build-time only: `apps/frontend/vite.instanceTheme.ts` rewrites the DaisyUI theme blocks of `app.css:9-84` from `staticSettings` (`vite.config.ts:26`). Runtime branding therefore means extending a pipeline that already works. It does not need a new one.
2. **Theme colours need no DDL migration.** They go into the existing `customization` JSONB, validated by the strict `StoredCustomizationSchema` (`packages/app-shared/src/data/schemas/storedCustomization.schema.ts:29-50`). The database reads no customization key except the mail helper's `translationOverrides` (`502-email-helpers.sql:235`). Fonts and images go into the existing `public-assets` bucket. A migration is needed only if the operator wants a database-side validator, and that is not recommended.
3. **Two flashes exist in today's shell, and both come from the same mistake: theme choices made in JS from `darkMode.current`.** `DarkMode` is `false` during SSR (`lib/contexts/component/darkMode.svelte.ts`). `Header.svelte:45-48` picks the header colour that way, and the front pages pick the poster that way at init (`(voters)/+page.svelte:35-39`, `contestant/login/+page.svelte:134-140`). The header refactor and the branding work should both move these choices into CSS (`prefers-color-scheme`), which is what DaisyUI's `prefersdark` theme already does.
4. **`@openvaa/matching` already accepts voter weights** (`MatchingOptions.questionWeights`, `matchingAlgorithm.type.ts:30-33`, consumed in `matchingSpace.ts:57-63`). It drops them for submatches, by design and in writing (`matchingAlgorithm.type.ts:26,31`; `createSubspace.ts` builds each subspace from 0/1 weights alone). That is the only package change, and it is a judgement call: should category scores honour the voter's weights?
5. **Live results need no new data path.** Nominations are already loaded under `(located)` during the question flow (`(located)/+layout.svelte:57-97`). `voterCtx.matches` (`voterContext.svelte.ts:484`) is a lazy `$derived.by` (`matchState.svelte.ts:46`). Nothing on the question pages reads it today, so the cost of reading it on every answer is new and should be measured. The preview must live in the persistent `questions/+layout.svelte` and never in a leaf page or a load.

---

## 1. Recommended Architecture

```
                ┌──────────────────────── Supabase ──────────────────────────┐
                │ app_settings.settings (StoredSettings, JSONB)              │
                │   + matching.questionWeights, questions.resultsPreview     │
                │ app_settings.customization (StoredCustomization, JSONB)    │
                │   publisherLogo/poster/contestantPoster (exist)            │
                │   + theme{light,dark,font,header}  + adminPoster, favicon  │
                │   + pages{about,info,privacy}{hero image}                  │
                │ storage public-assets: <project>/… logos, posters, fonts   │
                └───────────────────────────┬────────────────────────────────┘
                                            │ scopedFrom('app_settings') (anon read)
                ┌───────────────────────────▼────────────────────────────────┐
                │ SupabaseDataProvider._getAppCustomization  (MODIFIED)      │
                │   parse (zod) → derive: paths→URLs, localise, and          │
                │   + deriveTheme(theme) → ResolvedTheme (full var map,      │
                │     derived shades, *-content colours, contrast-checked)   │
                └───────────────────────────┬────────────────────────────────┘
                                            │ routes/+layout.ts:30 (awaited FIRST)
        ┌───────────────────────────────────▼───────────────────────────────┐
        │ routes/+layout.svelte  <svelte:head>                              │
        │   + <ProjectTheme theme={appCustomization.current.theme}/>  NEW   │
        │     → <style> :root vars (light) + @media dark + font link        │
        │     → <meta theme-color> from resolved base-300                   │
        │ AppContext.appCustomization (sync-init $state, SSR-correct)       │
        └───────────┬───────────────────────────────┬───────────────────────┘
                    │                               │
     ┌──────────────▼─────────────┐   ┌─────────────▼──────────────────────┐
     │ Layout / Header / Banner   │   │ VoterContext                       │
     │ (MODIFIED: static Banner,  │   │  + weights (localStorage)   NEW    │
     │  header snippets, CSS-var  │   │  matchState(+questionWeights) MOD  │
     │  header colours, poster    │   │  matches ──► ResultsPreview  NEW   │
     │  as light/dark pair)       │   │            (in questions/+layout)  │
     └──────────────┬─────────────┘   └────────────────────────────────────┘
                    │
     ┌──────────────▼─────────────┐
     │ Video (MODIFIED/split)     │
     │ VideoController (layout ctx│
     └────────────────────────────┘
```

### Component Boundaries

| Component | New / Modified | Responsibility | Communicates With |
|---|---|---|---|
| `StoredCustomizationSchema` (`packages/app-shared/src/data/schemas/storedCustomization.schema.ts`) | **Modified** | Adds strict `theme`, `adminPoster`, `favicon` and `pages` members. Each nested object is its own `z.strictObject`, following the file's own rule at `:27` | Data provider parse step; dev-seed templates; bulk import |
| `deriveTheme()` + colour utilities (new module, `packages/app-shared/src/settings/theme/`) | **New** (the colour utilities **moved** in from `apps/frontend/src/lib/utils/color/`) | One pure function, from the brand inputs to the complete DaisyUI variable map: OKLCH-mixed base-200/300 and line colour, `*-content` colours chosen for WCAG 4.5:1, and the success, info and error aliases | `vite.instanceTheme.ts` (build time), `SupabaseDataProvider` (runtime), `ensureColors.ts` |
| `staticSettings.colors` (`staticSettings.ts:19-43`) | **Modified** | Stores brand inputs (primary, secondary, accent, neutral, base-100, warning, plus optional overrides) instead of hand-picked shades, which the derive-shades todo asks for | `deriveTheme`, `vite.instanceTheme.ts`, `ensureColors.ts:6-7` |
| `vite.instanceTheme.ts` | **Modified** | Calls `deriveTheme` before it writes the blocks, so the build-time and runtime themes come from one function | `app.css` |
| `AppCustomization` type (`lib/contexts/app/appCustomization.type.ts`) | **Modified** | Adds `theme?: ResolvedTheme`, `adminPoster?: Image`, `favicon?: Image` and `pages?` | AppContext, ProjectTheme, front pages |
| `SupabaseDataProvider._getAppCustomization` (`supabaseDataProvider.ts:201-244`) | **Modified** | Derives `theme` with `deriveTheme`, resolves the font path to a URL, and turns the new image paths into URLs with `parseStoredImage` | `+layout.ts:30` |
| `ProjectTheme.svelte` (`lib/layouts/main/` or `lib/dynamic-components/projectTheme/`) | **New** | SSR-renders one `<style>` holding the light variables, the dark variables in `@media (prefers-color-scheme: dark)` and `[data-theme=dark]`, the header variables, `--font-base` and the `theme-color` meta. Renders nothing when there is no theme, so the build-time theme stands | Root `+layout.svelte` `<svelte:head>` (replaces `:238-249`) |
| Root `+layout.svelte` | **Modified** | Mounts `ProjectTheme`. Reads the font URL from the customization, falling back to `staticSettings.font` | AppContext |
| `Header.svelte` | **Modified** | Takes its colours from CSS variables (`--header-bg`, `--header-bg-over-image`) set by the theme, with no `darkMode` branch (todo 1). Renders `left`/`actions` snippets that a layout supplies | LayoutContext |
| `Banner.svelte` | **Modified → static** | Becomes a plain row component with an `actions` snippet. The context branching (`:33-39`) and the `topBarSettings.actions` switch (`:54-114`) move out (todo 2, issue #765) | Called by Header only |
| `TopBarActions` per app (e.g. `lib/dynamic-components/topBar/VoterTopBarActions.svelte`, plus Contestant and Admin versions) | **New** | Hold today's Banner branching, each in its own app's context. Each one is a dynamic component | The app layouts `(voters)/+layout.svelte`, `contestant/+layout.svelte`, `admin/+layout.svelte` |
| `LayoutContext` (`layoutContext.type.ts:6-52`) | **Modified** | `TopBarSettings.imageSrc` becomes `image?: { light: string; dark?: string }`. Adds a snippet registrar (`useHeaderContent`) or plain layout props. `actions` stays for backward compatibility during migration | Header, front pages |
| `DynamicSettings.headerStyle` (`dynamicSettings.type.ts:67-104`, `storedSettings.schema.ts:102`) | **Modified/moved** | The colours move to `customization.theme.header` (the `TODO: Move these to App Customization` at `:67`). `imgSize` and `imgPosition` stay as layout settings, or move with them | Header |
| Voter, Contestant and Admin front pages (`(voters)/+page.svelte`, `contestant/login/+page.svelte`, `admin/login/+page.svelte`) | **Modified** | Pass the poster pair to the top bar. The admin page reads a new `adminPoster` in place of its hard-coded `/images/hero-admin.png` (`admin/login/+page.svelte:119-121`) | LayoutContext, AppContext |
| Voter content pages (`about`, `info`, `privacy`) | **Modified (light)** | Body text stays on `translationOverrides` (`dynamic.info.content`, `about.content`, `dynamic.privacy.content`), which are already SSR-applied in `+layout.ts:33-36`. Add an optional per-page hero image from `customization.pages` | AppContext |
| `Video.svelte` (916 lines) | **Modified, split** | See section 4 | VideoController, Layout |
| `VideoContent` (`packages/app-shared/src/data/customData.type.ts:215-240`) | **Modified** | `aspectRatio` becomes optional and is measured from the video; adds `waitingSources?` (the loop shown before play) | Question and category custom data |
| `@openvaa/matching` `createSubspace` / `MatchingAlgorithm.match` | **Modified (small)** | Optionally multiplies the subspace weights by the base `questionWeights`, behind an option so default behaviour is unchanged | Voter matchState |
| `weightState` (`lib/contexts/voter/weightState.svelte.ts`) | **New** | `localStorageState('VoterContext-questionWeights', {})`, with `setWeight`, `resetWeight` and `reset`, plus tracking (`answer_setWeight`, `answer_resetWeight`) | VoterContext, matchState |
| `matchState.svelte.ts` | **Modified** | Takes a `questionWeights` thunk and passes `options: { questionGroups, questionWeights }` at `:129-135` | VoterContext |
| `VoterContext` | **Modified** | Exposes `weights` as a stable reference (like `answers`), resets weights together with answers, and adds `questionWeightOptions` derived from the setting | Question layout, results |
| `QuestionWeightInput.svelte` (`lib/components/questions/`) | **New** (port) | A static radio-group or segmented control with options from the setting. Under WCAG it needs a fieldset and legend | Question layout |
| `ResultsPreview.svelte` (`lib/dynamic-components/resultsPreview/`) | **New** (port) | Shows the top N matches of one election and entity type, keyed and animated | `voterCtx.matches`, `questions/+layout.svelte` |
| `DynamicSettings` + `StoredSettingsSchema` | **Modified** | `matching.questionWeights?: 'none' \| <preset>` and `questions.resultsPreview?: { enabled, entityType, numResults, hideLabel }`. The stored schema is strict per object (`storedSettings.schema.ts:74`), so each new member needs a schema entry and a rejection test | Provider merge |
| `trackingEvent.type.ts` | **Modified** | Adds `answer_setWeight`, `answer_resetWeight` and `resultsPreview_updated`. Check the analytics sensitivity first: the preview event in the Luxembourg branch serialised entity names and scores | Tracking service |

### Data Flow

**Branding (SSR, no flash):**
1. `hooks.server.ts` runs its sequence (`:151-159`). It needs no change, because branding does not ride a hook (see Alternatives).
2. Root `+layout.server.ts:46` sends `supabaseCookies` and `defaultLocale`, and is unchanged.
3. `routes/+layout.ts:30` awaits `getAppCustomization` **before** everything else. The provider parses the stored JSON, derives `theme` with `deriveTheme(stored.theme, staticDefaults)`, and resolves storage paths to public URLs.
4. `+layout.ts:49` forwards `appCustomizationData`, which is a plain serialisable object. `ResolvedTheme` must stay plain data: no classes and no functions.
5. `AppContext` folds it into `#appCustomizationValue` synchronously at construction (`appContext.svelte.ts:81-85`). The value is present during SSR, and client navigations are re-synced at `:298-302`.
6. Root `+layout.svelte` `<svelte:head>` renders `ProjectTheme`. Its `<style>` is in the SSR HTML before first paint, and dark mode is pure CSS, so the result is correct before hydration.
7. If the parse fails, the provider degrades to `{}` as it does today, and the build-time `app.css` theme applies. This is the fail-safe direction.

**Live results and weights (client only):**
`answers` and `weights` (both localStorage) feed `matchState.#value` (`$derived.by`, with `questionWeights` added), which feeds `voterCtx.matches[electionId][entityType]`. `ResultsPreview` reads that in a `$derived.by` inside `questions/+layout.svelte`. Nothing reaches a `load`, so the `(located)` load invariant cannot be touched.

---

## 2. Feature 1: Front pages and the shared top bar

### Current state (read)

- `Layout.svelte:117` renders `<Header>`, and `Header.svelte:101` renders `<Banner />` with no props. `Banner.svelte:33-39` calls `getVoterContext()`, `getContestantContext()` or `getAdminContext()`, chosen by `appType.current`, and switches over `topBarSettings.current.actions.*` (`:46-114`). Six fixed action kinds are typed at `layoutContext.type.ts:60-69`. The video transcript toggle is hard-wired at `:46-52`.
- The header colour comes from `$derived.by` at `Header.svelte:45-48` (todo 1 anchor) and is applied through `style:--background-color`. The poster comes from `topBarSettings.current.imageSrc` (`:71-76, :103-107`).
- The front pages set the poster with a **one-time, non-reactive** `darkMode.current` read: `(voters)/+page.svelte:35-39`, `contestant/login/+page.svelte:134-140` and `admin/login/+page.svelte:119-121`, where the admin page uses the same path for both modes.

### Recommended shape

1. **Header takes snippets; Banner becomes static.** `Layout` gains optional `headerActions` and `headerContent` snippet props. Each app layout (`(voters)/+layout.svelte`, `contestant/+layout.svelte`, `admin/+layout.svelte`) supplies its own `<XTopBarActions/>`, which reads its own context, so `Banner` loses every `get*Context()` call. Pages still customise through `useTopBar({ actions })`. Keep that overlay API, because it is token-keyed and cleans up on teardown, and it is used widely. Only the *rendering* moves out of Banner. This keeps the change mechanical for the many `useTopBar` callers.
   - Alternative, rejected: a context-registered snippet (`useHeaderContent(snippet)`). A snippet registered from a page would render inside the Header's tree, under the Header's context and not the page's. It works in Svelte 5, but it makes ownership hard to see. Use layout props for the app-wide actions. Add a registrar later only if a page needs header content of its own. ResultsPreview could be such a case, but the recommendation below keeps it in the page body.
2. **Header colours as CSS variables.** `customization.theme.header.{light,dark}.{bg,bgOverImage}` resolves to `--header-bg` and `--header-bg-over-image`, emitted per scheme by `ProjectTheme`. The shipped defaults go into `app.css` beside `--line-color` (`app.css:71-84`). `Header` then uses `bg-(--header-bg)` and toggles a class when an image is set. This removes the `darkMode.current` branch and its SSR mismatch, and it resolves todo 1 without another derivation.
3. **Poster as a light/dark pair.** `TopBarSettings.image = { light, dark? }`. Header sets `--image` and `--image-dark`, and swaps them under `@media (prefers-color-scheme: dark)` in CSS. The three front pages pass the pair and never read `darkMode`.
4. **Admin poster.** Add `customization.adminPoster` and fall back to `/images/hero-admin.png`.

### Invariants to respect

- `Header.svelte:73` carries `view-transition-name="persistent-header"`. Keep it, because the modal name-strip class in root `+layout.svelte:285-288` already covers it.
- In the new `XTopBarActions` components, do not destructure reactive accessors. `voterCtx.resultsAvailable` is read off the context today (`Banner.svelte:83`), and it must stay that way.
- `Layout.svelte:99` keeps `tabindex="1"` on the skip link. The drawer's focus management (`:57-92`) does not change.

---

## 3. Feature 2: Per-project branding in the database

### Current flow (StaticSettings / DynamicSettings / AppCustomization)

| Layer | StaticSettings | DynamicSettings (`app_settings.settings`) | AppCustomization (`app_settings.customization`) |
|---|---|---|---|
| Source | `staticSettings.ts`, with `instance/staticSettings.json` merged over it by `resolveStaticSettings.ts` | `dynamicSettings.ts` defaults, with the DB JSONB merged over them | DB JSONB only |
| Validation | `StaticSettingsSchema` | `StoredSettingsSchema` (strict per object, partial-preserve) | `StoredCustomizationSchema` (strict) |
| Reaches the app | Imported directly. Colours and font are baked into `app.css` at build time by `vite.instanceTheme.ts` | `getAppSettings`, then `+layout.ts:41`, then `mergeInitialAppSettings` (`appContext.svelte.ts:78`) | `getAppCustomization`, then `+layout.ts:30`, then `appContext.svelte.ts:81-85` |
| Reactive handle | n/a | `ctx.appSettings` (reactive accessor; never destructure) | `ctx.appCustomization` (a `{ current }` handle: stable, safe to destructure) |
| SSR | Build-time CSS | Sync init, correct during SSR | Sync init, correct during SSR |

### Where each branding item goes

| Item | Storage | Notes |
|---|---|---|
| Colours | `customization.theme.light` / `.dark`: `{ primary, secondary, accent, neutral, base100, warning, overrides? }` | Only the **inputs** are stored. Shades and `*-content` colours are derived. An `overrides` map lets an operator pin any derived variable |
| Derived shades | Computed in `deriveTheme`, never stored | OKLCH mix toward the tint, output as concrete hex (option (a) of todo `2026-08-09-derive-base-shades…`). This avoids a `color-mix()` dependency in the browser and keeps each value checkable for contrast in TS |
| Fonts | `customization.theme.font: { name, style, stylesheet?: StoredImage-like path \| https URL, files? }` | Self-hosted `woff2` in `public-assets` under the project prefix. The stylesheet is linked from `<svelte:head>` and overrides `--font-base` (`app.css:224`) |
| Font weights | `app.css:219-221` | **Settle todo `2026-08-26-146-dead-font-weight…` before brand fonts ship.** A brand font loaded with 500 or 600 would silently change the 15 dead `font-medium`/`font-semibold` sites. Recommend option 1 (collapse to 400/700) |
| Logo | `customization.publisherLogo` (exists) | `AppLogo.svelte:47-65` already handles the static fallback and the dark variant |
| Favicon | `customization.favicon` (new) | Overrides `app.html:5` through a `<link rel=icon>` in `<svelte:head>`. The static `%sveltekit.assets%/favicon.png` stays as the fallback |
| Front page images | `poster`, `contestantPoster` (exist), plus `adminPoster` (new) | See section 2 |
| Content pages | Body text in `translationOverrides`, which exists and is SSR-applied. Hero images in `customization.pages.{about,info,privacy}.hero` (new) | Reuse the override mechanism. Adding a second text channel would duplicate localisation and sanitisation (`sanitizeHtml` already wraps those keys) |
| Header colours | `customization.theme.header` (moved out of `settings.headerStyle`) | Migration path: for one release the provider reads the old `settings.headerStyle` when `theme.header` is absent |

### Schema and migrations

- **No DDL migration is needed** for the JSONB members. The `customization` column already exists (`106-app-settings.sql:13`). Anon can read it (`anon_select_app_settings`, `302-rls.sql:1387`), and project editors can write it (`project.edit_app_settings`, `:1413-1431`).
- **App-shared schema changes, which are the real "migration":** `StoredCustomizationSchema` gains its new strict members. Update `storedCustomization.schema.test.ts` with an unknown-key rejection case per new nested object. Then run `yarn db:types`, which should be a no-op because JSONB types are generic.
- **Storage:** fonts and images go to `public-assets` under the project-scope path that `storage_path_can` authorises. Verify that `config.toml:129-131` and the hosted bucket accept `font/woff2` (no `allowed_mime_types` is set, so they should), and that the public object URL serves CORS headers for `@font-face`.
- **dev-seed:** `templates/default.ts:201` and `e2e/base.ts:157` (which still seeds `headerStyle`) need the new shape. Add an E2E template with a non-default theme to prove that branding renders in SSR.
- **Optional later migration:** if branded account mails (from the contestant-production workstream) should use the brand colour, extend `account_access_mail_settings` (`502`) to project `customization.theme.light.primary`. That is a function change, so a new appended migration (`00027_…`).
- **Admin editing UI:** none exists today. `routes/admin/(protected)/` has no settings page. For v2.20, recommend operators write branding through bulk import or dev-seed templates, and scope an Admin App branding editor as a separate, later phase. Flag this for the operator.

### SSR without a flash of unbranded content: the decision

**Render the theme `<style>` from the root layout's `<svelte:head>`, fed by the customization that `+layout.ts:30` already awaits.** Rationale:
- The data is already in hand before the first byte of the body renders, so no extra DB round trip is needed.
- It is reactive on client navigation for free, through `appContext.svelte.ts:298-302`.
- It works in every root-layout branch, including error, loading and maintenance, because `<svelte:head>` sits outside the `{#if}` at `+layout.svelte:257-268`.
- Dark mode is CSS-only: DaisyUI's `prefersdark` emits `@media (prefers-color-scheme: dark){:root:not([data-theme]){…}}` (checked in the built CSS). No JS dark-mode read enters theme application.

**Specificity rule.** The built DaisyUI selectors are `:where(:root),[data-theme=light]`, `:root:not([data-theme])` (specificity 0,2,0) inside the dark media query, and `:is(:root:has(input.theme-controller[value=dark]:checked),[data-theme=dark])`. `ProjectTheme` must out-rank these **without depending on stylesheet order**, because in dev Vite injects CSS as `<style>` after hydration. Emit `:root:root{…}` for light and `@media (prefers-color-scheme: dark){:root:root:not([data-theme]){…}}` for dark, plus `[data-theme=dark]:root`.

**Alternative, rejected:** a `transformPageChunk` injection in `hooks.server.ts`, using a per-project server memo modelled on `projectDefaultLocale.ts` (60 s TTL). It would theme even a non-layout response, but it adds a second DB read path, staleness and a cache to invalidate. The layout approach covers every rendered page.

**Theme-color meta:** replace `+layout.svelte:244-245` (which reads `staticSettings.colors`) with values from the resolved theme.

**Residual flash:** font swap (`display: swap`). This is accepted, and `visual-regression.spec.ts:48` already gates on it. Preload the brand `woff2`.

### Knock-on: `ensureColors.ts:6-7`

It adjusts entity colours for contrast against `staticSettings` base-300. With runtime branding, that background is the project's. Pass the resolved base-300 in from the context, or accept the small error and document it. Recommend passing it in, because WCAG AA is a hard constraint of this milestone.

---

## 4. Feature 3: `Video.svelte` (916 lines) — structure, consumers, state

### Structure map

| Lines (approx.) | Region | Notes |
|---|---|---|
| 1-74 | Docblock | Lists the content and other props, the bindable functions and the tracking events |
| 116-136 | `$props()` | **Every** prop is `$bindable` (`title`, `sources`, `captions`, `poster`, `aspectRatio` = 1, `transcript`, `hideControls`, `autoPlay` = true, `autoUnmute`, `showCaptions`, `showTranscript`, `skipByCue`, `skipAmount`), plus the bindables `mode` and `atEnd`. `load()` writes the content props back into them |
| 143-145 | Contexts | `getComponentContext()`: `t` and a plain `locale` |
| 151 | `hasContent` | `$derived(!!title && !!sources?.length && !!captions)`. **Captions are mandatory** |
| 160 | `textTracksHidden` | Seeded from `videoPreferences` (`component-stores.svelte.ts`, an in-memory module `$state` that does not persist) |
| 166-183 | Bound `<video>` state | `video` ref, `currentTime`, `duration`, `boundPaused`, `muted`. `atEnd` is set by an `$effect` (`:175`), and `playing` is derived from `readyState` |
| 198-278 | Error detection | A `status` state machine (`waiting`/`error`/`error-pending`/`normal`), with a `setInterval` watchdog (`ERROR_DELAY` 4 s, `ERROR_CHECK_INTERVAL` ≈ 1 s) |
| 284-296 | Transcript mode | `transcriptVisible` and `playButtonAction` |
| 317-394 | Analytics | `startVideoEvent` and `endVideoEvent`, building `VideoTrackingEventData` and calling `onTrack` |
| 396-526 | Imperative API (exported functions) | `togglePlay`, `toggleSound`, `toggleCaptions`, `toggleTranscript`, `jump` (cue-based), `gotoAndPlay`, `setPaused` |
| 528-587 | `load(props)` | Swaps the content, keeps the caption visibility, restarts tracking. It is the method `VideoController.load` awaits |
| 588-660 | Caption helpers | `getTrack`, `buildTranscript` (from VTT cues), `findCue`, `getVideoType` |
| ≈664-680 | Container | `aspect-[var(--video-aspectRatio)]`, `max-height: min(36rem, 100vw/ratio)`. **The aspect ratio is fixed by the prop, not measured** |
| ≈700-736 | `<video>` + `<track kind=captions default>` | **Captions are rendered by the browser**, as the `<track>` default |
| ≈737-900 | Overlay and controls | Three invisible tap zones, an icon button row, a pseudo progress bar (`role=progressbar`, not seekable), a spinner and an error panel |

### Consumers and state ownership

- **One instance, app-wide.** `Layout.svelte:124-129` mounts it once, as `bind:this={video.player}` and `bind:mode={video.mode}`, with `hideControls={['transcript']}`, so the transcript toggle lives in the Banner (`Banner.svelte:46-52`).
- **`VideoController`** (`lib/contexts/layout/VideoController.svelte.ts`) owns `show`, `hasContent`, `mode` and `player`. Navigation auto-hide is in `layoutContext.svelte.ts:89-118` (`beforeNavigate` pauses; `afterNavigate` clears after a delay).
- **Content callers (all `video.load(customData.video)`):** voter `questions/+layout.svelte:111-115`, voter `questions/category/[categoryId]/+page.svelte:62-64`, and the contestant question page `…/questions/[questionId]/+page.svelte:133-134` (gated by `contestantApp.questions.hideVideo`).
- **Data:** `VideoContent` in `customData` (`customData.type.ts:215-240`), localised through `LocalizedVideoContent`.

### Integration plan for the three asks

1. **Aspect ratio that follows the video:** on `loadedmetadata`, set a measured ratio of `videoWidth / videoHeight`. The `aspectRatio` prop becomes an initial hint that avoids layout shift before the metadata arrives. Make it optional in `VideoContent`.
2. **Looping "waiting" video:** add `waitingSources?: string[]` to `VideoContent`. Render it muted, looping and with `playsinline` until the first play, then swap to the main sources through the existing `load` path, or through a second `<video>` element so the main one can preload. Interaction with `autoPlay`: the default `autoPlay = true` (`:127`) has to change to "play the loop automatically, play the main video on press". This is a behaviour change for existing deployments, so make it a setting.
3. **App-rendered captions:** keep the `<track>` but set `track.mode = 'hidden'`. Listen to `cuechange` and render the active cue text in a positioned `aria-live="off"` overlay under the app's styling. Captions are a WCAG 1.2.2 (Level A) requirement, so the overlay must keep contrast, scale with text size, and stay readable over the poster. The existing `textTracksHidden` and `toggleCaptions` (`:451`) drive the overlay instead of `track.mode = 'showing'`.

**Recommended decomposition** (the audit phase decides the final split): `Video.svelte` keeps the shell and the public API, plus `useVideoTracking` (`:317-394`), `useVideoErrorWatchdog` (`:198-278`), `VideoCaptions.svelte` (new) and `VideoControls.svelte` (`≈737-900`). Keep the exported function names stable, because `VideoController` and `Banner` call `player.load` and `toggleTranscript`.

---

## 5. Feature 4: Live top results and voter-set question weights

### Reference (Luxembourg, v0.1 base) — what to port and what to reimplement

| Luxembourg artefact | Port decision |
|---|---|
| `frontend/src/lib/utils/matching/weights.ts`: `QUESTION_WEIGHTS = { none: {}, 'half-normal-double': { half: .5, normal: 1, double: 2 } }` | **Port the idea.** Put the preset map in `@openvaa/app-shared` (settings vocabulary), not in frontend utils, so the stored-settings schema can enumerate it |
| `answerStore.ts`: weight **inside** the answer object (`answers[q].weight`) | **Do not port.** Store the weights separately (`weightState`). Today's `Answers` is a frozen `@openvaa/data` shape persisted with versioning (`answerState.svelte.ts:11`). Mixing the weight in would touch `hasMatchableAnswer`, `countAnswers` and stored-answer parsing, and it would make a weight without an answer awkward |
| `matchStore.ts:48,91`: `parseVoterAnswers` → `options: { questionGroups, questionWeights: weights }` | **Port directly** into `matchState.svelte.ts:129-135` |
| `QuestionWeightInput.svelte` (a toggle; it disables auto-advance when weights are on, `+page.svelte:128-129`) | **Reimplement** in runes as a static component. Keep the "no auto-jump while weights are enabled" rule in `handleAnswer` (`questions/+layout.svelte:166-169`) |
| `ResultsPreview.svelte` (crossfade + flip; reads `$matches[$selectedElections[0].id]?.[entityType]`; tracks `resultsPreview_updated`) | **Reimplement** as a dynamic component. Read `voterCtx.matches` and `voterCtx.selectedElections` **through the context, never destructured**. The Luxembourg code destructured stores, which is the trap `CLAUDE.md` § Context Destructuring Rule forbids today. Use `voterCtx.currentResultsElection` or the first selected election |
| Settings: `matching.questionWeights`, `questions.resultsPreview.{enabled, entityType, numResults, hideLabel}` | **Port** into `DynamicSettings`, `dynamicSettings.ts` defaults (off) and the strict `StoredSettingsSchema` |

### Matching package change (decide in the phase)

Today the weights reach the global distance only. `createSubspace` rebuilds each category subspace from weights of 0 and 1 (`createSubspace.ts`), so category submatches (`results.cardContents.candidate: ['submatches']`, the default in `dynamicSettings.ts`) ignore the voter's weights. That is documented at `matchingAlgorithm.type.ts:26,31`, and it was the Luxembourg behaviour. Recommendation: add `createSubspace({ questions, subset, baseWeights? })` and pass `options.questionWeights` through at `matchingAlgorithm.ts:~82`, **behind an option** (`MatchingOptions.applyWeightsToSubgroups`). That keeps the package's default output byte-identical, and the frontend can choose. Add tests: each weight scales one dimension, all-zero weights give 50% (`metric.ts` edge case), and a weight of 0 on the only answered question gives 50% rather than an error.

Also guard the weight values: non-negative, finite, from the preset only. A tampered localStorage value must not reach `MatchingSpace`. Validate in `weightState` on read.

### Live results integration

- **Placement:** inside `questions/+layout.svelte`, the persistent layout that owns the question UI (the "unified layout with empty leaf"), above `MainContent` or in its hero area. It is not in `[questionId]/+page.svelte`, which is an empty stub, and not in `Header`. The layout is reused across question-to-question navigations, so keyed `{#each}` + `animate:flip` work and nothing remounts.
- **Gate:** `appSettings.questions.resultsPreview?.enabled && voterCtx.resultsAvailable` (`voterContext.svelte.ts:160-172`), as in Luxembourg.
- **Reactivity:** `const top = $derived.by(() => voterCtx.matches[electionId]?.[entityType]?.slice(0, n) ?? [])`. `matches` is value-replacing, so a `$derived` alias is fine. `dataRoot` must not be aliased.
- **Results-navigation invariants:**
  - *(located) load:* untouched. The preview reads context state only and adds nothing to `(located)/+layout.ts` or any URL read.
  - *View Transitions:* question-to-question hops run a document VT with names (`question-heading` `:240`, `question-hero` `:222`, `question-actions` `QuestionActions.svelte:84`, `main-content`, `persistent-header`). Give the preview its own `view-transition-name: results-preview`, so it is not cross-faded as part of `root` while its own `flip` runs. If a modal can open over the question page (the extended-info dialog), the name-strip class on `<html>` already covers it, because names are stripped while a modal is open. Do not give a name to each match chip: the chips change on every answer, and duplicate names abort a VT.
  - Reduced motion: honour `prefers-reduced-motion` in `flip`/`crossfade` (set the duration to 0). The root layout already kills VT animations (`+layout.svelte:291-298`).
- **Cost:** `matchState` recomputes the **whole tree** (every election, every entity type, submatches, parent imputation) on every answer once anything reads `matches`. Today nothing on the question pages reads it. Measure against a seeded large constituency (the contestant-production workstream targets thousands of candidates). If it is slow, split `matchState` into per-election, per-type lazy `$derived` cells, so the preview only pays for the cell it reads.
- **Accessibility:** the preview updates on every answer. Do **not** make it an `aria-live` region that announces each reorder. Give it a static label ("Your top matches so far"), and make it a link to the results with an accessible name.
- **Analytics:** `resultsPreview_updated` with entity names and scores can disclose inferred political preference. Run it past the analytics-sensitivity review, and default to sending only the count or nothing.

---

## 6. Patterns to Follow

### Pattern 1: Derive from inputs, store only the inputs
**What:** Store brand inputs and compute shades and content colours in one pure function, used at build time and at runtime.
**When:** Colours and header colours, and any value that has an accessibility invariant attached.
**Example:**
```ts
// packages/app-shared/src/settings/theme/deriveTheme.ts
export function deriveTheme(input: ThemeInput): ResolvedTheme {
  // returns { light: Record<CssVar, HexColor>, dark: …, header: …, font? } — plain data, serialisable
}
```

### Pattern 2: Theme decisions in CSS, not in `darkMode.current`
**What:** Emit both schemes as CSS variables and switch with `prefers-color-scheme`.
**When:** Anything visible in the first paint: header background, poster, logo variant, `theme-color`.
**Why:** `DarkMode` is `false` during SSR and reads `matchMedia` only in the browser.

### Pattern 3: App-specific dynamic children, static shell
**What:** `Header` and `Banner` render snippets. The per-app `XTopBarActions` hold the context reads.
**When:** Any shell component that today branches on `appType`.

### Pattern 4: Persistent-layout consumers for per-answer UI
**What:** UI that reacts to answers lives in `questions/+layout.svelte`, reads context accessors inside `$derived.by`, and never touches a `load`.

---

## 7. Anti-Patterns to Avoid

### Anti-Pattern 1: Storing derived shades in the database
**Why bad:** Hand-picked hex values drift between light and dark (the todo's complaint), and contrast cannot be guaranteed.
**Instead:** Store the inputs plus explicit overrides, and derive the rest.

### Anti-Pattern 2: Theme injected by client `$effect` (`document.documentElement.style.setProperty`)
**Why bad:** It paints unbranded first and then flashes. It also fights SSR.
**Instead:** Render `<style>` in `<svelte:head>` during SSR.

### Anti-Pattern 3: Weights inside `Answers`
**Why bad:** It changes a frozen, versioned and persisted data shape consumed by `countAnswers`, `hasMatchableAnswer` and the result pages.
**Instead:** Use a separate `weightState`.

### Anti-Pattern 4: Destructuring `matches` or `selectedElections` in ResultsPreview
**Why bad:** It is the trap from v2.6 Phase 61. The preview would freeze at its first value.
**Instead:** `voterCtx.matches[…]` inside `$derived.by`.

### Anti-Pattern 5: Per-chip `view-transition-name`
**Why bad:** The names change on every answer, and a duplicate name in one snapshot aborts the transition.
**Instead:** One name on the preview container.

---

## 8. Scalability Considerations

| Concern | Small project (≤ 50 candidates) | Large (≈ 2,000 candidates, 30 questions) | Mitigation |
|---|---|---|---|
| Live match recompute per answer | Negligible | Whole tree × submatches on every answer, on the main thread | Measure first. Then use per-cell lazy derivation, and compute submatches only on results routes |
| Theme style size | ~2 KB inline | Same | n/a |
| Brand font payload | One or two woff2 files | Same | Preload, subset, 400/700 only |
| Customization read | Already one row per request | Same | No change |

---

## 9. Suggested Build Order

Dependencies drive the order. Each step names what it unblocks.

1. **Theme derivation foundation** (app-shared): `deriveTheme`; move the colour utilities into app-shared; convert `staticSettings.colors` to inputs; `vite.instanceTheme.ts` uses `deriveTheme`. Settle the font-weight scale (todo 146). *Unblocks 2 and 3. Pure functions, unit-testable; the visual-regression baseline should be unchanged when the inputs reproduce today's hex.*
2. **Header and Banner refactor** (todos 1 and 2, issue #765): static Banner, per-app `TopBarActions`, header colours as CSS variables, poster as a light/dark pair. *Depends on 1 for the CSS-variable names. Unblocks 4. It touches all three apps' layouts, so make targeted E2E runs of the voter, contestant and admin projects.*
3. **Runtime branding from the DB**: `StoredCustomizationSchema` additions, provider derive step, `ProjectTheme` in the root `<svelte:head>`, favicon, theme-color, fonts from storage, `ensureColors` background, dev-seed branded template, plus an SSR no-flash E2E (assert the computed `--color-primary` before hydration with JS disabled). *Depends on 1 and 2. The phase opens with a spike on stylesheet order and specificity in dev and production builds.*
4. **Front pages and content pages**: voter, contestant and admin front pages on the new top bar and posters (with `adminPoster`), per-page hero images, content via `translationOverrides`. *Depends on 2 and 3.*
5. **Video audit, then rework**: an audit plan first (decomposition, behaviour inventory, a11y gaps), then measured aspect ratio, the waiting loop and app-rendered captions. *Independent of 1-4, except that the transcript toggle moves into the voter `TopBarActions` (2). It can run in parallel after 2.*
6. **Question weights**: settings and schema, `weightState`, `matchState` wiring, the optional `@openvaa/matching` subgroup-weight option with tests, `QuestionWeightInput`, the auto-advance rule, and reset alongside answers. *Independent of 1-5. It goes before 7 because the preview should reflect weights from day one.*
7. **Live results preview**: `ResultsPreview`, placement in the questions layout, VT name, reduced motion, perf measurement on a large seed, analytics review. *Depends on 6 (weights) and, softly, on 3, because the chips are themed.*
8. **Luxembourg and DUF inventory follow-ups**: scoped by the operator after the inventory. Each should be placed against the boundaries above.

**Phase ordering rationale:** branding and the shell share CSS-variable names and the `LayoutContext` shape, so the foundation comes first and the DB layer second, which avoids two rewrites of `Header.svelte` (both todos say so). Weights precede the preview because the preview's numbers would otherwise change meaning mid-milestone. Video is isolated behind `VideoController` and can float.

**Research flags:**
- Step 3: needs a spike on stylesheet order and specificity in dev and production builds, and on font CORS from Supabase Storage.
- Step 5: the audit is itself research. Caption rendering under WCAG 1.2.2/1.4.3 needs a design decision.
- Step 7: a performance measurement is needed before the design is fixed.
- Steps 1, 2, 4 and 6: standard patterns, unlikely to need more research.

---

## 10. Sources

All in-repo, read at `d2ae16e65` (HIGH):
- `apps/frontend/src/routes/+layout.ts:21-56`; `+layout.server.ts:39-47`; `+layout.svelte:42-131, 238-298`; `app.html:1-12`; `hooks.server.ts:104-110, 151-159`
- `apps/frontend/src/app.css:1-96, 219-227`; `apps/frontend/vite.instanceTheme.ts`; `apps/frontend/vite.config.ts:26`; built CSS `build/client/_app/immutable/assets/0.*.css` (DaisyUI 5.8.2 selectors)
- `packages/app-shared/src/settings/staticSettings.ts:19-48`, `staticSettings.type.ts:121-132`, `dynamicSettings.type.ts:67-104`, `dynamicSettings.ts:23-34`, `resolveStaticSettings.ts`; `data/schemas/storedCustomization.schema.ts`, `storedSettings.schema.ts:74,102`; `data/customData.type.ts:215-240`
- `apps/frontend/src/lib/contexts/app/appContext.svelte.ts:76-85, 176-186, 298-302`; `appCustomization.type.ts`; `lib/contexts/component/darkMode.svelte.ts`
- `apps/frontend/src/lib/api/adapters/supabase/dataProvider/supabaseDataProvider.ts:201-244`
- `apps/frontend/src/lib/layouts/main/Header.svelte`, `Banner.svelte`, `Layout.svelte`; `lib/contexts/layout/layoutContext.type.ts`, `VideoController.svelte.ts`, `layoutContext.svelte.ts:87-118`
- `apps/frontend/src/lib/components/video/Video.svelte`, `Video.type.ts`, `component-stores.svelte.ts`
- `apps/frontend/src/lib/contexts/voter/voterContext.svelte.ts:76-81, 107-123, 160-172, 484`; `matchState.svelte.ts`; `answerState.svelte.ts`
- `packages/matching/src/space/matchingSpace.ts:47-63`, `space/createSubspace.ts`, `algorithms/matchingAlgorithm.ts:50-100`, `algorithms/matchingAlgorithm.type.ts:22-34`
- `apps/frontend/src/routes/(voters)/(located)/questions/+layout.svelte`, `(located)/+layout.ts`, `(located)/+layout.svelte:45-120`
- `apps/supabase/supabase/schema/106-app-settings.sql`, `302-rls.sql:1380-1431`, `400-storage.sql:52-61`, `502-email-helpers.sql:235`; `apps/supabase/supabase/config.toml:129-136`
- `origin/deploy-luxemburg-vaa-2025`: `frontend/src/lib/voter/components/resultsPreview/ResultsPreview.svelte`, `lib/components/questions/QuestionWeightInput.svelte`, `lib/utils/matching/weights.ts`, `lib/contexts/voter/matchStore.ts`, `lib/contexts/voter/answerStore.ts`, `packages/app-shared/src/settings/dynamicSettings.type.ts:95-111`, `routes/[[lang=locale]]/(voters)/(located)/questions/[questionId]/+page.svelte`
- Todos: `.planning/todos/pending/2026-08-28-header-style-settings-refactor.md`, `…-banner-static-component-arbitrary-header-content.md`, `2026-08-09-derive-base-shades-from-opacity-instead-of-hardcoded-hex.md`, `2026-08-26-146-dead-font-weight-utility-classes.md`

MEDIUM (training knowledge, verify in the step 3 spike): where SvelteKit orders `<svelte:head>` content relative to route CSS `<link>` tags, and Vite's dev-mode CSS injection order. The specificity rule above is designed so that neither matters.
