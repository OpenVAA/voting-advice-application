# Phase 217: Theme Derivation Foundation - Pattern Map

**Mapped:** 2026-12-12
**Sources:** `217-CONTEXT.md`, `217-RESEARCH.md`

Each new or modified file, its role, and the existing file whose shape it follows.

| File | Role | Data flow | Closest analog | What to copy |
|------|------|-----------|----------------|--------------|
| `packages/app-shared/src/utils/color/{rgb,rgbToHex,parseColorString,luminance,adjustContrast}.ts` | pure utility (moved) | value → value | themselves, in `apps/frontend/src/lib/utils/color/` | the bodies verbatim; only the `log` import changes to `../../logging/logger` |
| `packages/app-shared/src/utils/color/oklch.ts` | pure utility (new) | hex ⇄ OKLCH | `luminance.ts` (same dir after the move) | TSDoc on every export with `@param`/`@returns`; named numeric constants; no classes |
| `packages/app-shared/src/utils/color/*.test.ts` | unit test | — | `apps/frontend/src/lib/utils/color/toHexColor.test.ts`, `packages/app-shared/src/settings/resolveStaticSettings.test.ts` | `describe`/`it.each` tables, file-level docblock naming the subject |
| `packages/app-shared/src/utils/color/index.ts`, `src/settings/theme/index.ts` | barrel | — | `packages/app-shared/src/index.ts` | `export * from './x'` lines, flat (CLAUDE.md canonical package paradigm) |
| `packages/app-shared/src/settings/theme/themeKeys.ts` | constants + types | — | `staticSettings.type.ts` (readonly members with TSDoc) | `as const` key tuples, `(typeof KEYS)[number]` unions, `Readonly<Record<…>>` |
| `packages/app-shared/src/settings/theme/themeVariables.ts` | the shared map | key → CSS variable | `THEME_DECLARATIONS` in `apps/frontend/vite.instanceTheme.ts:17-32` | `Readonly<Record<Key, string>>` literal with a TSDoc stating the invariant; it replaces that constant |
| `packages/app-shared/src/settings/theme/contrastPairs.ts` | rule table + checker | palette → failures | `apps/frontend/src/lib/utils/color/ensureColors.ts` (contrast use), `tests/tests/utils/nonTextContrast.ts` (`NON_TEXT_CONTRAST_MINIMUM`, `contrastRatio`) | named minimum constants (4.5, 3), plain-data result objects |
| `packages/app-shared/src/settings/theme/deriveTheme.ts` | pure function | inputs → resolved theme | `packages/app-shared/src/settings/resolveStaticSettings.ts` | Options-object TSDoc, `@throws` naming the error and its message form; `Error` subclass carrying plain data |
| `packages/app-shared/src/settings/theme/themeInput.schema.ts` | zod schema | unknown → input | `packages/app-shared/src/settings/staticSettings.schema.ts:7,37-53` (`HexColorSchema`, `ThemeColorsSchema`) | `z.strictObject`, hex regex with its message, a parity type check like `StaticSettingsSchemaParity` |
| `packages/app-shared/src/settings/staticSettings{,.type,.schema}.ts` | settings | — | themselves | keep strictness and the parity check; `colors` becomes the input shape |
| `apps/frontend/vite.instanceTheme.ts` | Vite plugin | settings → CSS text | itself | keep `findThemeBlock`, `findSelectorBlock`, `replaceInBlock`, `applyFont` and the exactly-once throws; replace `THEME_DECLARATIONS`/`themeValues` with `themeDeclarations(deriveTheme(colors)[scheme])` |
| `apps/frontend/vite.instanceTheme.test.ts` | unit test (node env) | — | itself | `changedLines`, `themeBlock`, `withOverride` helpers; the byte-identity test stays first |
| `apps/frontend/src/app.css` | stylesheet | — | itself, lines 9-84 | daisyUI blocks keep their order and non-colour declarations; the new dark media block goes directly after `[data-theme='dark']` |
| `apps/frontend/src/lib/utils/color/staticTheme.ts` | frontend constant | settings → resolved theme | `apps/frontend/src/lib/utils/color/ensureColors.ts:6-7` (module-level read of `staticSettings`) | one exported `const` with TSDoc saying the runtime theme replaces it per project |
| `apps/frontend/src/routes/+layout.svelte:244-245` | root layout head | — | itself | same two `<meta name="theme-color">` lines, value from `STATIC_THEME` |
| `apps/frontend/fontUtilities.test.ts` | source guard (node env) | files → violations | `apps/frontend/src/lib/routes/routeConsistency.test.ts` (walks the source tree and fails naming each offender), `apps/frontend/vite.instanceTheme.test.ts` (reads `app.css` with `readFileSync` + `fileURLToPath`) | `// @vitest-environment node` first line; failure message lists `file:line class` |
| Admin font sites (`WarningMessages.svelte`, `InfoMessages.svelte`, `FeatureJobs.svelte`, `JobDetails.svelte`, `question-info/+page.svelte`, `CopyLinkDialog.svelte`) | markup | — | the 68 `font-bold` / 15 `font-normal` sites | class token swap only |
| `apps/docs/src/routes/(content)/developers-guide/frontend/styling/+page.md`, `configuration/static-settings/+page.md`, `instance/README.md` | docs | — | themselves | keep the table form; one sentence per key |
| `tests/tests/utils/nonTextContrast.ts` | E2E helper | — | `tests/tests/specs/voter/voter-locale-prefix.spec.ts:17` (imports `@openvaa/app-shared`) | `import { luminance } from '@openvaa/app-shared'` |

## Shared conventions

- TSDoc on every exported symbol (`.agents/code-review-checklist.md`, CLAUDE.md § Comment Hygiene); comments describe the code as it is.
- No `.js` extension on TS-internal relative imports in app-shared (`packages/core/src/index.ts` paradigm). Frontend imports use the `#lib/...ts` subpath form with the extension.
- After any app-shared edit, `yarn build --filter=@openvaa/app-shared` before the frontend sees it (ESM `dist/`).
- Hex everywhere is lowercase `#rrggbb` (`HEX_COLOR` in `toHexColor.ts`).
