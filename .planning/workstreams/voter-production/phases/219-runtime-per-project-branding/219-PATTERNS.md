# Phase 219: Runtime Per-Project Branding - Pattern Map

**Mapped:** 2026-12-13
**Files analyzed:** 33 new or modified files
**Analogs found:** 31 / 33

Scope note: this map covers CONTEXT.md's "Decisions after research" block. A new appended migration extends `get_public_app_settings` to return the validated branding subset, so pre-launch contestant and admin entry screens are branded. `theme-color` follows `appSettings.header.background`. The E2E brand font reuses the Inter bytes under a new family name. Where RESEARCH.md says "no migration", the context's later decision wins.

## File Classification

| New/Modified File | Role | Data Flow | Closest Analog | Match Quality |
|---|---|---|---|---|
| `packages/app-shared/src/data/schemas/storedCustomization.schema.ts` (mod) | model (zod schema) | transform | itself + `storedImage.schema.ts` | exact |
| `packages/app-shared/src/data/schemas/storedFont.schema.ts` (new) | model (zod schema) | transform | `storedImage.schema.ts`; `FontNameSchema` in `settings/staticSettings.schema.ts:26-32` | exact |
| `packages/app-shared/src/data/schemas/storedCustomization.schema.test.ts` (mod) / `storedFont.schema.test.ts` (new) | test | n/a | `storedCustomization.schema.test.ts` | exact |
| `packages/app-shared/src/settings/theme/validateCustomization.ts` (new) | utility (validator) | request-response | `reportContrastFailures` in `settings/staticSettings.schema.ts:122-135` | exact |
| `packages/app-shared/src/settings/theme/fontFallback.ts` (new) | utility (pure math) | transform | constants style of `settings/theme/deriveTheme.ts:22-56` | role-match |
| `packages/app-shared/src/settings/theme/index.ts` (mod) | barrel | n/a | itself | exact |
| `packages/app-shared/src/settings/theme/*.test.ts` (new: validateCustomization, fontFallback) | test | n/a | `settings/theme/deriveTheme.test.ts` | exact |
| `apps/supabase/supabase/schema/106-app-settings.sql` (mod) | migration (schema source) | request-response (RPC) | itself, lines 90-133 | exact |
| `apps/supabase/supabase/migrations/00027_<name>.sql` (new) | migration | request-response (RPC) | `migrations/00025_name_request_clear_short_name.sql` | exact |
| `apps/supabase/supabase/migrations.manifest.json` (mod) | config | n/a | its last entry | exact |
| `apps/supabase/supabase/tests/database/38-get-public-app-settings.test.sql` (mod) and/or `78-public-branding.test.sql` (new) | test (pgTAP) | n/a | `38-get-public-app-settings.test.sql` | exact |
| `packages/supabase-types/src/database.ts` (regen, likely no diff) | generated types | n/a | line 1619 | exact |
| `apps/frontend/src/lib/api/adapters/supabase/dataProvider/supabaseDataProvider.ts` (mod) | service (data provider) | request-response | `_getAppSettings` closed-project branch, lines 118-161; `_getAppCustomization`, 201-235 | exact |
| `apps/frontend/src/lib/api/adapters/supabase/utils/parseFailureMessages.ts` (mod) | config (constants) | n/a | itself | exact |
| `apps/frontend/src/lib/api/adapters/supabase/utils/storageUrl.ts` (mod: `parseStoredFont`/`toPublicAssetUrl`) | utility | transform | `parseStoredImage`, same file | exact |
| `apps/frontend/src/lib/api/adapters/supabase/dataProvider/supabaseDataProvider.test.ts` (mod) | test | n/a | `describe('getAppCustomization')` 826-1004; `mockClosedProject` 279-300 | exact |
| `apps/frontend/src/lib/contexts/app/appCustomization.type.ts` (mod) | model (type) | n/a | itself | exact |
| `apps/frontend/src/lib/utils/color/projectThemeCss.ts` (new) + test | utility (CSS builder) | transform | `apps/frontend/vite.instanceTheme.ts` (build-time twin) | exact |
| `apps/frontend/src/lib/dynamic-components/projectTheme/ProjectTheme.svelte` (new) | component | SSR emit | root `+layout.svelte` `<svelte:head>` 243-252 | role-match |
| `apps/frontend/src/routes/+layout.svelte` (mod) | route layout | SSR emit | itself, 239-252 | exact |
| `apps/frontend/src/app.html` (mod: drop favicon link) | config | n/a | itself | exact |
| `apps/frontend/src/lib/dynamic-components/appLogo/AppLogo.svelte` (mod) + `.svelte.test.ts` (mod) | component | CSS/media | `lib/components/posterImage/PosterImage.svelte` | exact |
| `apps/frontend/src/routes/contestant/login/+page.svelte` | route | n/a | already passes `srcDark` (line 145-147) | no change needed |
| `apps/frontend/src/lib/utils/color/ensureColors.ts` (mod) + test | utility | transform | itself | exact |
| `apps/frontend/src/lib/api/base/universalDataProvider.ts` (mod: backgrounds) | service | transform | itself, lines 36-70 | exact |
| `packages/dev-seed/src/fonts/readWoff2Metrics.ts` (new) + test | utility (Node binary parser) | file-I/O | none in repo; the session prototype | **no analog** |
| `packages/dev-seed/src/writer.ts` (mod: customization pass) | service (writer) | batch / file-I/O | Pass 0b (139-147) + `uploadPortraits` (225-269) | exact |
| `packages/dev-seed/src/supabaseAdminClient.ts` (mod: `uploadBrandingAsset`, `replaceAppCustomization`, `listBrandingPaths`) | service (admin client) | CRUD / file-I/O | `uploadPortrait` 884-890, `replaceAppSettings` 829-841, `listCandidatePortraitPaths`, `removePortraitStorageObjects` 995 | exact |
| `packages/dev-seed/src/assets/branding/*` (new: svgs, png, poster, Inter woff2 copies + OFL.txt) | asset | n/a | `assets/portraits/` + `LICENSE.md`; `apps/frontend/static/fonts/OFL.txt` | exact |
| `packages/dev-seed/src/templates/e2e/perm/perm-branding.ts` (new) + `templates/index.ts` (mod) | config (template) | n/a | `templates/e2e/perm/perm-hide-hero.ts` | exact |
| `packages/dev-seed/src/templates/e2e/base.ts` (mod: `customization: {}`) | config (template) | n/a | itself, 2080-2090 | exact |
| `tests/tests/setup/perm/perm-branding.{setup,teardown}.ts` (new) | test (setup) | batch | `perm-hide-hero.{setup,teardown}.ts` | exact |
| `tests/tests/specs/perm/perm-branding.spec.ts` (new) | test (E2E) | request-response | `perm-closed-project.spec.ts`, `a11y-smoke.spec.ts` 222-255, `perm-unnominated-entities.spec.ts` 525-541 | exact |
| `tests/playwright.config.ts` (mod: `PERM_CHAIN`) | config | n/a | lines 319-371 | exact |
| `apps/docs/src/routes/(content)/developers-guide/configuration/app-customization/+page.md` (mod) | docs | n/a | itself | exact |

