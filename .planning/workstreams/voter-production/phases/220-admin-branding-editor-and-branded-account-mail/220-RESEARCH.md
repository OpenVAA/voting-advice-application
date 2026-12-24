# Phase 220: Admin Branding Editor and Branded Account Mail - Research

**Researched:** 2026-12-14
**Domain:** Admin App form actions and Storage uploads (SvelteKit 2 server actions over Supabase RLS), theme contrast UI, SVG sanitising, branded HTML mail from a Deno Edge Function
**Confidence:** HIGH for the codebase facts (all read in this session), MEDIUM for the mail-client and body-limit facts (web sources)

<user_constraints>
## User Constraints (from CONTEXT.md)

### Locked Decisions

#### Colour editor
- **D-01:** The main form has the six brand inputs and the `tint` per scheme. The dark inputs are optional: left empty, they are derived (217 D-08), and the form says so. Per-variable `overrides` sit in a collapsed **Advanced** section.
- **D-02:** A live swatch grid shows every pair of the 217 contrast table, with its ratio, in both schemes. It uses the same `checkThemeContrast` from app-shared that the write path uses, never a second implementation. **Save is disabled while any pair fails**, and the failing pairs are named. The grid must itself meet AA and be keyboard- and screen-reader-usable: a ratio and pass/fail as text, not colour alone.
- **D-03:** There is no embedded voter-page preview (deferred).

#### Save model
- **D-04:** Saving makes the branding live; there is no draft or publish. Voters see the change on their next load. Each group (colours, fonts, images) has a **Reset to default** that removes the group from the customization, so the static theme and assets apply again.
- **D-05:** Authorisation: only the project's admin grant can save, through the editor or by calling the write path directly (SC3). The write goes through the same app-side validation as 219 D-01, and RLS refuses others. Add a negative test for the direct path (pgTAP or E2E, planner's choice).

#### Uploads
- **D-06:** PNG, JPEG and WebP are accepted for every image slot. **SVG is accepted for the logos and the favicon only**, sanitised on upload: scripts, event handlers, `foreignObject` and external references are stripped (or rejected). Fonts follow 219 D-03/D-04 (woff2 with 400 + 700, or the opt-in stylesheet URL). A replaced or reset file is deleted from `public-assets`. Size limits are Claude's discretion.

#### Branded mail (BRAND-06)
- **D-07:** The account-access mails, sign-in and recovery links, show the project's **light logo** by its public `public-assets` URL, with `alt` set to the app name, and render the link as a button in the light `primary` with its derived content colour. The rest stays plain, and the text part is unchanged. With no branding, the mails look as they do today.
- **D-08:** `account_access_mail_settings` is extended through a **new appended migration** (`00027_…` or the next free number after a restack) to return the theme's light inputs and the logo path as well. The Edge Function derives the content colour with the same `deriveTheme` logic, through `functions/_shared/` or a Deno-importable app-shared build; the planner checks which works under the Deno typecheck spike findings (037–040). SVG logos may not render in some mail clients, so the mail prefers a raster logo, falling back to text when the only logo is an SVG (planner to confirm with research).
- **D-09:** Proof: Mailpit shows a branded sign-in mail and a branded recovery mail in every supported locale, for a branded project, and an unbranded project's mail stays unchanged.

### Claude's Discretion
- The page route and layout in the Admin App, the colour input control, upload size limits, the SVG sanitiser (library or allow-list), and the shape of the mail HTML.

### Deferred Ideas (OUT OF SCOPE)
- A live preview of voter pages inside the editor.
- Draft/publish of branding.
- An inline (CID) mail logo.
</user_constraints>

<phase_requirements>
## Phase Requirements

| ID | Description | Research Support |
|----|-------------|------------------|
| BRAND-05 | An administrator edits the project's branding in the Admin App: colours with a live contrast check in both schemes, fonts, logos, favicon and images. Only a user with the project's admin grant can save. | § Architecture Patterns 1-5 (route, form actions on the admin writer, `validateStoredCustomization`, upload and delete paths, the contrast-evaluation export app-shared lacks today); § Authorisation finding (who holds `project.edit_app_settings`); § Common Pitfalls 1-7 |
| BRAND-06 | Account-access mails carry the project's logo and brand colours, in every supported locale. | § Architecture Pattern 6 (migration `00028`, `_shared/mailBranding.ts` with a parity test, public asset base URL); § Pitfalls 8-12; the 203 work it extends |
</phase_requirements>

## Project Constraints (from CLAUDE.md)

- **E2E hard rule:** no task completes with a red or "did not run" E2E test; no flaky exemptions. Inside the phase: one-project runs (each new or rewritten test red first, then green) plus one targeted green run per affected project after a plan's last code commit (`tests/scripts/e2e-run.sh --run-dir tests/e2e-runs/<name> --no-db-reset --no-watch --project <p>`, one project per run). Each plan records project test-count deltas against the last full run (**`219-full-2`: 1059/1059 at `1c8f39366`**). The phase's last plan (or its verification) makes one full-suite run. On this host `E2E_SLOW_HOST=1` applies; run `openvaa-stack-up` first. A void run (exit 8, `VOID-host-suspend.txt`) is not evidence.
- **Comment hygiene** under `apps/`, `packages/`, `tests/`, `infra/`: no history, no `.planning/` paths or `D-NN` ids (only bare `see phase N`), nothing addressed to the reviewer, TSDoc on exports.
- **Svelte 5 context rule:** never destructure a reactive accessor (`appSettings`, `appCustomization`, `dataRoot`, `locale`, …) from `getAppContext()`; read `ctx.X` in the tracking scope. `t`, `getRoute` are safe to destructure.
- **Localization:** every user-facing string in all seven catalogues (`apps/frontend/messages/{en,fi,sv,da,et,fr,lb}`); a new namespace file must be added to `project.inlang/settings.json` `pathPattern` (`assert:i18n-catalog-namespaces` checks). No hard-coded default locale: use the `isDefault` entry of `staticSettings.supportedLocales`.
- **WCAG 2.1 AA**, keyboard and screen-reader usable (checklist item; the contrast grid is held to it explicitly by D-02).
- **Database changes:** edit the declarative `apps/supabase/supabase/schema/*.sql` AND add an appended migration (`assert:migrations-frozen` forbids editing old ones); `yarn db:types`, `yarn db:lint:sql`; commits carrying a migration are tagged `[db]`. SECURITY DEFINER functions set `search_path = ''`. pgTAP uses BEGIN/ROLLBACK and `create_test_data()`; silent RLS denial is asserted with `lives_ok()` + `is()`.
- **Edge Functions:** no env read followed by a defaulting operator (`assert:edge-env-defaults` Check 1); every module with a test stays vitest-importable (no remote import, no `Deno` global) (Check 2); required env vars go through `requireEnv` and must be in `functions/.env.example` (`assert:edge-function-env`); import-map-free `functions/deno.json` (spike 039: do not add an import map).
- **Adapter:** admin writes go through `createAdminWriter` (`SupabaseAdminWriter`), project-scoped via `scopedFrom` (`assert:project-scoped-queries`); route guards use `safeGetSession()`.
- **Code review checklist:** no duplicated code (one contrast implementation, one woff2 reader), no `any`, documented components, docs updated (Developers' and Publishers' guides), tests assert behaviour not incidentals.
- **No `.env` or secrets committed.**

## Summary

