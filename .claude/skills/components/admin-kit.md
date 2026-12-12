# The Admin App's component kit: scope, library decision, baseline

Condensed from the Phase 240 audit
(`.planning/workstreams/admin-content/phases/240-admin-component-audit-and-library-decision/240-AUDIT.md`),
which lists every Admin control as `file:line` with its replacement. Read the audit for the
inventory; read this for the decisions that outlive it.

## Kit components (built in Phase 241, under `apps/frontend/src/lib/admin/components/`)

| Kit component | Replaces | Composes |
|---|---|---|
| `FormField` (label, hint, error, `aria-describedby`/`aria-invalid`, required marker; text, select, textarea, checkbox, file variants) | hand-styled `input`/`select`/`textarea` in three select styles and two input styles; no `aria-invalid` anywhere today | native controls, styled once |
| `LocalizedField` | `EntityFieldsForm`'s hand-written per-locale inputs | shared `Input` `text-multilingual` / `textarea-multilingual` where the layout fits |
| `ErrorSummary` | form-level refusals with no per-field link | — |
| `AdminDialog`, `ConfirmDialog` (type-to-confirm) | five hand-assembled `Modal`s, eleven `ButtonWithConfirmation`s | shared native-`<dialog>` `Modal`, `ButtonWithConfirmation` |
| `StatusBanner` (persistent, `aria-live="polite"`) | scattered `role="status"`/`role="alert"` lines, DaisyUI `alert`s, two browser `alert()` calls | — |
| `EmptyState` | the empty / no-result paragraphs of the two lists and the nominations panel | — |
| `AdminTable` sorting (`aria-sort`) + pagination | two duplicated hand-rolled pagers | `Button` |

Kept as they are, because the voter and Contestant Apps use them: `Button`, `Modal`,
`ButtonWithConfirmation`, `ErrorMessage`, `Loading`, `Tabs`, `Select`, `Input`, `Alert`,
the account screens and gates, `EntityProfileFields`, `Navigation`/`NavItem`.

## The `bits-ui` decision: none

- Rule: a headless-library primitive is adopted only for a control with no accessible native-HTML,
  DaisyUI or in-repo form, counting today's ad-hoc implementations and the known needs of the
  question-management phases.
- Today: zero ad-hoc popovers, menus or comboboxes, and no hand-written `<dialog>` in the Admin App.
- Searchable pickers: the shared `Select` in `autocomplete` mode is already a tested WAI-ARIA combobox.
  Multi-selects: a checkbox group in a `<fieldset>`, or `Input` `select-multiple`. Reordering:
  `apps/frontend/src/lib/components/ranking/sortable.svelte.ts` plus move buttons. Row actions: visible buttons, or a
  disclosure (`<details>` / the `popover` attribute) of buttons, not an ARIA `menu`.
- Dialogs are never a library's: a portalled `div[role=dialog]` escapes `viewTransition.ts`'s
  `dialog[open]` check and `openDialogs.ts`. Use `Modal` (native `<dialog>`, `showModal()`).
- So: no dependency, no ESLint import boundary. A later phase that adopts a library on new evidence
  adds the `no-restricted-imports` boundary (importable only from `lib/admin/components/**`, its
  Dialog/AlertDialog banned) with a negative control, and re-measures. If a row menu ever needs roving
  focus and type-ahead, `bits-ui` `DropdownMenu` is the one primitive to re-evaluate.

## Baseline (production build at `8a68b5fa6`, 2026-12-12)

| Measure | Raw bytes | Gzip bytes |
|---|---|---|
| `app.css` (root layout stylesheets) | 188,070 | 30,748 |
| Voter JS closure (start entry + 21 voter route nodes, 86 files) | 1,916,663 | 584,551 |
| Admin-only JS (37 files) | 225,840 | 76,917 |

No client file contains `bits-ui`. The script and the method are in the audit's § Measurement;
re-run it after any change that could reach the voter closure or `app.css`.

## Rules that follow

- Kit components live in `lib/admin/components/**`, never in `lib/components/**`, so nothing admin-only
  reaches a voter chunk.
- DaisyUI semantic colours only (`primary`, `error`, `base-*`, …), so v2.20's runtime branding applies.
- Every string comes from `t()` in the seven locales, in a namespaced `adminApp.*` file, never
  `adminApp.common.json`.
- Read `ctx.X`, never destructure a reactive accessor (`context-reactivity.md`).
- Shared files owned by v2.20 (Admin front page, `Header.svelte`, `Layout.svelte`,
  `adminApp.common.json`) are listed with their owner in `.planning/workstreams/admin-content/STATE.md`
  § v2.20 ownership.