---

## Pattern Assignments

### `packages/app-shared/src/data/schemas/storedCustomization.schema.ts` (model, transform)

**Analog:** itself. New members follow the existing ones and stay **top-level**, so `parseWithPartialPreserve` drops a bad `font` without losing `theme`.

Existing member pattern (lines 31-50):
```ts
export const StoredCustomizationSchema = z.strictObject({
  /** The name of the VAA publisher, stored as a locale object. */
  publisherName: LocalizedStringSchema.optional(),
  /** The publisher logo, stored as a storage path. */
  publisherLogo: StoredImageSchema.nullable().optional(),
  ...
  contestantAppFAQ: z.array(z.strictObject({ question: LocalizedStringSchema, answer: LocalizedStringSchema })).optional()
});
```
Add `theme: ThemeInputSchema.optional()` (import from `../../settings/theme/themeInput.schema`, the same relative style `staticSettings.schema.ts:4` uses), `font: StoredFontSchema.optional()` and `favicon: StoredImageSchema.nullable().optional()`. Extend the class docblock's "divergences" list (lines 18-23) with the three new members: theme input vs `ResolvedTheme`, a font path vs URL, and a favicon path vs `Image`. Branding image `path`s are spliced into `<link href>` only. If any path reaches CSS `url()`, it must use the strict branding-path regex (see storedFont below), not `StoredImageSchema.path` (a free `z.string()`).

**Test analog** `storedCustomization.schema.test.ts:9-50`. Each nesting level gets one `LEVEL n: rejects an unknown key` case, and the full-payload accept case is updated:
```ts
it('LEVEL 2: rejects an unknown key inside `publisherLogo`, which reuses `StoredImageSchema`', () => {
  const result = StoredCustomizationSchema.safeParse({ publisherLogo: { path: 'a.png', bogusImageKey: 1 } });
  expect(result.success).toBe(false);
  expect(result.success === false && result.error.issues[0]?.message).toMatch(/Unrecognized key/);
  expect(result.success === false && result.error.issues[0]?.path).toEqual(['publisherLogo']);
});
```

---

### `packages/app-shared/src/data/schemas/storedFont.schema.ts` (model, new)

