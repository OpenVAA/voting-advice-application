# Phase 217: Theme Derivation Foundation - Discussion Log

> **Audit trail only.** Do not use as input to planning, research, or execution agents.

**Date:** 2026-12-12
**Phase:** 217-theme-derivation-foundation
**Areas discussed:** Default fidelity & inputs, Contrast fix policy, Dark scheme, Font-weight scale

## Default fidelity & inputs
| Option | Selected |
|---|---|
| Pin today's values via overrides | |
| Tune the derivation to match | |
| Accept drift, regenerate the baselines | ✓ |

Drift handling: regenerate in 217 with a reviewed before/after table ✓ (vs defer to 229).
Inputs: six plus an optional tint ✓ (vs a ladder toward primary; vs their own success/info/error inputs).

## Contrast fix policy
Fix: content colours only, reject failing brand colours ✓ (vs nudging the brand lightness).
Pair table: broad, line-color exempt ✓ (vs content pairs only; vs broad plus line-color at 3:1).

## Dark scheme
Dark inputs: explicit, derived when absent ✓ (vs always explicit; vs always derived).
Dark custom variables that never apply: fix now ✓ (vs leave for 219).

## Font-weight scale
Collapse to 400/700 with a guard ✓ (vs grow to four weights).

## Claude's Discretion
The derivation maths, the content-colour strategy, the module layout, the timing of the utility move and of `ensureColors`.
