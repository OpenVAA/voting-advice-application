---
phase: 241-admin-kit-and-existing-pages-migrated
plan: 03
subsystem: frontend/admin-kit
tags: [admin, kit, dialog, a11y, svelte5]
requires:
  - FormField (241-01)
  - StatusBanner (241-02)
provides:
  - AdminDialog (dialog/) — K5
  - ConfirmDialog (dialog/) — K6, with type-to-confirm
affects: [241-06, 241-07, 241-08, 245]
tech-stack:
  added: []
  patterns: [kit dialog composes the shared Modal via bind:this, focus return recorded at openModal and restored in onClose, axe on real timers in fake-timer dialog tests]
key-files:
  created:
    - apps/frontend/src/lib/admin/components/dialog/{AdminDialog.svelte,AdminDialog.type.ts,AdminDialog.svelte.test.ts}
    - apps/frontend/src/lib/admin/components/dialog/{ConfirmDialog.svelte,ConfirmDialog.type.ts,ConfirmDialog.svelte.test.ts}
    - apps/frontend/src/lib/admin/components/dialog/index.ts
  modified: []
decisions:
  - "Only a promise returned by onConfirm sets the internal pending hold; a synchronous result closes or refuses at once"
  - "An empty string returned by onConfirm counts as success (closes), not as a refusal"
  - "ConfirmDialog imports AdminDialog.svelte directly, not through the dialog barrel, to avoid a cycle"
metrics:
  duration: ~15 min
  completed: 2026-12-13
  tasks: 2
  files: 7
---

# Phase 241 Plan 03: AdminDialog and ConfirmDialog Summary

`AdminDialog` (K5) wraps the shared native-`<dialog>` `Modal` in the admin layout. It supplies the action row, a hold while the confirm runs, a refusal banner and focus return to whatever opened it. `ConfirmDialog` (K6) builds on it with a tone, per-tone initial focus and an optional type-to-confirm field. Both have unit tests with axe checks (24 tests).

## Tasks

| # | Task | Commits |
|---|------|---------|
| 1 | AdminDialog | 1fda292b0 (RED test), 5ba4a0cec (feat) |
| 2 | ConfirmDialog with tone, focus rules and type-to-confirm | 2611e80de (RED test), aae54d6f7 (feat) |

For each task the failing test was committed first and seen failing (the module could not be resolved), then the implementation was committed separately.

## Final prop contracts

### AdminDialog (`#lib/admin/components/dialog/index.ts`)

| Prop | Type | Default | Notes |
|------|------|---------|-------|
| `title` | `string` | — | Becomes the dialog's `aria-label` and its `h2` |
| `children` | `Snippet` | — | Body, inside `flex flex-col gap-md text-start`, after the refusal banner |
| `actions` | `Snippet` | — | Replaces the default action row |
| `confirmLabel` | `string` | `''` | Primary `Button variant="main"` |
| `onConfirm` | `() => void \| string \| Promise<void \| string>` | — | A non-empty string is a refusal and the dialog stays open; anything else closes it; a promise holds the dialog open |
| `confirmColor` | `'warning'` | — | |
| `confirmDisabled` | `boolean` | `false` | |
| `confirmDisabledReasonId` | `string` | — | Passed to the Button only while disabled |
| `confirmType` | `'button' \| 'submit'` | `'button'` | |
| `confirmForm` | `string` | — | |
| `pending` | `boolean` | `false` | ORed with the internal pending |
| `error` | `string` | — | Caller's refusal banner (a returned refusal takes precedence) |
| `autofocusId` | `string \| false` | — | Otherwise the first focusable element: a body control, else the primary |
| `closeOnBackdropClick` | `boolean` | `false` | |
| `isOpen` | `boolean` (bindable) | `false` | |
| `onOpen`, `onClose` | `() => unknown` | — | `onClose` runs after focus returns |
| `confirmId`, `cancelId`, `confirmTestId`, `cancelTestId` | `string` | — | |
| rest | `<dialog>` attributes | — | `data-testid` and `class` go to the `<dialog>` |

Exports: `openModal()` (records `document.activeElement`, clears a returned refusal) and `closeModal()` (closes even while held). Type `AdminDialogConfirmResult`.

### ConfirmDialog

| Prop | Type | Default | Notes |
|------|------|---------|-------|
| `title` | `string` | — | The question |
| `children` | `Snippet` | — | The consequence |
| `confirmLabel` | `string` | — | Required |
| `tone` | `'default' \| 'danger'` | `'default'` | `danger` gives `color="warning"` and focuses Cancel; `default` focuses the confirm |
| `typeToConfirm` | `string` | — | A FormField text input (`autocomplete="off"`, `spellcheck="false"`) that takes initial focus. The confirm is `aria-disabled` and described by a `small-info` reason until `typed.trim() === typeToConfirm` |
| `onConfirm` | `() => void \| string \| Promise<void \| string>` | — | Required; behaves as in AdminDialog |
| `confirmTestId`, `cancelTestId` | `string` | — | |
| rest | AdminDialog props without its action props (`pending`, `error`, `isOpen`, `onOpen`, `onClose`, `closeOnBackdropClick`, `<dialog>` attributes) | — | |

Exports: `openModal()` (clears the typed text) and `closeModal()`. Ids come from `$props.id()`: `{uid}-confirm`, `{uid}-cancel`, `{uid}-phrase` and `{uid}-reason`. Type `ConfirmDialogTone`.

## Verification

- `yarn workspace @openvaa/frontend test:unit src/lib/admin/components`: 10 files, 75 tests green (dialog: 16 + 8)
- `yarn workspace @openvaa/frontend check`: 0 errors, 0 warnings
- `yarn lint:check`: exit 0 (the dev-seed warnings were already there)
- `git diff` over `apps/frontend/src/lib/components`: empty, so shared `Modal` and `Button` are unchanged
- No `{@html}`, `alertdialog` or `<dialog` element of the kit's own in the dialog components
- No E2E run, as the plan says: no route uses the dialogs until 241-06/07/08

## Deviations from Plan

**1. [Rule 3 - Blocking] Axe on real timers in the dialog tests**
- **Found during:** Task 1 GREEN
- **Issue:** axe-core schedules its own `setTimeout`s. Under `vi.useFakeTimers()` an axe run timed out, and the next test then reported "Axe is already running".
- **Fix:** a test helper, `expectAccessible`, switches to real timers before `expectNoAxeViolations`. `afterEach` already restores real timers. This is in the GREEN commit, together with the test file.
- **Commit:** 5ba4a0cec

Otherwise the plan was executed as written.

## Known Stubs

None.

## Self-Check: PASSED

- All 7 dialog files exist under `apps/frontend/src/lib/admin/components/dialog/`
- Commits 1fda292b0, 5ba4a0cec, 2611e80de and aae54d6f7 exist on `feat/admin-content-editing`