Phase 219 left everything the editor writes into well defined: the strict `StoredCustomizationSchema` (members `theme`, `font`, `favicon`, `publisherLogo`, `poster`, `contestantPoster`, each image `{ path, pathDark? }`), the write validator `validateStoredCustomization` (Zod + contrast, throwing `CustomizationValidationError` with per-path issues), the storage layout `<project>/project/branding/<uuid>.<ext>`, and Storage RLS that already lets holders of `project.edit_app_settings` insert, update and delete under `<project>/project/…` (`storage_path_can`, `400-storage.sql`). The read side (`_getAppCustomization`) has no cache, so "visible on the next load" needs no work. What does not exist yet: an Admin App page, a writer method that reads and conditionally writes `app_settings.customization`, a non-throwing contrast evaluation for a live grid (`deriveTheme` throws; `checkThemeContrast` returns failures only, not passing ratios; the palette derivation is private), a woff2 metrics reader the frontend server can import (it lives in `@openvaa/dev-seed`), an SVG sanitiser policy, and deletion of replaced branding objects (the Postgres cleanup triggers' whitelist does not cover `project/branding`, so the app must delete).

The contestant-production workstream's Phase 203 **has landed on this branch**: migration `00012_candidate_mail_locale_and_brand.sql` created the service-role-only `public.account_access_mail_settings(uuid)` (returns `{ defaultLocale, overrides }`), `_shared/mailTemplates.ts` renders per-locale mails with `parseMailSettings`/`render()`, pgTAP `63-candidate-mail-locale.test.sql` pins its answer, and the `candidate-mail` E2E project already observes account-access mails in Mailpit. Phase 220 extends exactly these, through a new migration **`00028`** on this branch. A separate remote branch, `origin/akita-ship-wip` (13 Dec), carries later contestant-production review waves that rewrite `mailTemplates.ts` (renames `SignInMailLocale`→`MailLocale`, `SignInMail`→`RenderedMail`, adds admin sign-in/recovery mails, exports `escapeHtml`) and renumbers migrations so that its `00027`/`00028` collide with this branch's `00027_public_branding`; whoever restacks will hit conflicts, so the branded-HTML logic should sit in a new `_shared/mailBranding.ts` with a narrow hook into `render()`.

The mail cannot import app-shared under the import-map-free Deno config (app-shared's theme code imports bare `zod`), so the content colour is computed in `_shared/` (black or white, whichever contrasts more, unless `overrides['primary-content']` pins it) and pinned to `deriveTheme` by a vitest parity test that imports app-shared source by relative path, which is the established `_shared/` parity pattern. The logo URL needs a browser-reachable Storage origin: inside the local edge runtime `SUPABASE_URL` is the internal gateway (`http://kong:8000`), so a new env var is needed, and the env-default guard forbids an `?? SUPABASE_URL` fallback.

**Primary recommendation:** Build a new Admin App route `admin/(protected)/branding` whose three groups (colours, fonts, images) post to SvelteKit form actions that gate on `callerMayOnProject('project.edit_app_settings')`, upload through the user's own client, validate the merged customization with `validateStoredCustomization`, write it with a conditional (`updated_at`) update through the admin writer, then delete the replaced branding objects; extend app-shared with a non-throwing `evaluateTheme` that `deriveTheme` itself uses; extend `account_access_mail_settings` in migration `00028` and render the branded HTML in `_shared/mailBranding.ts` with a `deriveTheme` parity test.

## Architectural Responsibility Map

| Capability | Primary Tier | Secondary Tier | Rationale |
|------------|-------------|----------------|-----------|
| Live contrast grid, colour inputs | Browser (Svelte page) | Shared (`@openvaa/app-shared` `evaluateTheme`) | Must update per keystroke; the same function the server validates with |
| Save gate (who may save) | Frontend server (form action) | Database (RLS on `app_settings`, Storage `storage_path_can`) | The action refuses early with 401/403; RLS is the authoritative boundary for the direct path (SC3) |
| Validation of the stored shape and contrast | Frontend server (`validateStoredCustomization`) | — | 219 D-01: app-side only; no DB validator |
| woff2 metrics, weight detection | Frontend server (Node, `node:zlib`) | — | Brotli decompression; the browser never parses fonts |
| SVG sanitising | Frontend server (`isomorphic-dompurify`, already a dependency) | — | Must happen before the object exists in a public bucket |
| File storage, deletion of replaced files | Database/Storage (`public-assets`, RLS) | Frontend server (calls with user's client) | Cleanup triggers do not cover `project/branding`; app deletes |
| Applying the branding to voters | Frontend SSR (existing 219 pipeline) | — | Nothing new: no cache, next load reads the column |
| Mail settings read | Database (`account_access_mail_settings`, service_role) | — | Extended by migration 00028 |
| Branded mail HTML, content colour | Edge Function `_shared/` (Deno) | Shared (parity test against app-shared) | Deno cannot import app-shared without an import map |

## Standard Stack

### Core (all already in the tree; no new package is required)

| Library | Version (locked) | Purpose | Why Standard |
|---------|---------|---------|--------------|
| `@openvaa/app-shared` | workspace | `validateStoredCustomization`, `ThemeInputSchema`, `checkThemeContrast`, `THEME_CONTRAST_PAIRS`, `formatContrastFailure`, `StoredFontSchema`, `BRANDING_ASSET_PATH`, `STORED_IMAGE_CACHE_CONTROL` | The one write validator and contrast table (219 D-01, 220 D-02) [VERIFIED: codebase] |
| `@sveltejs/kit` + `@sveltejs/adapter-node` | catalog / ^6.0.5 | Form actions with `use:enhance`, multipart uploads | Every Admin App write is a form action (`pending-tasks`, `contestants/[…]`) [VERIFIED: codebase] |
| `@supabase/supabase-js` | catalog | Storage upload/remove, conditional update through the user's session | Existing `SupabaseAdminWriter` [VERIFIED: codebase] |
| `isomorphic-dompurify` | 4.4.0 (dompurify 3.5.1, jsdom 30.1.1 in `yarn.lock`) | SVG sanitising on the server | Already a runtime dependency of the frontend (`lib/utils/sanitize.ts`); DOMPurify's README recommends jsdom server-side and warns against happy-dom [VERIFIED: yarn.lock; CITED: github.com/cure53/DOMPurify README] |
| `zod` | catalog (4.3.6) | Schemas | Project standard [VERIFIED: codebase comment in `storedImage.schema.ts`] |
| `node:zlib` (`brotliDecompressSync`) | Node 24 | woff2 decompression for metrics | Used by `packages/dev-seed/src/fonts/readWoff2Metrics.ts` [VERIFIED: codebase] |

### Supporting

| Item | Purpose | When to Use |
|------|---------|-------------|
| `readWoff2Metrics` (move from dev-seed) | Regular-face metrics, `usWeightClass`, `fvar` `wght` range | Font upload action; dev-seed keeps using it from its new home |
| `cheerio` (tests, already used by `emailBucket.fixture.ts`) | Parse Mailpit HTML in E2E | Branded-mail assertions |
| `tests/tests/utils/branding.ts` | `expectPalettePainted`, `expectHeaderLogo`, `expectBrandFavicon`, `expectPoster`, `publicAssetUrl` | Proving SC2 on the voter app after an editor save |
| `tests/tests/utils/accountAccessClient.ts` | `requestLink`, `requestRecovery` | Triggering the mails for D-09 |

### Alternatives Considered

| Instead of | Could Use | Tradeoff |
|------------|-----------|----------|
| Form actions + user's client | A SECURITY DEFINER RPC `set_project_branding` | Would put validation nowhere new (no DB validator per 219 D-01), add a migration and a second write path; RLS already decides |
| Server-side upload | Browser uploads straight to Storage | Avoids adapter-node's body limit, but sanitising and metrics would run after the object is already public; rejected |
| `_shared/` copy + parity test | Deno import of app-shared | Bare `zod` import is unresolvable under the import-map-free `deno.json`; adding an import map is forbidden by spike 039 |
| DOMPurify | Hand-rolled XML allow-list | Hand-rolled sanitisers miss parser differentials; DOMPurify is already shipped |

**Installation:** none. No new package.

## Package Legitimacy Audit

No new external package is installed by this phase. `isomorphic-dompurify` (4.4.0), `dompurify` (3.5.1) and `jsdom` (30.1.1) are already locked in `yarn.lock` and shipped. slopcheck was not run because there is nothing to install.

| Package | Registry | Source Repo | slopcheck | Disposition |
|---------|----------|-------------|-----------|-------------|
| isomorphic-dompurify | npm | github.com/kkomelin/isomorphic-dompurify | not run (already installed) | Existing dependency, reused |

**Packages removed due to slopcheck [SLOP] verdict:** none
**Packages flagged as suspicious [SUS]:** none

## Key Codebase Findings

### F1. What the stored customization holds (the editor's write target)
`packages/app-shared/src/data/schemas/storedCustomization.schema.ts` [VERIFIED]:
- Colours: `theme: { light: ThemeColorInput, dark?: ThemeColorInput }`, each scheme `primary, secondary, accent, neutral, base-100, warning` (six-digit hex), `tint?`, `overrides?` (any `DERIVED_KEYS` key).
- Fonts: `font` = `{ source: 'upload', family, style: 'sans'|'serif', faces: [{ path (BRANDING_ASSET_PATH, .woff2 only), weight: 400|700|{min,max}, italic? }], metrics }` or `{ source: 'stylesheet', family, style, stylesheetUrl (https) }`.
- Images: **the logo is `publisherLogo`** (there is no `logo` member; `AppLogo.svelte` shows `publisherLogo` with `pathDark` via `<picture>`), `favicon`, `poster`, `contestantPoster`, each `StoredImageSchema { path, pathDark?, alt?, width?, height?, focalPoint? }`. Image `path` is a free string in the schema (only font paths are pattern-checked).
- Untouched by the editor but present in the same column: `publisherName`, `translationOverrides`, `contestantAppFAQ`. The editor must preserve them (read-modify-write).

### F2. Who can write, and the "admin grant" question (SC3)
- `app_settings` INSERT/UPDATE/DELETE policies and Storage writes under `<project>/project/...` all ask `user_can('project', project_id, 'project.edit_app_settings')` [VERIFIED: `302-rls.sql:1412-1462`, `400-storage.sql` `storage_path_can`].
- Holders of `project.edit_app_settings`: global admin, account admin, project admin, **and project editor** [VERIFIED: `grant_role_permissions`, `301-auth-functions.sql`; the matrix comment: "The editor keeps the app's face (app_settings)"].
- The Admin App itself admits `ADMIN_GRANTS` = global/account/project admin **and project editor** [VERIFIED: `lib/auth/roles.ts:68`].
- So "the project's admin grant" maps naturally to "an Admin App grant that reaches the project", i.e. the holders of `project.edit_app_settings`. Refusing project editors would need a migration that splits the `app_settings` UPDATE policy by column or moves customization behind a definer RPC. **See Open Question 1.** This research assumes editors may save (consistent with the matrix and the Admin App admission).
- RLS on UPDATE refuses silently: a non-holder's `PATCH app_settings` returns success with **0 rows** (not an error). The writer must `.select()` the updated row and treat 0 rows as forbidden/changed; the negative test must assert the row is unchanged.

### F3. Contrast evaluation for a live grid does not exist yet
- `deriveTheme(input)` throws `ThemeContrastError` on any failure, with `failures` only; the resolved palette is not returned on failure. `derivePalette`/`deriveDarkInput`/`overriddenKeys` are private. `checkThemeContrast` returns failing pairs only, not passing ratios [VERIFIED: `deriveTheme.ts`, `contrastPairs.ts`].
- `THEME_CONTRAST_PAIRS` = 8 content pairs + 3 base-content pairs + 24 coloured-on-base pairs + 1 progress-label + 6 non-text = **42 pairs per scheme, 84 in both** [VERIFIED: arithmetic over `contrastPairs.ts`].
- D-02 requires the grid to use the same check as the write path. Recommended app-shared refactor (Pattern 2): split `checkThemeContrast` into `measureThemeContrast` (every pair with `ratio`, `minimum`, `passes`, `override?`) with `checkThemeContrast` = its failures; export `evaluateTheme(input): { theme, results, failures }` that never throws on contrast; make `deriveTheme` call `evaluateTheme` and throw when `failures.length > 0`. Behaviour of `deriveTheme`, `validateStoredCustomization` and every existing test stays identical.

### F4. Font upload needs the dev-seed reader on the frontend server
- `packages/dev-seed/src/fonts/readWoff2Metrics.ts` exports `readWoff2Metrics(bytes, name)` → `{ unitsPerEm, ascent, descent, lineGap, xWidthAvg, usWeightClass, wghtRange? }`, `WOFF2_MAX_BYTES = 2 MiB`, bounds-checked, imports `node:zlib` [VERIFIED].
- The frontend does not depend on dev-seed. Move the reader (and its tests) into `@openvaa/app-shared` behind a **separate, Node-only subpath export** (e.g. `@openvaa/app-shared/fonts` with its own tsup entry and `exports` entry), never in the main barrel that the browser bundle imports; dev-seed imports it from there. This keeps one implementation (checklist: no repeated code). Alternative: a new canonical package `packages/font-metrics` (shape of `@openvaa/core`) if adding a subpath to app-shared is unwelcome. **Planner's call; both keep one copy.**
- The font action detects faces from `usWeightClass`/`wghtRange` and the `italic` choice, then builds the `StoredFont` and lets `validateStoredCustomization` enforce the 400+700 (or variable 400-700) rule.

### F5. Storage paths, cleanup, and existing upload patterns
- Branding paths: `<projectId>/project/branding/<uuid>.<ext>`; `upsert: false`, `cacheControl: STORED_IMAGE_CACHE_CONTROL` (`'31536000, immutable'`), content type from a fixed extension map [VERIFIED: `dev-seed/src/supabaseAdminClient.ts:898-920`].
- `delete_storage_object` refuses any path not shaped `<uuid>/<table>/<uuid>/<uuid>.<ext>`, so no trigger deletes branding files; Phase 219 left replace-time cleanup to this phase [VERIFIED: `400-storage.sql:633`; 219-RESEARCH line 342].
- `project_delete_public_assets` lets a `project.edit_app_settings` holder delete under `<project>/project/…` with their own client [VERIFIED].
- Existing pattern to copy: `SupabaseAdminWriter.uploadEntityImage` (upload, write, remove the upload if the write did not land) and `#removeUploadedImage` (best-effort remove, logged by kind only) [VERIFIED: `supabaseAdminWriter.ts:571-600, 867-875`]. The `pending-tasks` `uploadPartyImage` action shows the form-action shape: gate first, then `formData()`, file type/size check, typed outcome → `fail(400|401|403|409|500, { type: 'error', error })`.

### F6. 203's mail pipeline (what BRAND-06 extends)
- `account_access_mail_settings(p_project_id)` (`schema/502-email-helpers.sql:214-262`, migration `00012`): `LANGUAGE sql STABLE`, `search_path=''`, **not** SECURITY DEFINER, EXECUTE revoked from PUBLIC/anon/authenticated, granted to service_role only. Returns `{ defaultLocale, overrides }` where overrides holds only `dynamic.appName` and `accountAccess.%` [VERIFIED].
- pgTAP `63-candidate-mail-locale.test.sql` asserts it returns "nothing else of the customisation" (e.g. `::text NOT LIKE '%Julkaisija%'`). The extension must keep those assertions true for non-branding members and add its own file (`78-…`) [VERIFIED].
- `account-access/index.ts` calls it at two sites (lines ~299 and ~413) and passes the answer to `parseMailSettings`; sign-in and recovery mails render through `render()` in `_shared/mailTemplates.ts`, whose html is `<div lang=…><p>intro</p><p><a href>label</a></p><p>once</p><p>ignore</p></div>`, all escaped [VERIFIED].
- Mail locales: `SIGN_IN_MAIL_LOCALES = da, en, et, fi, fr, lb, sv`; the deployment's `supportedLocales` = **en, fi, sv** (`staticSettings.ts`) [VERIFIED]. D-09 "every supported locale" = en, fi, sv in E2E; unit tests cover all seven.

### F7. The logo URL needs a public Storage origin the function does not have today
- Functions read `SUPABASE_URL` (platform-set). Inside the local edge runtime this is the internal gateway `http://kong:8000` (the repo's `localSupabaseUrl.test.ts` lists it as a local URL; `seed.sql` stores it as `storage_config.supabase_url`) [VERIFIED: codebase; the runtime value itself is ASSUMED, see A2]. A mail `<img src="http://kong:8000/...">` is unreachable from a mail client or the Mailpit viewer.
- `assert:edge-env-defaults` Check 1 forbids `Deno.env.get('X') ?? …`; `assert:env-pair-registry` already registers the pair `SUPABASE_URL` (Deno) ↔ `PUBLIC_SUPABASE_URL` (frontend) [VERIFIED: script headers].
- Recommendation: a new function env var with its own name (e.g. `PUBLIC_ASSETS_URL` or `STORAGE_PUBLIC_URL`: the browser-facing Supabase origin). Read it **without a fallback**; when it is unset or not a valid `http(s)` origin, the mail renders without the logo (text heading) but keeps the button colours. Add it to `functions/.env.example`, the E2E wrapper's generated `edge.env` (`tests/scripts/e2e-run.sh`, the `fromTemplate`/literal list near line 860: value `http://127.0.0.1:54321`), and the Terraform `infra/modules/supabase/function-secrets.tf` secrets (hosted: the project's `https://<ref>.supabase.co`), plus the deployment docs. Check whether `assert:env-pair-registry` must list it.

### F8. Restack hazard from `origin/akita-ship-wip`
- That branch (head `42560169a`, 13 Dec) renumbers migrations (`00026_feedback_limit_on_access_throttle`, `00027_contestant_production_review`, `00028_preference_order_questions`, … `00032`) and rewrites `_shared/mailTemplates.ts` (+625/−440 vs HEAD) [VERIFIED: `git ls-tree`, `git diff --stat`]. It is not an ancestor of HEAD.
- Consequences: (a) number the new migration `00028` here and expect renumbering on restack; (b) keep edits to `mailTemplates.ts` minimal (one optional `branding` parameter on the two render calls, or a post-render HTML builder) and put the logic in a new `_shared/mailBranding.ts` + test; (c) `akita` adds `renderAdminSignInMail`/`renderAdminRecoveryMail`, which should get the same branding when the stacks meet.

### F9. Upload body size in production
- adapter-node rejects request bodies over `BODY_SIZE_LIMIT`, default 512K, with 413; form actions are subject to it; the Vite dev server (which E2E uses) does not enforce it [CITED: community reports in Sources; MEDIUM]. The repo sets no `BODY_SIZE_LIMIT` (Dockerfile `ENV` lines and infra checked; `infra/local/check-proxy-sigterm.sh` states "the adapter's BODY_SIZE_LIMIT of 512K") [VERIFIED].
- The existing party-logo action allows 5 MiB, so it is already over the production limit (pre-existing). The branding uploads (woff2 up to 2 MiB, images) need either `ENV BODY_SIZE_LIMIT=…` in `apps/frontend/Dockerfile` (and the docker-compose prod-test file), or per-request limits under 512K. Recommend setting `BODY_SIZE_LIMIT` (e.g. `6M`) in the Dockerfile, one file per request, and server-side size checks per slot. E2E will not catch a mistake here; a unit or docker-compose smoke check is needed.

## Architecture Patterns

### System Architecture Diagram

```
Admin (browser)                                       Frontend server (SvelteKit, adapter-node)                Supabase
───────────────                                       ─────────────────────────────────────────                ────────
/admin/branding page ──load──────────────────────────> +page.server load
  colours form (6 inputs + tint ×2, Advanced)            └─ adminWriter.getBranding() ─────────────────────────> app_settings.customization, updated_at (RLS read)
  │  on input: evaluateTheme(input) (app-shared)       
  │  → 84-row grid, failing list, Save disabled       
  │                                                     
  ├─ POST ?/saveColours ─────────────────────────────> gate: session + callerMayOnProject('project.edit_app_settings') ──> user_can RPC
  ├─ POST ?/saveFont (woff2 files | stylesheet URL) ─>   ├─ woff2: size/signature → readWoff2Metrics → faces
  ├─ POST ?/saveImage (slot, light|dark file) ───────>   ├─ svg (logo/favicon only): DOMPurify(svg) → post-check → bytes
  └─ POST ?/reset (group) ───────────────────────────>   ├─ upload new objects (user client) ──────────────────────> public-assets/<p>/project/branding/<uuid>.<ext> (Storage RLS)
                                                         ├─ merge group into stored customization; validateStoredCustomization
                                                         │     └─ refused → delete new uploads → fail(400, issues)
                                                         ├─ UPDATE … WHERE updated_at = expected RETURNING ──────────> app_settings (RLS: edit_app_settings)
                                                         │     └─ 0 rows → delete new uploads → fail(409|403)
                                                         └─ delete replaced/reset objects (best effort) ───────────> public-assets remove
  ◀── result; invalidateAll → root layout re-reads customization (ProjectTheme etc.)

Voter (next load) ── SSR root +layout.ts ── _getAppCustomization (no cache) ── app_settings / get_public_app_settings

Contestant/admin asks for a link ──> account-access (Edge Function, Deno)
                                       ├─ account_access_mail_settings(project) ─(service_role)─> { defaultLocale, overrides, branding: { light theme inputs, logo path } }   [migration 00028]
                                       ├─ parseMailSettings → parseMailBranding (_shared/mailBranding.ts): hex checks, path regex, content colour, ratio ≥ 4.5
                                       ├─ render(): text part unchanged; html: [logo img | app-name text] + button(primary, content) or today's plain html when unbranded
                                       └─ SMTP ─> Mailpit (local) / provider
```

### Recommended Project Structure

```
packages/app-shared/src/settings/theme/
├── contrastPairs.ts            # + measureThemeContrast (every pair), checkThemeContrast = failures of it
├── deriveTheme.ts              # + evaluateTheme (non-throwing); deriveTheme throws from it
└── (fonts subpath)             # readWoff2Metrics moved here behind a Node-only export (or a new package)

apps/frontend/src/
├── routes/admin/(protected)/branding/
│   ├── +page.server.ts         # load + actions: saveColours, saveFont, saveImage, removeImage, reset
│   ├── +page.svelte            # three sections, status line, invalidateAll on success
│   └── page.server.test.ts     # action gate order, validation, cleanup on failure
├── lib/admin/branding/
│   ├── components/ColourInputs.svelte, ContrastGrid.svelte, FontForm.svelte, ImageSlot.svelte
│   ├── brandingForm.ts         # form ↔ ThemeInput mapping, empty dark = derived
│   └── *.test.ts
├── lib/server/branding/
│   ├── sanitizeSvg.ts (+test)  # DOMPurify SVG profile + post-check
│   └── brandingUpload.ts (+test) # type/size/signature checks per slot, path builder
├── lib/api/adapters/supabase/adminWriter/supabaseAdminWriter.ts  # + getBranding, saveBranding, upload/remove branding objects
├── lib/routes/route.ts         # + AdminAppBranding
└── messages/*/adminApp.branding.json (7 locales) + project.inlang pathPattern

apps/supabase/supabase/
├── schema/502-email-helpers.sql            # account_access_mail_settings answers `branding`
├── migrations/00028_account_mail_branding.sql
├── tests/database/78-account-mail-branding.test.sql
└── functions/_shared/mailBranding.ts (+ mailBranding.test.ts, parity with deriveTheme)

tests/tests/specs/perm/perm-branding-editor.spec.ts (+ setup/teardown via the perm triad)
```

### Pattern 1: Form action gate, validate, conditional write, cleanup

**What:** Each save is one action; order is gate → read form → upload → merge + validate → conditional update → delete replaced objects.
**When to use:** All five branding actions.

```typescript
// Sketch, following routes/admin/(protected)/pending-tasks/+page.server.ts and SupabaseAdminWriter.uploadEntityImage
saveColours: async (event) => {
  const denied = await requireBrandingEditor(event); // session (safeGetSession) → callerMayOnProject('project.edit_app_settings'); 401/403
  if (denied) return denied;
  const form = await event.request.formData();
  const theme = themeInputOf(form);                  // strings → ThemeInput; empty dark = omitted
  const writer = createAdminWriter({ fetch: event.fetch, locals: event.locals });
  const current = await writer.getBranding();        // { customization, version: updated_at }
  if (current.type !== 'ok') return failure(500);
  const next = { ...current.customization, theme };
  let stored: StoredCustomization;
  try { stored = validateStoredCustomization(next); }
  catch (e) { if (e instanceof CustomizationValidationError) return fail(400, { type: 'invalid', issues: e.issues }); throw e; }
  const outcome = await writer.saveBranding(stored, formVersion(form)); // UPDATE … eq('updated_at', v).select('updated_at')
  // 0 rows → 'changed' (409) or 'forbidden' (403): decide by re-asking callerMayOnProject
  return outcomeToResult(outcome);
}
```

Notes: the gate must run before `formData()` (the `requireAdminAction` docblock's "order is the property"). `requireAdminIdentity` asks `project.edit_questions`; the branding gate should ask `project.edit_app_settings`, the permission the table's own policies ask. Prefer adding a permission parameter to the shared decision over a parallel gate, to keep one definition of "admin" (see the module's own docblock about drift).

### Pattern 2: One contrast implementation for grid and write path

```typescript
// packages/app-shared/src/settings/theme/contrastPairs.ts (sketch)
export type ContrastResult = ContrastFailure & { readonly passes: boolean };
export function measureThemeContrast(palette, scheme, overridden = new Set(), pairs = THEME_CONTRAST_PAIRS): Array<ContrastResult> { /* the existing loop without `continue` */ }
export function checkThemeContrast(...args) { return measureThemeContrast(...args).filter((r) => !r.passes).map(stripPasses); }

// deriveTheme.ts (sketch)
export function evaluateTheme(input: ThemeInput): { theme: ResolvedTheme; results: ReadonlyArray<ContrastResult>; failures: ReadonlyArray<ContrastFailure> } { /* current body minus the throw */ }
export function deriveTheme(input: ThemeInput): ResolvedTheme {
  const { theme, failures } = evaluateTheme(input);
  if (failures.length > 0) throw new ThemeContrastError(failures);
  return theme;
}
```

The browser calls `evaluateTheme` only once every field parses as `HexColorSchema` (partial input shows field errors, no grid recompute). Save is disabled while `failures.length > 0` and the server re-validates with `validateStoredCustomization` regardless (the browser state is not trusted).

### Pattern 3: Accessible contrast grid

- A `<table>` per scheme with `<caption>` (scheme name, "derived" when the dark inputs are empty: label `dark (derived)` already comes from `ContrastSchemeLabel`), column headers (foreground, background, sample, ratio, minimum, result), the sample cell rendering foreground text on the background, the ratio as text (`4.62:1`), result as text ("Pass"/"Fails 4.5:1") plus an icon with no meaning carried by colour alone.
- A summary above Save: "N pairs fail" with the list of `formatContrastFailure`-style names, linked to Save by `aria-describedby`; an `aria-live="polite"` status announcing the count change (debounced), not the whole table.
- 84 rows: offer a "Show only failing pairs" toggle defaulting to on when any fail, so keyboard and screen-reader users are not walked through 84 rows; the full table stays available.
- Colour control: a text input (hex, `pattern`, labelled, error via `aria-describedby`) paired with a native `<input type="color">` that mirrors it. The native picker alone gives no hex text entry in some browsers and no error state.

### Pattern 4: Upload rules per slot (Claude's discretion, recommended values)

| Slot | Accepted | Max size | Notes |
|------|----------|----------|-------|
| `publisherLogo.path`/`pathDark` | png, jpeg, webp, svg | 2 MiB raster, 256 KiB svg | svg sanitised |
| `favicon.path`/`pathDark` | png, jpeg, webp, svg | 512 KiB raster, 64 KiB svg | svg sanitised |
| `poster`/`contestantPoster` (+dark) | png, jpeg, webp | 5 MiB | raster only (D-06) |
| font faces | woff2 | 2 MiB each (`WOFF2_MAX_BYTES`) | signature `wOF2`, metrics read |

Check the type by **magic bytes**, not the client's `File.type` or name (PNG `89 50 4E 47`, JPEG `FF D8 FF`, WebP `RIFF….WEBP`, woff2 `wOF2`; SVG by successful parse with an `<svg>` root). Store with a content type from a fixed map and an extension from the detected type. Path: `${projectId}/project/branding/${crypto.randomUUID()}.${ext}` (lowercase uuid; font paths must match `BRANDING_ASSET_PATH`).

### Pattern 5: SVG sanitising

```typescript
// apps/frontend/src/lib/server/branding/sanitizeSvg.ts (sketch)
import DOMPurify from 'isomorphic-dompurify';
const clean = DOMPurify.sanitize(source, {
  USE_PROFILES: { svg: true, svgFilters: true },
  FORBID_TAGS: ['foreignObject', 'style', 'script'],
  PARSER_MEDIA_TYPE: 'application/xhtml+xml', NAMESPACE: 'http://www.w3.org/2000/svg' // keep it well-formed XML
});
// then a post-check on the result (re-parse): refuse when any href/xlink:href is not a same-document '#id',
// any attribute value or <style> holds url( to anything but '#', the root is not <svg>, or the result is empty.
```

DOMPurify's README says `DOMPurify.removed` must not be used for security decisions, so "reject" is decided by the post-check on the output, not by what was removed [CITED: DOMPurify README]. Store the sanitised output, not the original. A unit-test corpus must include `<script>`, `onload=`, `<foreignObject>`, `<use href="https://…">`, `<image href="data:…">`, `xlink:href="javascript:…"`, CSS `@import`/`url(https://…)`, and a benign logo that must survive and still render as `<img>` (assert `xmlns` kept). Whether the XHTML parser options keep `xmlns` and namespaced `xlink:` attributes is [ASSUMED]; Wave 0 test decides.

### Pattern 6: Branded account mail

**Migration `00028_account_mail_branding.sql`** (and the same edit in `schema/502-email-helpers.sql`): `account_access_mail_settings` adds a `branding` member, shape-filtered in SQL like `00027` does for `get_public_app_settings`:

```sql
-- sketch: inside jsonb_build_object(...)
'branding', jsonb_build_object(
  'theme', CASE WHEN jsonb_typeof(s.customization #> '{theme,light}') = 'object' THEN s.customization #> '{theme,light}' END,
  'logo',  CASE WHEN jsonb_typeof(s.customization #> '{publisherLogo,path}') = 'string' THEN s.customization #> '{publisherLogo,path}' END
)
```

Keep signature, `STABLE`, `search_path = ''`, non-definer and the service_role-only grant; `CREATE OR REPLACE` in the migration with a WHAT IT ADDS/CHANGES/LEAVES header like `00027`. New pgTAP file asserts: branding present for a branded project; null members for none; no other member leaks (publisherName text, translationOverrides other than the allowed keys, poster paths); still not executable by anon/authenticated. Then `yarn db:types` (the function returns `jsonb`, so types do not change shape, but run it) and `yarn db:lint:sql`.

**`_shared/mailBranding.ts`** (pure, vitest-importable, no `Deno` global):
- `parseMailBranding(raw, { projectId, assetsOrigin })` → `{ logoUrl: string | null; button: { background: string; color: string } | null }`. Accept `primary` only as `^#[0-9a-fA-F]{6}$`; content = `overrides['primary-content']` when a valid hex, else black or white by higher WCAG contrast (the `contentColor` rule of `deriveTheme`); drop the button when the pair is below 4.5:1. Accept the logo only when it matches `^<projectId>/project/branding/<uuid>\.(png|jpe?g|webp)$` and `assetsOrigin` is set; SVG → `null` (text fallback, D-08). URL = `${assetsOrigin}/storage/v1/object/public/public-assets/${path}`, HTML-escaped.
- A `render()` hook that, when branding is non-null, returns the branded html: an optional logo row `<img src alt="{appName}" height="48" style="display:block;border:0;height:48px;width:auto">` or, for no raster logo, the app name as text; the link as a "bulletproof" button (a `role="presentation"` table cell with `bgcolor` and an `<a>` styled `display:inline-block;padding:12px 20px;background:#…;color:#…;text-decoration:none;font-weight:bold`); the other paragraphs as today. With `branding === null` the html must be **byte-identical** to today's (existing `mailTemplates.test.ts` expectations stay green unchanged; D-07).
- **Parity test** `mailBranding.test.ts`: import `deriveTheme` from `../../../../../packages/app-shared/src/settings/theme/deriveTheme.ts` (precedent: `mailTemplates.test.ts` imports app-shared source by relative path) and assert, over a corpus (the `perm-branding` theme, the static theme inputs, dark/light primaries, a pinned `primary-content` override), that the mail's content colour equals `deriveTheme(input).light['primary-content']`.

### Anti-Patterns to Avoid
- **A second contrast or derivation implementation in the frontend** (D-02). Refactor app-shared instead.
- **Writing the whole customization from browser state.** Always merge server-side over the freshly read row, or translation overrides and the FAQ written meanwhile are lost.
- **Trusting `File.type`/filename** for the slot rules.
- **`Deno.env.get('X') ?? Deno.env.get('SUPABASE_URL')`** — fails `assert:edge-env-defaults`.
- **Adding an import map to `functions/deno.json`** to reach app-shared (spike 039).
- **Reading JS dark-mode state for the logo** (BRAND-03): the editor's previews follow the same `<picture>` rule.
- **Keeping editor drafts in localStorage/sessionStorage:** any new key must be allowed in `tests/tests/utils/privacyAllowlists.ts`; the editor needs none.
- **Destructuring `appCustomization`/`appSettings`** from `getAppContext()` in the page.

## Don't Hand-Roll

| Problem | Don't Build | Use Instead | Why |
|---------|-------------|-------------|-----|
| Customization validation | New per-group Zod checks | `validateStoredCustomization` on the merged object | 219 D-01: one write validator |
| Contrast ratios | Frontend luminance code | app-shared `measureThemeContrast`/`evaluateTheme` (new exports over existing code) | D-02 |
| SVG sanitising | Regex/XML allow-list | `isomorphic-dompurify` (in tree) + output post-check | Parser differentials, namespace tricks |
| woff2 parsing | A second reader | Move `readWoff2Metrics` | Bounds-checked, tested, already used |
| Authority | Reading the JWT grants claim | `callerMayOnProject('project.edit_app_settings')` → `user_can` | Checklist; forged-cookie history in `requireAdminIdentity` |
| Public asset URLs (frontend) | String concat | `toPublicAssetUrl`/`parseStoredImage` (`storageUrl.ts`) | Existing helper |
| Mailpit access | New HTTP code | `fixtures/shared/emailBucket.fixture.ts` | Existing |

**Key insight:** every risky part of this phase (validation, contrast, permission, font parsing, mail locale/override handling) already has exactly one implementation; the phase's job is to expose them, not to re-implement them.

## Runtime State Inventory

Not a rename/refactor phase. One related item: branding objects written before this phase (by dev-seed or by hand) are not referenced by any cleanup trigger; the editor's delete-on-replace covers only what it replaces. Orphans from earlier writes stay until the dev-seed writer or teardown removes the prefix. Nothing else applies (no OS registrations, secrets renamed, or build artifacts).

## Common Pitfalls

### Pitfall 1: RLS UPDATE denial is silent
**What goes wrong:** A non-holder's update "succeeds" with 0 rows; the action reports success.
**How to avoid:** `.update(...).eq('updated_at', expected).select('updated_at')`; 0 rows → ask `callerMayOnProject` to tell 403 from 409. pgTAP uses `lives_ok` + `is(unchanged)`.

### Pitfall 2: Losing unrelated customization members
**What goes wrong:** The editor writes `{ theme, font, … }` from its form and drops `translationOverrides`, `contestantAppFAQ`, `publisherName`.
**How to avoid:** Read row + `updated_at` in the action, merge one group, validate the whole, conditional update. Unit test: a row with overrides survives a colour save.

### Pitfall 3: Pre-existing invalid members block every save
**What goes wrong:** A member written by `bulk_import` or by hand fails the strict write schema, so every save is refused for a reason unrelated to the form.
**How to avoid:** Show the validator's issues by path on the page (they name the member). Do not silently drop them; Open Question 3.

### Pitfall 4: Orphaned and over-deleted objects
**What goes wrong:** Upload succeeds, write fails → orphan; or delete runs before the write commits → row names a missing object.
**How to avoid:** Upload → write → delete replaced (only paths matching this project's branding prefix and no longer referenced by the new customization); on write failure delete the new uploads. Best-effort deletes log by kind only.

### Pitfall 5: Body size limit in production only
See F9. E2E runs on the Vite dev server and will not see a 413.

### Pitfall 6: The editor itself re-themes mid-edit
After saving colours, `invalidateAll` re-runs the root load and `ProjectTheme` repaints the Admin App in the new palette. Expected, but focus and status announcements must survive the reload (the contestants page's "announced in the page's status line" pattern).

### Pitfall 7: Font upload faces and metrics
The metrics stored must be the **regular (400 normal, or the variable) face's**. Reject an upload set whose weights do not satisfy the 400+700/variable rule before uploading anything (read metrics first, upload after), so a refused set leaves no objects.

### Pitfall 8: SVG logo in mail
Linked SVG `<img>` is not rendered by Gmail and Outlook for Windows [CITED: caniemail summary via search; MEDIUM]. D-08's fallback (text when the light logo is SVG) is the right default. **The `perm-branding` E2E template's logo is `logo.svg`** (`packages/dev-seed/src/assets/branding/`), so a mail E2E on that dataset would only ever prove the text fallback; the branded-mail proof needs a raster light logo (uploaded through the editor in the new spec, or a PNG asset in a template).

### Pitfall 9: Internal Storage URL in the mail
See F7. `http://kong:8000/...` in a mail is a broken image. Assert the `src` origin in E2E equals the browser-facing Supabase URL (`tests/tests/utils/branding.ts` `browserSupabaseUrl()`), and fetch it (200, image content type).

### Pitfall 10: Style injection in mail HTML
Colours and paths come from a column anyone with `edit_app_settings` can write directly (bypassing the app validator). Validate hex and path shapes in `_shared/` before they enter `style`/`src`; escape everything.

### Pitfall 11: Byte-identical unbranded mail
D-07 "looks as they do today": an unbranded project must take the existing code path unchanged; do not "normalise" the plain template while adding the branded one. The existing `mailTemplates.test.ts` assertions are the guard; the E2E asserts the unbranded HTML has no `<img>` and no `bgcolor`.

### Pitfall 12: Perm-chain collisions in E2E
Every perm setup REPLACEs the shared `app_settings` row, and `candidate-mail`/`admin-account-flows` sit in `PERM_CHAIN_ANCHOR` for that reason (`tests/playwright.config.ts:273-296, 305-320`). An editor spec that saves branding must be a **perm chain entry** (its own triad, e.g. after `perm-branding`), restore an empty customization and remove its objects in `afterAll`/teardown, and must not run in parallel with voter journeys.

## Code Examples

### Existing gate decision to parameterise (source: `apps/frontend/src/lib/server/admin/requireAdminIdentity.ts`)
```typescript
administersProject = await createAdminWriter({ fetch, locals }).callerMayOnProject('project.edit_questions');
```
The branding actions need the same decision with `'project.edit_app_settings'`.

### Existing upload-then-write-then-clean pattern (source: `supabaseAdminWriter.ts:571-600`)
```typescript
path = await uploadEntityImageFile({ client: this.supabase, projectId: this.projectId, table, id, file });
const outcome = await this.updateEntity(type, id, { image: { path } }, expectedVersion);
if (outcome.type !== 'saved') await this.#removeUploadedImage(path);
```

### Existing mail render site to hook (source: `_shared/mailTemplates.ts` `render()`)
```typescript
html:
  `<div lang="${resolved}"><p>${escapeHtml(intro)}</p>` +
  `<p><a href="${escapeHtml(link)}">${escapeHtml(linkLabel)}</a></p>` +
  `<p>${escapeHtml(once)}</p><p>${escapeHtml(ignore)}</p></div>`
```

## State of the Art

| Old Approach | Current Approach | When Changed | Impact |
|--------------|------------------|--------------|--------|
| Branding only via dev-seed/bulk import | Admin editor (this phase) | Phase 220 | Write validator gains its second caller |
| Plain account mail with app name and overrides | + logo and primary button | 203 → 220 | `account_access_mail_settings` grows a `branding` member |
| Copies of modules per function | `functions/_shared/` with parity tests | spikes 037-040 | Mail branding lives in `_shared/` |

## Assumptions Log

| # | Claim | Section | Risk if Wrong |
|---|-------|---------|---------------|
| A1 | Project editors (who hold `project.edit_app_settings` and are admitted to the Admin App) count as holding "the project's admin grant" and may save branding | F2, Open Q1 | If the user means project admins only, a migration splitting customization writes from `app_settings` UPDATE is needed, and the E2E/pgTAP negative cases change |
| A2 | Inside the local edge runtime `SUPABASE_URL` is `http://kong:8000`, unreachable from a mail client | F7 | If it is the host URL, the new env var is unnecessary locally (still needed for clarity on hosted custom domains) |
| A3 | adapter-node's default `BODY_SIZE_LIMIT` is 512K and applies to multipart form actions | F9 | If larger, the Dockerfile change is harmless |
| A4 | DOMPurify with `PARSER_MEDIA_TYPE: 'application/xhtml+xml'` + SVG namespace returns well-formed standalone SVG keeping `xmlns` | Pattern 5 | Sanitised logos would not render as `<img>`; fall back to serialising via jsdom `XMLSerializer` |
| A5 | Gmail and Outlook (Windows) do not render linked SVG images in mail | Pitfall 8 | Low; the text fallback is safe either way |
| A6 | vitest in `apps/supabase` resolves `zod` when importing app-shared `deriveTheme.ts` source (root `node_modules/zod` exists) | Pattern 6 | Parity test cannot import; alternative is importing the built `@openvaa/app-shared` |
| A7 | Recommended size limits (Pattern 4) | Pattern 4 | Discretionary; adjust freely |

## Open Questions (RESOLVED)

All five are resolved; the decisions are in 220-CONTEXT.md.

1. **Do project editors count as "the project's admin grant"?**
   - Known: the DB permission and the Admin App admission both include editors; the matrix comment assigns `app_settings` to editors deliberately.
   - Unclear: SC3/BRAND-05 wording says "admin grant".
   - Recommendation: allow `project.edit_app_settings` holders (no migration), state it in the docs and the Publishers' guide; ask the user to confirm before planning locks it. Negative tests: a candidate session, an admin of another project, and anon.
   - **RESOLVED → D-10:** every holder of `project.edit_app_settings` (project admins and editors); no policy migration.
2. **Name and hosted value of the public Storage origin for mail.**
   - Recommendation: a distinct name such as `PUBLIC_ASSETS_URL` (the planner chooses; avoid `PUBLIC_SUPABASE_URL`, which the pair registry already treats as the frontend twin of `SUPABASE_URL`); read it without a fallback, and when it is absent send no logo. Terraform sends `https://<ref>.supabase.co`. Check `assert:env-pair-registry` and `assert:env-names-current` expectations.
   - **RESOLVED → D-13:** `PUBLIC_ASSETS_URL`, no fallback, in `functions/.env.example`, the E2E wrapper's edge env and Terraform `function-secrets.tf`; branded HTML in `_shared/mailBranding.ts`.
3. **Invalid non-branding members in the stored row.** Refuse the save naming them (recommended), or validate only the edited group? Refusing keeps the single validator's guarantee.
   - **RESOLVED → D-11:** the editor refuses the save and names the invalid member.
4. **Poster `alt` text** is a plain string in `StoredImageSchema`, not localized. The editor should either not offer it or treat posters as decorative; check `PosterImage.svelte` before planning the field.
   - **RESOLVED → D-12:** poster alt text becomes a localized string; the editor offers an alt field per locale (shape in plan 03, editor fields in plan 10).
5. **Admin variants of the mails** exist on `origin/akita-ship-wip` only; when the stacks meet, they should take the same branding hook.
   - **RESOLVED (deferred to the restack onto `akita-ship-wip`):** the admin sign-in/recovery render functions there get the same branding hook; recorded in plan 05's output section (the branded-mail plan).

## Environment Availability

| Dependency | Required By | Available | Version | Fallback |
|------------|------------|-----------|---------|----------|
| Node | frontend, tests | ✓ | 24.21.0 | — |
| Docker | Supabase local, E2E | installed, daemon not started | 29.9.3 | `openvaa-stack-up` |
| Supabase CLI | db reset, pgTAP, functions serve | ✓ | 2.118.0 | — |
| Deno | `yarn typecheck` of functions | ✓ (`node_modules/.bin/deno`, pinned 2.9.6) | 2.9.6 | — |
| Playwright | E2E | ✓ (`node_modules/.bin/playwright`) | — | — |
| Mailpit | D-09 | via `supabase start` (port 54324) | — | — |

**Missing dependencies with no fallback:** none. **With fallback:** Docker daemon → `openvaa-stack-up`.

## Validation Architecture

### Test Framework
| Property | Value |
|----------|-------|
| Framework | vitest (app-shared, frontend, dev-seed, `apps/supabase` functions), pgTAP (`supabase test db`), Playwright E2E |
| Config file | `packages/app-shared/vitest.config.*`, `apps/frontend/vitest.config.ts`, `apps/supabase/vitest.config.ts`, `tests/playwright.config.ts` |
| Quick run command | `yarn workspace @openvaa/app-shared test:unit`; `cd apps/frontend && yarn vitest run src/routes/admin src/lib/admin/branding src/lib/server/branding`; `yarn workspace @openvaa/supabase test:unit` |
| Full suite command | `yarn test:unit`; `yarn workspace @openvaa/supabase test:db`; `tests/scripts/e2e-run.sh --run-dir tests/e2e-runs/220-full --no-db-reset --no-watch` |

### Phase Requirements → Test Map
| Req ID | Behavior | Test Type | Automated Command | File Exists? |
|--------|----------|-----------|-------------------|-------------|
| BRAND-05 | `evaluateTheme`/`measureThemeContrast` return all 42 pairs per scheme; `deriveTheme` unchanged | unit | `yarn workspace @openvaa/app-shared test:unit` | ❌ Wave 0 (extend `deriveTheme.test.ts`, `contrastPairs.test.ts`) |
| BRAND-05 | Grid renders ratios and pass/fail as text; Save disabled and failing pairs named | component | frontend vitest `ContrastGrid.svelte.test.ts` | ❌ Wave 0 |
| BRAND-05 | Actions: gate before form read; 401/403; invalid palette 400 with issues; merge preserves overrides/FAQ; 409 on version; uploads removed on failure; replaced objects deleted | unit | frontend vitest `routes/admin/(protected)/branding/page.server.test.ts` | ❌ Wave 0 |
| BRAND-05 | SVG sanitiser corpus; magic-byte type checks; woff2 face detection | unit | frontend vitest `lib/server/branding/*.test.ts`; app-shared/fonts tests moved from dev-seed | ❌ Wave 0 |
| BRAND-05 (SC3) | Candidate / other-project admin / anon cannot update `app_settings.customization` or write `<p>/project/branding/*` | pgTAP | `yarn workspace @openvaa/supabase test:db` (new `78-…` or extend `06-storage-rls`/`22-content-policies`) | partial (`22-content-policies` covers settings, `06`/`20` cover `/project/`) |
| BRAND-05 (SC1-3) | Admin edits colours (failing palette blocked), uploads font/logos/favicon/posters, voter app shows them on next load; candidate POST → 403 and direct PATCH leaves row unchanged; reset removes group and objects | E2E | `tests/scripts/e2e-run.sh --run-dir tests/e2e-runs/220-NN --no-db-reset --no-watch --project perm-branding-editor` | ❌ Wave 0 (new perm triad) |
| BRAND-06 | `account_access_mail_settings` answers `branding` and nothing else new; grants unchanged | pgTAP | `yarn workspace @openvaa/supabase test:db` | ❌ Wave 0 |
| BRAND-06 | Content colour parity with `deriveTheme`; hex/path validation; SVG → text; unbranded html byte-identical; all 7 locales render | unit | `yarn workspace @openvaa/supabase test:unit` (`_shared/mailBranding.test.ts`, `mailTemplates.test.ts`) | ❌ Wave 0 |
| BRAND-06 (SC4) | Mailpit: sign-in and recovery mails in en, fi, sv carry `<img src=<browser Supabase URL>/…/branding/<uuid>.png alt=<appName>>` and a button with the light primary and its content colour; unbranded mail has neither | E2E | same perm project (or a sibling mail project in the chain) | ❌ Wave 0 |

### Sampling Rate
- **Per task commit:** the workspace's vitest subset for the touched files.
- **Per plan:** red-then-green one-project runs for new/rewritten specs, then one targeted green run per affected project (`perm-branding-editor`, `perm-branding` if `deriveTheme` refactor touched, `candidate-mail` for the mail change, `admin-access`/`admin-account-flows` if the gate changes), deltas against `219-full-2` (1059).
- **Phase gate:** one full-suite run green, judged against 1059 + the summed deltas.

### Wave 0 Gaps
- [ ] `packages/app-shared/src/settings/theme/*` tests for `evaluateTheme`/`measureThemeContrast`
- [ ] woff2 reader tests moved with the reader
- [ ] `apps/frontend/src/lib/server/branding/sanitizeSvg.test.ts` (malicious corpus + benign logo)
- [ ] `apps/frontend/src/routes/admin/(protected)/branding/page.server.test.ts`
- [ ] `apps/supabase/supabase/functions/_shared/mailBranding.test.ts` (parity)
- [ ] `apps/supabase/supabase/tests/database/78-account-mail-branding.test.sql`
- [ ] `tests/tests/specs/perm/perm-branding-editor.spec.ts` + triad entry in `PERM_CHAIN` + PNG logo fixture (or editor-uploaded) for the mail proof

## Security Domain

### Applicable ASVS Categories

| ASVS Category | Applies | Standard Control |
|---------------|---------|-----------------|
| V2 Authentication | yes | `locals.safeGetSession()` (verified `getUser` round-trip) |
| V3 Session Management | no (unchanged) | — |
| V4 Access Control | yes | `callerMayOnProject('project.edit_app_settings')` in the action; RLS on `app_settings` and `storage.objects` (authoritative) |
| V5 Input Validation | yes | `validateStoredCustomization` (Zod + contrast); magic-byte checks; size limits; hex/path regexes in `_shared/mailBranding.ts` |
| V6 Cryptography | no | — |
| V12 Files and Resources | yes | Server-generated uuid paths, fixed content types, DOMPurify SVG sanitising, no client path input |
| V14 Configuration | yes | `BODY_SIZE_LIMIT`; new function env var documented in `.env.example` and Terraform |

### Known Threat Patterns

| Pattern | STRIDE | Standard Mitigation |
|---------|--------|---------------------|
| Stored XSS via SVG logo/favicon opened on the Storage origin | Tampering / Elevation | DOMPurify SVG profile + output post-check; SVG only for logo/favicon |
| Forged admin cookie reaching the action | Spoofing | `safeGetSession` verification, then `user_can` through the caller's token |
| Path traversal / overwrite of others' objects | Tampering | Server-built `<project>/project/branding/<uuid>.<ext>`, `upsert: false`, Storage RLS |
| Direct PostgREST write by a non-holder | Elevation | RLS `admin_update_app_settings`; negative pgTAP + E2E |
| Mail HTML/CSS injection from a hand-written column | Tampering | Hex and path regex in `_shared/`, `escapeHtml`, service-role reader returns shape-filtered members only |
| Oversized uploads / decompression bombs | DoS | Per-slot byte limits; `readWoff2Metrics` caps compressed (2 MiB) and decompressed (32 MiB) sizes |
| Lost update between two admins | Tampering | Conditional update on `updated_at` → 409 |

## Sources

### Primary (HIGH confidence, read in this session)
- `packages/app-shared/src/settings/theme/{deriveTheme,contrastPairs,validateCustomization,themeKeys,themeInput.schema}.ts`, `src/data/schemas/{storedCustomization,storedFont,storedImage}.schema.ts`
- `packages/dev-seed/src/fonts/readWoff2Metrics.ts`, `src/supabaseAdminClient.ts`, `src/writer.ts`, `src/assets/branding/`
- `apps/supabase/supabase/schema/{106-app-settings,301-auth-functions,302-rls,400-storage,502-email-helpers}.sql`, `migrations/00012_…`, `00027_public_branding.sql`, `tests/database/63-candidate-mail-locale.test.sql`
- `apps/supabase/supabase/functions/{deno.json,_shared/mailTemplates.ts,account-access/index.ts,.env.example}`
- `apps/frontend/src/routes/admin/(protected)/**`, `lib/server/admin/{requireAdminAction,requireAdminIdentity}.ts`, `lib/api/adapters/supabase/adminWriter/supabaseAdminWriter.ts`, `lib/auth/roles.ts`, `lib/dynamic-components/appLogo/AppLogo.svelte`, `lib/api/adapters/supabase/utils/storageUrl.ts`, `lib/utils/sanitize.ts`
- `tests/playwright.config.ts`, `tests/scripts/e2e-run.sh`, `tests/tests/specs/contestant/candidate-mail.spec.ts`, `tests/tests/specs/perm/perm-branding.spec.ts`, `tests/tests/utils/{branding,accountAccessClient,privacyAllowlists}.ts`, `tests/tests/fixtures/shared/emailBucket.fixture.ts`
- `scripts/assert-edge-env-defaults.mjs`, `scripts/assert-env-pair-registry.mjs`, `scripts/assert-edge-function-env.mjs`
- `.claude/skills/spike-findings-voting-advice-application-gsd/references/deno-edge-typecheck.md`
- `.planning/workstreams/contestant-production/{STATE.md,ROADMAP.md § Phase 203}`; `git` on `origin/akita-ship-wip`
- [DOMPurify README](https://github.com/cure53/DOMPurify/blob/main/README.md) — `USE_PROFILES: { svg, svgFilters }`, `DOMPurify.removed` not for security decisions, jsdom recommended, happy-dom unsafe

### Secondary (MEDIUM)
- [caniemail: SVG image format](https://caniemail.com/features/image-svg) (via search summary; direct fetch blocked by the session's network policy), [Buttondown: Can I use SVG in emails?](https://buttondown.com/blog/can-i-email-svg), [allsvgicons: SVG in email](https://www.allsvgicons.com/blog/email-svg-icons/)
- adapter-node body limit: [fly.io community 413](https://community.fly.io/t/status-code-413-payload-too-large/10497), [Caddy community](https://caddy.community/t/increase-request-limit/21816), [CVE-2026-40073](https://osv.dev/vulnerability/CVE-2026-40073); corroborated by the repo's own `infra/local/check-proxy-sigterm.sh` comment

### Tertiary (LOW)
- None relied on.

## Metadata

**Confidence breakdown:**
- Standard stack: HIGH — no new package; all reused pieces read in the tree.
- Architecture: HIGH for the write path, RLS and the 203 pipeline; MEDIUM for the public-asset-origin env var (A2).
- Pitfalls: HIGH for codebase pitfalls (RLS silence, perm chain, SVG E2E logo); MEDIUM for mail-client and body-limit behaviour.

**Research date:** 2026-12-14
**Valid until:** 2027-01-13 (or the next restack with `origin/akita-ship-wip`, whichever comes first)
