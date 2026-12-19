# Phase 217: Theme Derivation Foundation - Context

**Gathered:** 2026-12-12
**Status:** Ready for planning

<domain>
## Phase Boundary

One pure `deriveTheme` in `@openvaa/app-shared` turns per-scheme brand inputs into the complete daisyUI light and dark palette (base ladder, every `*-content`, the success/info/error aliases, `--line-color` and the other custom per-scheme variables). It guarantees the WCAG 2.1 AA pair table or rejects the input, naming the pair. The build-time theme (`vite.instanceTheme.ts`) is rewired onto it through one shared brand-key-to-variable map. The font-weight scale is settled. THEME-01..04.

Out of scope: runtime per-project theme emission (`ProjectTheme`, customization schema; Phase 219), header-style move (218/219), admin editor (220), uploaded fonts (219).

</domain>

<decisions>
## Implementation Decisions

### Default fidelity and inputs
- **D-01:** **Drift is accepted.** The default deployment's base-200, base-300 and line-color come from the generic derivation and are NOT pinned to today's hand-picked hex. This **amends roadmap SC1** ("the default deployment looks the same, as the unchanged screenshot baselines show"): the default palette may change, and the change is reviewed instead.
- **D-02:** The changed default screenshots are regenerated **in Phase 217**, in the visual container only, and the phase records a before/after table (variable, old hex, new hex, contrast of each pair) for review. No plan closes with a red visual project (E2E hard rule). SC1 in ROADMAP.md is reworded to match.
- **D-03:** The inputs per scheme are `primary`, `secondary`, `accent`, `neutral`, `base-100` and `warning`, plus an optional `tint` (the hue the base-200/300 ladder mixes toward; it defaults to `primary`), plus `overrides` (pin any derived variable). `staticSettings.colors` changes to this input shape. The derivation's tint, step sizes and line-color rule are Claude's discretion; the default should still look like OpenVAA (a tinted light ladder is fine, and the default may set `tint` to today's teal if that reads better).
- **D-04:** success, info and error stay aliases of primary, accent and warning (and their `*-content`).

### Contrast policy
- **D-05:** `deriveTheme` may only choose or adjust `*-content` colours. **Brand inputs are never altered.** If a brand colour fails its pair against a base shade, the whole input is rejected with an error naming the scheme, the pair and the measured ratio. The same check is exported for the Phase 220 editor's live check.
- **D-06:** The pair table:
  - Text pairs, 4.5:1: each `*-content` on its colour; `base-content` on base-100/200/300; primary, secondary, accent, neutral and warning as text on base-100/200/300.
  - Non-text pairs, 3:1: primary, secondary, accent, neutral and warning against base-100, as a control or an edge.
  - `--line-color` is decorative and exempt.
  - The table applies to the derived result and to `overrides` alike, so an override cannot slip a failing pair through.
  - Unit tests run a table of pairs, both passing and rejected cases, in both schemes.
- **D-07:** Overrides of brand-input-level values are also checked; a rejected override names itself.

### Dark scheme
- **D-08:** The dark inputs are optional. When they are absent, `deriveTheme` derives them from the light inputs (OKLCH lightness mapping, hue kept, then the same contrast check). The default deployment keeps giving explicit dark inputs.
- **D-09:** Folded todo `2026-11-28-dark-theme-custom-variables-never-apply`: the dark `--line-color`, `--progress-color` and `--progress-label-color` are emitted under the selector the daisyUI `prefersdark` theme uses (`@media (prefers-color-scheme: dark) { :root:not([data-theme]) }`), keeping `[data-theme='dark']`. They come from the derived palette through the shared map. The visible dark change (dividers) is part of the D-01/D-02 drift, checked in `voter-dark-mode`.

### Variable map (THEME-04)
- **D-10:** One exported brand-key-to-CSS-variable map in app-shared replaces `THEME_DECLARATIONS` in `vite.instanceTheme.ts`. It is the map Phase 219's runtime path will use. Each daisyUI colour variable is set exactly once per scheme, and a test enforces this against `app.css`.

### Font-weight scale (THEME-03)
- **D-11:** Collapse to 400/700. Rewrite the 9 `font-medium` and 6 `font-semibold` uses as `font-normal`/`font-bold` (pick per site by intent; nothing renders differently today). Add a guard (unit test or lint) that fails on any `font-*` weight class with no utility in the theme.

### Claude's Discretion
- The derivation maths (OKLCH step sizes, tint mix ratios, line-color rule, the dark mapping), the content-colour adjustment strategy (black/white first, then a lightness walk), the module layout under `packages/app-shared/src/settings/theme/`, whether the colour utilities move out of `apps/frontend/src/lib/utils/color/` in this phase, and whether `ensureColors` takes the resolved base-300 now or in 219. No new runtime dependency; `culori` stays a fallback only.

### Folded Todos
- `.planning/todos/pending/2026-08-09-derive-base-shades-from-opacity-instead-of-hardcoded-hex.md`: the base ladder is derived (the build-time option (a), concrete hex). It is resolved by D-01..D-03.
- `.planning/todos/pending/2026-08-26-146-dead-font-weight-utility-classes.md`: option 1, resolved by D-11.
- `.planning/todos/pending/2026-11-28-dark-theme-custom-variables-never-apply.md`: resolved by D-09.

</decisions>

<canonical_refs>
## Canonical References

**Downstream agents MUST read these before planning or implementing.**

### Milestone planning
- `.planning/workstreams/voter-production/ROADMAP.md` § Phase 217: goal and success criteria (SC1 amended by D-01/D-02)
- `.planning/workstreams/voter-production/REQUIREMENTS.md`: THEME-01..04
- `.planning/workstreams/voter-production/research/SUMMARY.md`: open questions 5 and 6
- `.planning/workstreams/voter-production/research/ARCHITECTURE.md`: the `deriveTheme` pattern, the variable map, the `ensureColors` knock-on and the specificity rule (for 219)
- `.planning/workstreams/voter-production/research/STACK.md`: daisyUI 5.8 and Tailwind 4.3 variable overrides; never `@theme inline`
- `.planning/workstreams/voter-production/research/PITFALLS.md`: the build-time guarantees lost

### Code
- `packages/app-shared/src/settings/staticSettings.ts` and `staticSettings.type.ts`: `colors` becomes the input shape
- `apps/frontend/vite.instanceTheme.ts`: `THEME_DECLARATIONS`, `applyThemeToAppCss` and its drift checks
- `apps/frontend/src/app.css`: the daisyUI theme blocks, the per-scheme custom variables, `--font-weight-*`
- `apps/frontend/src/lib/utils/color/`: the existing luminance and contrast utilities
- `apps/frontend/src/routes/+layout.svelte:244-245`: the `theme-color` meta reads `colors.*['base-300']`

### Todos
- The three folded todos listed above

</canonical_refs>

<code_context>
## Existing Code Insights

### Reusable Assets
- `apps/frontend/src/lib/utils/color/` (`luminance.ts`, `adjustContrast.ts`, `rgb.ts`, `toHexColor.ts`): sRGB luminance and contrast already exist; the candidates to move to app-shared.
- `vite.instanceTheme.ts`: already does exact-once declaration checks and throws on drift, so keep that discipline and feed it `deriveTheme` output.

### Established Patterns
- `StaticSettingsSchema` validates colours as six-digit hex; `deriveTheme` emits six-digit hex.
- Today's defaults pass 4.5:1 for every brand colour as text on base-100/200/300 in both schemes (lowest: dark warning on base-300, 4.56). `--line-color` is about 1.4:1 (decorative).

### Integration Points
- `vite.config.ts` registers `instanceTheme` before Tailwind.
- The `theme-color` meta and `ensureColors.ts` read `staticSettings.colors` keys that change shape.
- Phase 219 consumes `deriveTheme` and the map from `SupabaseDataProvider._getAppCustomization`. Keep the output plain serialisable data.

</code_context>

<specifics>
## Specific Ideas

- The default palette may change. Make that change reviewable: a before/after hex and contrast table, and regenerated baselines in the visual container.

</specifics>

<deferred>
## Deferred Ideas

- Runtime theme emission, `ProjectTheme` and the customization `theme` schema: Phase 219.
- `headerStyle` to `customization.theme.header`: Phase 218/219.

</deferred>

---

*Phase: 217-theme-derivation-foundation*
*Context gathered: 2026-12-12*
