# Phase 217: Theme Derivation Foundation - Verification

**Verified:** 2026-12-12 (inline by the executing agent; no separate verifier subagent was available in this runtime)
**Status:** passed

| SC | Evidence |
|----|----------|
| 1. Inputs in, derived palette out; drift tabled; baselines regenerated in the container | `staticSettings.colors` holds six inputs + tint per scheme (`f5f78d41d`); `vite.instanceTheme.ts` writes `themeDeclarations(deriveTheme(colors)[scheme])`; byte-identity test ties `app.css` to the derived default; `217-PALETTE.md` (five values drift); baselines regenerated with `visual-container.sh --update-snapshots-all` and checked green (`667e85d1d`, `tests/e2e-runs/217-06-visual-{rebaseline,check}`) |
| 2. Pair-table unit tests, both schemes, rejection naming the pair | `contrastPairs.test.ts`, `deriveTheme.test.ts`, `staticSettings.schema.test.ts`, `resolveStaticSettings.test.ts` (passing and rejected cases, light, dark and derived dark; message names scheme, pair, ratio, override) |
| 3. Each daisyUI variable set exactly once from one shared map | `THEME_VARIABLES` in app-shared; `THEME_DECLARATIONS` gone; plugin throws on missing, duplicated or unmapped `--color-*`; `vite.instanceTheme.test.ts` checks every block against the map |
| 4. One font-weight set, no dead `font-*` class | 400/700; `apps/frontend/fontUtilities.test.ts` guard (red with 17 offenders, then green) |

Phase gate: `tests/e2e-runs/217-full` at `667e85d1d` — exit 0, non-void, 1027/1027 passed, per-project counts equal to `s936-on-stack-1` for all 138 projects.

Requirements THEME-01..04: complete (runtime use of `deriveTheme` and the map is Phase 219 by design).
