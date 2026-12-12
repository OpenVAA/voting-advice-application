---
phase: 217-theme-derivation-foundation
plan: 04
subsystem: frontend, app-shared
tags: [theme, vite, daisyui, settings]
requires:
  - phase: 217-03
    provides: deriveTheme, THEME_VARIABLES, themeDeclarations, ThemeInputSchema
provides:
  - "`StaticSettings.colors: ThemeInput` (six inputs + tint per scheme, optional overrides, optional dark)"
  - "`StaticSettingsSchema.colors` contrast refine: one issue per failing pair at `['colors', scheme]`"
  - "`vite.instanceTheme.ts` writes `themeDeclarations(deriveTheme(colors)[scheme])`; dark custom variables also under `@media (prefers-color-scheme: dark) { :root:not([data-theme]) }`"
  - "`STATIC_THEME` (`apps/frontend/src/lib/utils/color/staticTheme.ts`)"
affects: [217-05, 217-06, 219]
key-files:
  created:
    - apps/frontend/src/lib/utils/color/staticTheme.ts
  modified:
    - packages/app-shared/src/settings/{staticSettings,staticSettings.type,staticSettings.schema,staticSettings.schema.test,resolveStaticSettings.test}.ts
    - apps/frontend/vite.instanceTheme.ts, apps/frontend/vite.instanceTheme.test.ts
    - apps/frontend/src/app.css
    - apps/frontend/src/routes/+layout.svelte
    - apps/frontend/src/lib/utils/color/ensureColors.ts, ensureColors.test.ts
key-decisions:
  - "Overlay keys valid before (base-200, base-300, line-color, *-content at a scheme's top level) are refused by the strict schema; they move under `overrides` (docs in plan 06)."
  - "Validation order kept: the contrast refine returns early unless `ThemeInputSchema` accepts the colours (zod 4 runs an object's superRefine even when a child failed, so the guard is explicit); a non-hex input reports the hex message only."
  - "`--control-edge-color: var(--color-secondary)` stays in the light/`:root` rule, unmapped."
  - "The plugin also refuses a `--color-*` declaration in a daisyUI block that the map does not set (the 'nothing unmapped' direction), in addition to the exactly-once checks."
  - "`--progress-color`/`--progress-label-color` are now hex from the palette in all three custom rules (equal rendering to `var(--color-neutral)`)."
requirements-completed: [THEME-01, THEME-02, THEME-04]
duration: 40min
completed: 2026-12-12
---

# Phase 217 Plan 04: Build-time theme on deriveTheme Summary

**The built app's palette is derived by `deriveTheme` through `THEME_VARIABLES` in both schemes, the dark custom variables now apply under the system dark preference, and every colour-measuring project is green on it.**

## Accomplishments
- `staticSettings.colors`: light `#2546a8 #666666 #0a716b #333333 #ffffff #a82525` tint `#d1ebee`; dark `#6887e3 #8c8c8c #11a8a0 #cccccc #000000 #e16060` tint `#1f2324`.
- `app.css`: derived literals (light base-200 `#e8f6f7`, base-300 `#d1ebed`; dark base-200 `#0f1111`, base-300 `#1a1e1f`; dark `--line-color` `#272727`); progress variables as hex; new `@media (prefers-color-scheme: dark) { :root:not([data-theme]) { … } }` rule directly after `[data-theme='dark']`.
- `vite.instanceTheme.test.ts`: byte-identity with shipped settings; primary → only `--color-primary`/`--color-success`; neutral → neutral, base-content and the two light progress variables; dark base-100 `#0a0a0a` → dark base-100/200/300 and both dark `--line-color`s; override base-300 → only that line; dark line-color override → both dark custom rules; failing overlay throws `ThemeContrastError`; drift tests (missing/duplicated `--color-accent`, unmapped `--color-extra`, missing custom declaration in the dark data-theme rule and in the prefers-dark rule, missing prefers-dark rule); exactly-once against the map for both daisyUI blocks and all three custom rules; prefers-dark rule after the dark data-theme rule.

## Task Commits
1. **Task 1 + Task 2** — `f5f78d41d` feat(217-04) (one commit, as the plan requires: the frontend does not compile against the new `colors` type until Task 2)

## Verification
- app-shared unit 386 passed; typecheck, lint, build exit 0
- frontend `yarn vitest run`: 431 files passed (1 skipped), 12244 tests passed (33 skipped); `check` 0 errors 0 warnings; lint 0 errors (1 pre-existing warning)
- `yarn assert:comment-hygiene` 0 violations
- Acceptance greps: `THEME_DECLARATIONS` 0; `themeDeclarations|deriveTheme` 4; `prefers-color-scheme: dark` 1; `[data-theme='dark']` 1; `staticSettings.colors` 0 in `+layout.svelte` and `ensureColors.ts`

### E2E (each `flock -o "$HOME/.openvaa-e2e-v2.lock" bash -c "tests/scripts/e2e-run.sh --run-dir tests/e2e-runs/<run> --no-db-reset --no-watch --project <p>"`, at `f5f78d41d`, clean `apps packages tests`, app-shared dist built)

| run-dir | exit | void | closure passed / total | project count (baseline) |
|---|---|---|---|---|
| tests/e2e-runs/217-04-a11y-smoke | 0 | no | 26 / 26 | a11y-smoke 24 (24) |
| tests/e2e-runs/217-04-contestant-a11y-scan | 0 | no | 55 / 55 | contestant-a11y-scan 45 (45) |
| tests/e2e-runs/217-04-contestant-entry-scan | 0 | no | 47 / 47 | contestant-entry-scan 45 (45) |
| tests/e2e-runs/217-04-voter-dark-mode | 0 | no | 3 / 3 | voter-dark-mode 1 (1) |

No failed, flaky, skipped or did-not-run test. Deltas 0.

## Deviations from Plan
1. **Override example value:** the plugin test uses `base-300: '#d6edf0'`, not `'#c8e4e8'` (which fails secondary on base-300 at 4.30:1; see 217-03-SUMMARY).
2. **Content-override test replaced:** the old "optional content colour on both of its declarations" test has no direct equivalent because `*-content` are now overrides; the alias behaviour is covered in `deriveTheme.test.ts` (fix `d502d73ca`).
3. **Test override type:** `withOverride` takes a local `SettingsOverride` type (DeepPartial of the rest, `Partial<ThemeColorInput>` per scheme) because `DeepPartial` does not recurse into the optional `dark` member. Making `DeepPartial` recurse into optional members broke nine unrelated frontend typechecks, so it was left as it is.
4. **TDD:** the plugin tests were drafted before the plugin while an E2E run held the served tree, and both were applied together, so no red run of Task 2's tests was recorded.
5. **Finding outside scope:** `apps/docs/tailwind.config.mjs` reads `staticSettings.colors[theme][name]` with hex fallbacks, including the removed `base-200`/`base-300`/`line-color` keys. Tailwind 4's Vite plugin does not load it (no `@config` anywhere in `apps/docs`), so it is dead config; nothing breaks (the reads fall back). Left untouched; worth deleting in a docs cleanup.

## Issues Encountered
None.

## Self-Check: PASSED