**Analog:** `storedImage.schema.ts` (the whole file, 1-47): a module-level doc on "Stored, not application", `z.strictObject` at every level with a note on why, and `export type X = z.infer<typeof XSchema>`. Also copy its `STORED_IMAGE_CACHE_CONTROL` constant style if a font cache constant is needed (reuse that one; don't add a second).

`FontNameSchema` currently lives **unexported** at `settings/staticSettings.schema.ts:26-32`:
```ts
const FontNameSchema = z
  .string()
  .regex(/^[A-Za-z0-9 _-]+$/, 'Expected an unquoted font family name of letters, digits, spaces, _ and -')
  .refine((name) => name.trim() === name, 'Expected no leading or trailing whitespace');
```
Export it (or move it to a shared module and import it in both places), and don't copy it. The https URL check can reuse `isSafeAssetUrl` / `AssetUrlSchema` from the same file (lines 9-24, 137+), narrowed to `https:` only. Use the discriminated union shape from RESEARCH Pattern 4. Register the export in `data/schemas/index.ts`.

---

### `packages/app-shared/src/settings/theme/validateCustomization.ts` (utility, new)

**Analog:** `reportContrastFailures`, `settings/staticSettings.schema.ts:122-135`. It is the existing "zod shape + deriveTheme contrast" join:
```ts
function reportContrastFailures(colors: ThemeInput, context: z.RefinementCtx): void {
  if (!ThemeInputSchema.safeParse(colors).success) return;
  try {
    deriveTheme(colors);
  } catch (error) {
    if (!(error instanceof ThemeContrastError)) throw error;
    for (const failure of error.failures)
      context.addIssue({
        code: 'custom',
        path: [failure.scheme === 'light' ? 'light' : 'dark'],
        message: formatContrastFailure(failure)
      });
  }
}
```
There are two ways to use it. (a) Attach `ThemeInputSchema.superRefine(reportContrastFailures)` as the **write** schema, so one `safeParse` reports shape and contrast issues together, each named. Don't attach it to the read schema, because the read side must keep `theme` parseable and drop it only after `deriveTheme` fails, per D-02. (b) Write a function that throws. In both cases the font rules (400+700, or one variable face covering 400-700, no duplicate weight/style, https only) are `superRefine` issues with paths.

Imports follow `staticSettings.schema.ts:1-7` (relative `./theme/...`, `import type` last). `ThemeContrastError.message` already names scheme, pair and ratio (`deriveTheme.ts:61-73`).

**Test analog:** `settings/theme/deriveTheme.test.ts` 1-60 (the file docblock lists what is covered, with fixed `LIGHT`/`DARK` inputs). Reuse its `LIGHT`/`DARK` constants' values as a known-good brand.

---

### `packages/app-shared/src/settings/theme/fontFallback.ts` (utility, pure)

**Analog:** the constants block of `deriveTheme.ts:22-56`, where each tuned number is a `const` with a one-line TSDoc. The fallback family lists must match `vite.instanceTheme.ts:15-19`:
```ts
const SERIF_FALLBACK = "ui-serif, Georgia, Cambria, 'Times New Roman', Times, serif, ";
const FIRST_EMOJI_FAMILY = "'Apple Color Emoji'";
```
and `app.css:230-232`, the sans `--font-base` list. Extract a shared constant instead of a third copy. It must not import `node:*`, because app-shared is browser-safe.

---

### `apps/supabase/supabase/schema/106-app-settings.sql` (schema source, modify `get_public_app_settings`)

**Analog:** the function itself, lines 90-133. Keep the shape: an SQL `STABLE SECURITY DEFINER`, `SET search_path = ''`, a `WITH stored AS (...)` CTE that reads the single row, and `jsonb_build_object` with a per-member `CASE` validity guard that answers `'"invalid"'::jsonb` for a value of an unacceptable shape:
```sql
CREATE OR REPLACE FUNCTION public.get_public_app_settings (p_project_id uuid) RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER
SET
  search_path = '' AS $$
  WITH
    stored AS (
      SELECT
        v.settings #> '{access,contestantApp}' AS contestant_app,
        ...
      FROM (SELECT (SELECT s.settings FROM public.app_settings s WHERE s.project_id = p_project_id) AS settings) v
    )
  SELECT jsonb_build_object(
    'access', jsonb_build_object(
      'contestantApp', CASE WHEN a.contestant_app IS NULL OR jsonb_typeof(a.contestant_app) IN ('boolean', 'null') THEN a.contestant_app ELSE '"invalid"'::jsonb END,
      ...
  )
  FROM stored a;
$$;

GRANT
EXECUTE ON FUNCTION public.get_public_app_settings (uuid) TO anon,
authenticated;
```
- `customization` is a separate column (`106-app-settings.sql:13`, `customization jsonb DEFAULT '{}'::jsonb`). Read it beside `settings` in the inner subselect, and add one new top-level member (e.g. `'customization', jsonb_build_object('theme', …, 'font', …, 'favicon', …, 'publisherLogo', …)`). Return only these named keys, never the whole column. Translation overrides, FAQ and posters may hold unpublished content, so leave them out unless the plan decides otherwise.
- The header comment (lines 91-99) states "exactly four values", and `301-auth-functions.sql:44` repeats that count. Update both texts.
- Whether the DB checks shape per member (e.g. `jsonb_typeof(...) = 'object'`) is up to the plan. The app still validates on read with `StoredCustomizationSchema` + `deriveTheme`.
- The signature is unchanged (`uuid → jsonb`), so the `07-rpc-security.test.sql:418,442` census and `packages/supabase-types/src/database.ts:1619` (`Returns: Json`) need no change. Still run `yarn db:types` and commit any diff.

### `apps/supabase/supabase/migrations/00027_<name>.sql` (migration, new)

**Analog:** `migrations/00025_name_request_clear_short_name.sql`: a header with WHAT IT ADDS / WHAT IT CHANGES / WHAT IT LEAVES, then the re-issued function with the full schema-file comment block, then REVOKE/GRANT re-stated:
```sql
--------------------------------------------------------------------------------
-- An organization's name request can ask for its short name to be cleared
--
-- WHAT IT ADDS. Nothing.
--
-- WHAT IT CHANGES. public.request_entity_name_change(...) accepts ... The function keeps its signature, security, search_path and grants.
--
-- WHAT IT LEAVES. Every table, policy, trigger and other function.
--------------------------------------------------------------------------------
...
CREATE OR REPLACE FUNCTION public.request_entity_name_change (...)
...
GRANT
EXECUTE ON FUNCTION public.request_entity_name_change (uuid, public.entity_type, uuid, jsonb) TO authenticated;
```
Process (`apps/supabase/README.md:26-52`): edit `schema/` and write the migration in the same commit. Append `{ "file": "00027_….sql", "sha256": "<shasum -a 256>" }` to the end of `supabase/migrations.manifest.json` (the last entry is `00026_preference_order_questions.sql`). Then run `yarn check:schema-equivalence`, `yarn assert:migrations-frozen` (inside `yarn lint:check`), `yarn db:types` and `yarn db:lint:sql`. **Version-collision note:** Phase 221 is being planned concurrently. If it also adds a migration, the two plans must agree which takes 00027, because the gate rejects repeats and gaps.

### `apps/supabase/supabase/tests/database/38-get-public-app-settings.test.sql` (pgTAP, must be modified)

**This existing test breaks** when the function gains a member. These assertions pin the exact key set and the all-null literal:
- the top-level key set: `ARRAY['access', 'analytics', 'contestantApp']` (around line 236-250)
- the all-null literal, three times at the end of the file:
```sql
'{"access": {"contestantApp": null, "contestantEditing": null}, "analytics": {"trackEvents": null}, "contestantApp": {"servedEntityTypes": null}}'::jsonb
```
- the `plan (30)` count and the "WHAT IS PINNED" header (line 3, "the four stored values").

Pattern for the new assertions (the non-vacuous fixture, lines 21-50): write the closed project B's `customization` with the branding members **plus** members that must not leak, such as `translationOverrides`, `contestantAppFAQ`, `poster` and an unknown root key. Then pin the exact key set of the new member, as the existing tests do:
```sql
SELECT is (
  (SELECT array_agg(k ORDER BY k) FROM jsonb_object_keys(get_public_app_settings (test_id ('project_b'))) k),
  ARRAY['access', 'analytics', 'contestantApp'],
  'the answer has exactly the top-level keys ...'
);
```
Run it as `set_test_user ('anon')` and finish with `reset_role ()` (Section 2, line 203). File preamble (lines 1-21): `BEGIN; SET search_path = public, extensions; DROP TABLE IF EXISTS __tcache__; SELECT plan (N); SELECT create_test_data (); SELECT test_seed_fixture_grants ();` … `SELECT * FROM finish (); ROLLBACK;`. If a separate file is preferred, name it `78-<name>.test.sql` with a description prefix as in `76-preference-order-questions.test.sql:1-10` (every assertion description starts with a tag like `RANK: `). The 38 edits are still mandatory.

---

### `apps/frontend/src/lib/api/adapters/supabase/dataProvider/supabaseDataProvider.ts` (service, request-response)

**Analog A (read side, open/readable row):** `_getAppCustomization`, lines 196-235:
```ts
protected async _getAppCustomization(options?: GetAppCustomizationOptions): Promise<DPDataType['appCustomization']> {
  const { data, error } = await this.scopedFrom('app_settings').select('customization').maybeSingle();
  if (error) throw new Error(`getAppCustomization: ${error.message}`);
  if (!data) return {};
  const stored = parseStoredCustomization(data?.customization);
  ...
  result.publisherLogo = parseStoredImage(stored.publisherLogo, supabaseUrl);
```
Add these after the image block: `result.favicon = parseStoredImage(stored.favicon, supabaseUrl)`, a font resolver (a `parseStoredFont` sibling in `storageUrl.ts`), and the theme derive with drop-and-log (RESEARCH Pattern 3). The log message must be a constant in `parseFailureMessages.ts`, following the existing pair:
```ts
/** Reported when `app_settings.customization` does not match its schema. */
export const CUSTOMIZATION_PARSE_FAILURE_MESSAGE = 'A stored app customization did not match its schema.';
```
Log with `log.error(CONST, { column: 'app_settings.customization', pairs: [...] })`, which is the `reportParseFailure` shape in `utils/parseOutcome.ts`: flat attributes and no colour values.

**Analog B (pre-launch, closed project):** `_getAppSettings`' closed-project branch, lines 123-160. Today `if (!data) return {};` (line 205) gives anon nothing. Replace it with the same ladder:
```ts
if (!data) {
  const { data: open, error: rpcError } = await this.supabase.rpc('project_open_for_voters', { p_project_id: this.projectId });
  if (rpcError) throw new Error(`getAppSettings: ${rpcError.message}`);
  if (open === true) return {};
  if (open === false) {
    const { data: publicSettings, error: settingsError } = await this.supabase.rpc('get_public_app_settings', { p_project_id: this.projectId });
    if (settingsError) throw new Error(`getAppSettings: ${settingsError.message}`);
    if (!isPlainObject(publicSettings)) throw new Error('getAppSettings: get_public_app_settings returned a non-object');
    const closedOutcome = parseWithPartialPreserve<StoredSettings>(StoredSettingsSchema, storedPublicSettings(publicSettings), { column: 'app_settings.settings' }, SETTINGS_PARSE_FAILURE_MESSAGE);
```
Add a module-level picker modelled on `storedPublicSettings` (lines 54-76), e.g. `storedPublicCustomization(answer)`, which copies only the branding keys and drops `null`s. Then feed the result through the same `parseStoredCustomization` plus derive/resolve path as Analog A, so one helper serves both branches. Two RPCs now run per anon request on a closed project, and both `getAppSettings` and `getAppCustomization` call `project_open_for_voters`. Decide whether to accept that or memo it.

**Test analog:** `supabaseDataProvider.test.ts`. The closed-project RPC mock is at 279-300:
```ts
function mockClosedProject(publicSettings: unknown): void {
  ...
  mockSupabase._mockRpcResponses['project_open_for_voters'] = { data: false, error: null };
  mockSupabase._mockRpcResponses['get_public_app_settings'] = { data: publicSettings, error: null };
}
```
The log-capture pattern for drop cases is at 963-983:
```ts
const { result, records } = await withCapturedLogs(() => provider.getAppCustomization());
expect(result.publisherLogo).toBeUndefined();
expect(records).toHaveLength(1);
expect(records[0].severityText).toBe('ERROR');
expect(records[0].attributes?.issues).toEqual(['publisherLogo.path']);
```
Add: a theme that fails contrast is dropped while `publisherName` survives, with one record naming pairs and no hex; a closed project with anon gets branding via the RPC; `rpcNamesCalled()` order (line 413).

### `apps/frontend/src/lib/api/adapters/supabase/utils/storageUrl.ts` (utility, transform)

**Analog:** `parseStoredImage` (whole file). Factor out its inner `toUrl`:
```ts
function toUrl(p: string): string {
  return `${supabaseUrl}/storage/v1/object/public/public-assets/${p}`;
}
```
into an exported helper, and use it in a new `parseStoredFont(stored, supabaseUrl): ResolvedFont | undefined`. The function stays in the adapter for the reason the file docblock gives: the URL layout belongs to Supabase.

### `apps/frontend/src/lib/contexts/app/appCustomization.type.ts` (type)

**Analog:** itself, with a TSDoc per member:
```ts
/**
 * The frontpage poster image for the Contestant App.
 */
contestantPoster?: Image;
```
Add `theme?: ResolvedTheme` (type from `@openvaa/app-shared`), `font?: ResolvedFont` and `favicon?: Image`.

---

### `apps/frontend/src/lib/utils/color/projectThemeCss.ts` (utility, transform, new)

**Analog:** `apps/frontend/vite.instanceTheme.ts`, the build-time twin. Copy:
- imports (line 2): `import { deriveTheme, THEME_VARIABLES, themeDeclarations } from '@openvaa/app-shared';` (the runtime only needs `themeDeclarations`)
- the scheme loop `for (const scheme of ['light', 'dark'] as const) { const declarations = themeDeclarations(theme[scheme]); ... }` (lines 46-48)
- the selector constant convention: `/** ... */ const PREFERS_DARK_ROOT = ':root:not([data-theme])';` (line 13). Add `:root:root` and `:root:root:not([data-theme])` as named constants with TSDoc saying why each specificity is needed.
- the TSDoc style of `applyThemeToAppCss`, which states the reliance on schema-validated input ("The font name is spliced in as it is: the function relies on `StaticSettingsSchema` having validated it", line 39).
- the throw-with-reason style on invariant breach (lines 93-99).

Sibling placement: `lib/utils/color/` already holds `staticTheme.ts` (`STATIC_THEME = deriveTheme(staticSettings.colors)`) and `ensureColors.ts`.

**Test analog:** `vite.instanceTheme.test.ts` 1-40, which reads `app.css` and asserts per-block content. `toHexColor.test.ts` uses `it.each` for accept/reject tables. Assert: both schemes are emitted, the selectors are exact, every `THEME_VARIABLES` value appears once per scheme, the output has no `<`, and the builder throws when one is present.

### `apps/frontend/src/lib/dynamic-components/projectTheme/ProjectTheme.svelte` (component, new) and `routes/+layout.svelte` (mod)

**Analog:** the root layout head, `+layout.svelte:239-252` (current state to replace):
```svelte
  const fontUrl =
    staticSettings.font?.url ?? 'https://fonts.googleapis.com/css2?family=Inter:wght@400;700&display=swap';
</script>

<svelte:head>
  <title>{documentTitle}</title>
  <meta name="theme-color" content={STATIC_THEME.light['base-300']} media="(prefers-color-scheme: light)" />
  <meta name="theme-color" content={STATIC_THEME.dark['base-300']} media="(prefers-color-scheme: dark)" />
  {#if fontUrl.indexOf('fonts.googleapis') !== -1}
    <link rel="preconnect" href="https://fonts.googleapis.com" />
    <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin="" />
  {/if}
  <link href={fontUrl} rel="stylesheet" />
</svelte:head>
```
- Remove the dead Google fallback and preconnects. Link `staticSettings.font.url` only when no project font is set.
- `theme-color`: the shade key is `appCtx.appSettings.header.background` (default `'base-300'`, `packages/app-shared/src/settings/dynamicSettings.ts:19-23`). Header.svelte already reads it as `ctx.appSettings.header.background` (Header.svelte:70). Content is `(appCtx.appCustomization.current.theme ?? STATIC_THEME)[scheme][appCtx.appSettings.header.background]`.
- Context rule: the layout has `const appCtx = initAppContext();` (line 52). Read `appCtx.appCustomization.current.theme` and `appCtx.appSettings.header.background` in the template, and never destructure them. The existing `const appSettings = $derived(appCtx.appSettings)` (line 55) is the accepted form for appSettings.
- Emission: `{@html \`<style id="project-theme">${css}</style>\`}`. Today every `{@html}` in the app wraps `sanitizeHtml(...)` (e.g. `Notification.svelte:40`). This one is the exception, because the CSS is built only from schema-restricted values. Give it a short comment that states the `<` guard.
- Favicon: remove `<link rel="icon" href="%sveltekit.assets%/favicon.png" />` from `app.html:5`. Emit it in the head with `assets` from `$app/paths`, plus a `media="(prefers-color-scheme: dark)"` variant when `favicon.urlDark` exists. `error.html` keeps its static link.
- Component tests: mount with a fake context, as `AppLogo.svelte.test.ts:11-47` does (`vi.hoisted` box + `vi.mock('#lib/contexts/app/index.ts', () => ({ getAppContext: () => context }))`). For SSR text, use `render` from `svelte/server` (not used elsewhere in the app yet) to assert a hex value is in the head output. That guards against the `<style>{css}</style>` non-interpolation trap.

### `apps/frontend/src/lib/dynamic-components/appLogo/AppLogo.svelte` (component, CSS/media)

**Analog:** `lib/components/posterImage/PosterImage.svelte` (whole file), which already chooses by media with no JS:
```svelte
<picture>
  {#if srcDark}
    <source media="(prefers-color-scheme: dark)" srcset={srcDark} />
  {/if}
  <img {...concatClass(restProps, 'max-h-[40vh] w-full object-cover')} {src} alt="" />
</picture>
```
Lines to replace in AppLogo: 40 (`const { appCustomization, darkMode, t } = getAppContext();`, so drop `darkMode`), 50 (`inverseSrc` falls back to `url`, so it is never empty), 56-67 (`darkMode.current` selection) and 87-88 (dead `invert` branch). `inverse` swaps the media query (`prefers-color-scheme: light` for the dark source). Update the component docblock (lines 1-26), which still says "an `invert` filter will be applied".

**Test analog:** `AppLogo.svelte.test.ts`. Its hoisted context still exposes `darkMode` (lines 25-29) and `box.dark`. Remove both and assert `<source media>`/`srcset` instead of switching `box.dark`.

**Contestant login poster:** `routes/contestant/login/+page.svelte:145-147` already passes `srcDark={appCustomization.current.contestantPoster?.urlDark}`, so no change is needed. The admin login (`routes/admin/login/+page.svelte:124`) stays on the static `/images/hero-admin.png`.

### `apps/frontend/src/lib/utils/color/ensureColors.ts` + `api/base/universalDataProvider.ts` (utility, transform)

**Analog:** itself. The module-level backgrounds are the thing to parametrise:
```ts
const bg = STATIC_THEME.light['base-300'];
const bgDark = STATIC_THEME.dark['base-300'];

export function ensureColors({ normal, dark }: Partial<Colors>): WithRequired<Colors, 'dark'> {
  const ensuredNormal = adjustedOrNothing(normal, bg);
  return { normal: ensuredNormal, dark: adjustedOrNothing(dark, bgDark) || adjustedOrNothing(ensuredNormal, bgDark) };
}
```
Add an optional `backgrounds = { light: bg, dark: bgDark }` argument. `universalDataProvider.ts:66-70` is the one fan-out:
```ts
ensureColors<TData extends DataObjectData>(objects: Array<TData>): Array<TData> {
  return objects.map((o) => (o.color ? { ...o, color: ensureColors(o.color) } : o));
}
```
`supabaseDataWriter.ts:988` is a second caller and keeps the static default. Per Pitfall 6, `(voters)/(located)/+layout.ts:109` must not await `parent()` before its fetches. Run `layout.tracking.test.ts` after any change there.

---

### `packages/dev-seed/src/writer.ts` (service, batch + file-I/O)

**Analog A (refuse before any write):** Pass 0b, lines 139-147, with its message builder `settingsRefusal`, 285-297:
```ts
for (const row of appSettingsRows ?? []) {
  const settings = row.settings;
  if (!settings || typeof settings !== 'object' || Array.isArray(settings)) continue;
  const parsed = StoredSettingsSchema.safeParse(...);
  if (!parsed.success) throw new Error(settingsRefusal(options.templateName, row, parsed.error.issues));
}
```
Add a sibling "Pass 0c" that validates `row.customization` (with asset refs stood in for by placeholder branding paths, as `QUESTION_ID_PLACEHOLDER` does at line 275), and a `customizationRefusal` that mirrors `settingsRefusal`.

**Analog B (upload loop):** `uploadPortraits`, lines 225-269. It has the module-level asset dir constant (line 37: `const PORTRAITS_DIR = join(dirname(fileURLToPath(import.meta.url)), 'assets', 'portraits');`), `readFileSync` per asset, a `crypto.randomUUID()` object name, sequential `await`s for deterministic errors, and a thrown message that names the asset. Make the customization pass a new numbered pass after Pass 5. Add it to the `write()` docblock's sequence list (lines 94-111) and the class docblock (lines 1-22): upload → `readWoff2Metrics` → `validateStoredCustomization` → replace the whole column.

`assertKnownRowProps` already permits `customization` on `app_settings` (`template/permittedKeys.ts:292`), and `AppSettingsGenerator.ts:62` emits `customization: {}`. Pass 5 ignores it today.

### `packages/dev-seed/src/supabaseAdminClient.ts` (service, CRUD/file-I/O)

**Upload analog**, lines 884-890:
```ts
async uploadPortrait(candidateId: string, externalId: string, filename: string, bytes: Uint8Array): Promise<string> {
  const path = `${this.projectId}/candidates/${candidateId}/${filename}`;
  const { error } = await this.client.storage
    .from('public-assets')
    .upload(path, bytes, { contentType: 'image/jpeg', upsert: true, cacheControl: STORED_IMAGE_CACHE_CONTROL });
  if (error) throw new Error(`Portrait upload failed for ${externalId}: ${error.message}`);
  return path;
}
```
Use path `${this.projectId}/project/branding/${uuid}.${ext}` with an explicit `contentType` (`font/woff2`, `image/svg+xml`, `image/png`).

**Whole-column replace analog** `replaceAppSettings`, lines 829-841 (`update({ settings }).eq('id', row.id)`). Write `replaceAppCustomization` the same way with `{ customization }`.

**Cleanup analogs:** `listCandidatePortraitPaths` (list under a prefix, treat not-found as empty) and `removePortraitStorageObjects` (line 993-1001). Add `listBrandingPaths()` and reuse the remover. `tests/tests/utils/supabaseAdminClient` re-exposes this client for teardowns.

### `packages/dev-seed/src/fonts/readWoff2Metrics.ts` (Node utility, file-I/O) - NO ANALOG

There is no binary-format reader in the repo. Use the session prototype (RESEARCH Pattern 5, Code Example 4) and the WOFF2 spec. Project conventions to apply: `node:` imports first as in `writer.ts:24-26`, TSDoc on the export, errors that name the file, and a signature and bounds check before decompression. Fixture: `apps/frontend/static/fonts/inter-latin-{400,700}-normal.woff2`.

### `packages/dev-seed/src/templates/e2e/perm/perm-branding.ts` (template)

**Analog:** `templates/e2e/perm/perm-hide-hero.ts` (whole file): a docblock with topology, the under-test setting and the prefix discipline, then `const P = 'e2e-perm-branding-';`, then `export const permBrandingTemplate: Template = buildMinimal({ externalIdPrefix: P, ... }); export default ...;`. `buildMinimal` (`templates/_helpers/buildMinimal.ts:67-90, 382-385`) has **no customization option**, because it emits `fixed: [{ external_id: 'app-settings', settings }]`. Either add a `customization?:` option there (mirroring `settingsOverlay`) or post-process `tpl.app_settings.fixed[0]`. Register the template in `templates/index.ts` in both places (import at ~31, map at ~76, re-export at ~154), as `perm-hide-hero` is. For a closed-project pre-launch check, set `openForVoters` on the template (see `perm-closed-project.ts`).

### `packages/dev-seed/src/templates/e2e/base.ts` (template)

Lines 2080-2090: add `customization: {}` beside `settings: BASE_APP_SETTINGS` in `fixed[0]`.

### `packages/dev-seed/src/assets/branding/*`

**Analog:** `assets/portraits/` with its `LICENSE.md`. Copy `apps/frontend/static/fonts/inter-latin-{400,700}-normal.woff2` and `OFL.txt`. The family name `E2E Brand Sans` is set in the template, not in the bytes.

---

### `tests/tests/setup/perm/perm-branding.{setup,teardown}.ts`

**Analog:** `perm-hide-hero.setup.ts` / `.teardown.ts`:
```ts
setup('import perm-hide-hero dataset + mint candidate session', async ({ page }) => {
  setup.setTimeout(TIMEOUTS.testMax);
  await setupFromTemplate('perm-hide-hero', { extraTeardownPrefix: ['test-', 'e2e-perm-'] });
  ...
});
```
```ts
teardown('delete perm-hide-hero dataset', async () => {
  const client = new SupabaseAdminClient();
  await client.unregisterUser(CANDIDATE_EMAIL);
  await runTeardownAsserted(PREFIX, client);
  if (fs.existsSync(STORAGE_STATE_PATH)) fs.unlinkSync(STORAGE_STATE_PATH);
});
```
The teardown also resets `customization` to `{}` and removes `<project>/project/branding/*`. `setupFromTemplate.ts:152-180` REPLACEs `settings` only and asserts it exactly. Add the matching REPLACE + exact assertion for `customization` there, or every later perm setup inherits the brand.

### `tests/tests/specs/perm/perm-branding.spec.ts`

**Analogs:**
- File docblock and rigidity contract: `perm-closed-project.spec.ts:1-16` (what it pins, the restore layers, "every assertion is HARD").
- JS-off block: `perm-unnominated-entities.spec.ts:525-527`:
```ts
test.describe("..., in a browser that runs no script", () => {
  test.use({ storageState: ..., javaScriptEnabled: false });
```
Add `colorScheme: 'dark'` in a sibling describe for the born-dark case.
- axe in both schemes: `a11y-smoke.spec.ts:222-235` for raw routes (`page.emulateMedia({ colorScheme: 'dark' })` before `goto`, `-dark` label), and 248-254 for a born-dark context with `assertDarkThemeApplied(page)` before `assertAxeScan`. Import from `../../utils/axeScan`. Don't build your own AxeBuilder (`scripts/assert-a11y-scan-wiring.mjs` check 4a forbids it).
- Pre-launch entry screens (closed project): `declareEntryScans` from `../../utils/entryAxeScan` as `perm-closed-project.spec.ts` uses it, plus `LOGIN_ROUTE = buildRoute({ route: 'ContestantAppLogin', locale: 'en' })`.
- Direct `customization` read/write for the `afterAll` restore: `contestant/candidate-mail.spec.ts:83-98`:
```ts
async function writeCustomization(customization: Record<string, unknown>): Promise<void> {
  const { error } = await service.from('app_settings').update({ customization }).eq('project_id', projectId);
  if (error) throw new Error(`writeCustomization: ${error.message}`);
}
```

### `tests/playwright.config.ts`

Append `{ name: 'perm-branding' }` to `PERM_CHAIN` (lines 319-367), with a one-line comment as its neighbours have (e.g. line 339). `dataTriad` (line 201) and the chaining at 369-371 do the rest. If the spec closes the project for the pre-launch case, note that the terminal closed-project trio has a separate position (line 376-377): a perm entry that closes the project must reopen it in `afterAll`, as `perm-closed-project` does.

---

## Shared Patterns

### Constant log messages, values never logged
**Source:** `apps/frontend/src/lib/api/adapters/supabase/utils/parseFailureMessages.ts`, `parseOutcome.ts` `reportParseFailure`
**Apply to:** provider theme drop, font drop, closed-project branding parse
```ts
log.error(message, { column: source.column, id: source.id ?? undefined, issues: issues.map((issue) => issue.path), rejectedKeys: ..., preserved });
```

### Partial preserve on read
**Source:** `utils/parseStoredCustomization.ts` → `parseWithPartialPreserve`. Keep every branding member **top-level** so a failure drops only that member.

### Schema-restricted CSS splicing
**Source:** `HexColorSchema` (`settings/theme/themeInput.schema.ts:9`), `FontNameSchema` (`staticSettings.schema.ts:26-32`), `UNSAFE_URL_CHARACTERS` / `isSafeAssetUrl` (`staticSettings.schema.ts:9-24`)
**Apply to:** `storedFont.schema.ts`, `projectThemeCss.ts`, any `url("…")`.

### Theme map single source
**Source:** `THEME_VARIABLES` / `themeDeclarations` (`settings/theme/themeVariables.ts:7-41`). The runtime and build-time emitters both go through it, and nothing else lists `--color-*`.

### Media-chosen assets, never `darkMode`
**Source:** `PosterImage.svelte`. **Apply to:** AppLogo, favicon links, theme-color metas.

### Context reads in place
**Source:** `Header.svelte:70` (`ctx.appSettings.header.background`), `+layout.svelte:52-55`. Never destructure `appCustomization` or `appSettings`.

### Schema change triad
**Source:** `apps/supabase/README.md:26-52`. Edit `schema/`, add the appended migration, add the manifest line with its sha256, then run `check:schema-equivalence`, `db:types` and `db:lint:sql`. Update the pinned pgTAP file in the same commit.

### Perm-chain isolation
**Source:** `tests/setup/shared/setupFromTemplate.ts:152-180` (replace + exact assertion), `playwright.config.ts:310-317` docblock (teardowns run in parallel with the next setup).

### Comment hygiene
No `D-NN`, plan numbers or `.planning/` paths in code comments. Note that existing analogs (e.g. `writer.ts:106, 208` "162.1 D-21", "D-15") predate the rule, so don't copy those references.

## No Analog Found

| File | Role | Data Flow | Reason |
|---|---|---|---|
| `packages/dev-seed/src/fonts/readWoff2Metrics.ts` | utility | file-I/O (binary) | There is no binary-format parser in the repo. Use RESEARCH Pattern 5 and the scratchpad prototype |
| `svelte/server` SSR render test for `ProjectTheme` | test | n/a | No existing test renders a component to an SSR string. Mount-based tests (`AppLogo.svelte.test.ts`) are the nearest |

## Metadata

**Analog search scope:** `packages/app-shared/src/{data/schemas,settings}`, `apps/frontend/src/{lib/api/adapters/supabase,lib/contexts/app,lib/dynamic-components,lib/components/posterImage,lib/utils/color,routes}`, `apps/frontend/vite.instanceTheme.ts`, `apps/supabase/supabase/{schema,migrations,tests/database}`, `packages/dev-seed/src/{writer.ts,supabaseAdminClient.ts,templates}`, `tests/{playwright.config.ts,tests/setup,tests/specs,tests/utils}`
**Files scanned:** ~45
**Pattern extraction date:** 2026-12-13
