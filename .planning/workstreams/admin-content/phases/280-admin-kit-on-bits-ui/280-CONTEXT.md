# Phase 280: Admin Kit on bits-ui - Context

**Gathered:** 2026-12-23
**Status:** Ready for planning. D-01 to D-04 are the operator's; the rest are Claude's proposals and stand unless overruled.

<domain>
## Phase Boundary

The controls and page shells that the milestone's pages are drawn with, and the existing Admin pages moved onto them. No new collection page, no import or export logic (281), no database change.
</domain>

<decisions>
## Implementation Decisions

### The operator's (2026-12-23)
- **D-01:** Reusable, generalisable components as far as possible.
- **D-02:** Existing components may be refactored where they do not support what is needed.
- **D-03:** A headless library is imported: `bits-ui` "or something similar". This replaces v2.21's D4 and the "none" decision in `.claude/skills/components/admin-kit.md`.
- **D-04:** The Admin App PRs' work is the starting point (it is in the base, see REQUIREMENTS R2).

### The library
- **D-05:** `bits-ui`. It is what Phase 240 evaluated, is headless (so DaisyUI and runtime branding stay in charge) and supports Svelte 5. Pin exactly `2.24.1`: published 2026-12-11, MIT, peers `svelte ^5.33.0` and `@internationalized/date ^3.8.1`. `2.24.2` and `2.24.3` are younger than `.yarnrc.yml`'s seven-day gate today; take the newest that passes when installing.
- **D-06:** Importable only from `lib/admin/components/**`, by `no-restricted-imports`, seen failing. A build check proves no voter chunk holds it, with Phase 240's measuring script.
- **D-07:** `Dialog` and `AlertDialog` stay banned. They render `div[role=dialog]`, which `viewTransition.ts` (`dialog[open]`) and `openDialogs.ts` do not see, and a view transition would paint over them. `AdminDialog` and `ConfirmDialog` remain on native `<dialog>`.
- **D-08:** A popover, menu or picker opened inside a native modal `<dialog>` must appear above it. A portal to `body` lands under the top layer, so the kit renders inline or into the dialog. Prove this first: it decides whether the library fits.
- **D-09:** The library is used where native HTML falls short, not to replace what works. Text fields, checkboxes and simple selects stay on `FormField`.

### What the kit gains

| Component | Built on | Replaces or serves |
|---|---|---|
| Searchable picker, single and multiple, grouped, 5 000 options | `Combobox` | `Select` in autocomplete mode on Admin pages, `ScopeFields`, parent pickers; constituencies, parties, candidates later |
| Actions menu | `DropdownMenu` | `RowActions` stacks |
| Popover | `Popover` | Column choice, help on a setting, filters on a phone |
| Date field | `DateField`, `DatePicker` | Election dates |
| Filter bar with a chip for each active filter | Kit | The filters of questions, contestants, pending tasks, support |
| Bulk action bar over a selection, across pages | Kit | `BulkActionBar` and `SupportTicketActionBar`, near-copies |
| Collection list shell and editor shell | `AdminPage`, `AdminTable`, `FormActions`, `ErrorSummary` | The repeated skeleton of list and edit pages |
| Image field, colour field | Shared `Input` image part | Entity editors; `EntityFieldsForm` |

- **D-10:** `Select`, `Input` and the constituency selectors are used by the Voter and Contestant Apps. They keep their behaviour there; the Admin pickers are kit components beside them.
- **D-11:** v2.20 edits `Input`, `ImageSlot` and the Admin front page, and the deployment-readiness branch edits `Input`. Prefer wrapping `Input` over changing it, and list every change to a shared file in the plan's summary.

### Claude's Discretion
Component names and props, the order of migration, whether `Command` serves the large picker better than `Combobox`.
</decisions>

<canonical_refs>
## Canonical References

- `.claude/skills/components/admin-kit.md` — the kit, its rules, the bundle baseline; § "The `bits-ui` decision" is rewritten in this phase
- `.planning/milestones/v2.21-phases/240-admin-component-audit-and-library-decision/240-AUDIT.md` — control inventory, measuring method
- `CLAUDE.md` § Results Navigation Invariants, § Context Destructuring Rule
- `.agents/code-review-checklist.md`
- `../../DEPLOYMENT-READINESS-FIXES.md`
</canonical_refs>

<code_context>
## Existing Code Insights

- `apps/frontend/src/lib/admin/components/`: dialog, emptyState, errorSummary, formActions, formField, localizedField, page, statusBanner, table (sorting, pagination)
- `apps/frontend/src/lib/admin/utils/urlList.ts` and the four `listQuery.ts` files: list state in the URL, to be one module
- `apps/frontend/src/lib/admin/features.ts`: the page registry the navigation and front page read; it gains groups and a permission
- `assert-admin-kit-markup.mjs`: refuses raw controls outside the kit; it must know the new components
- The `ext/` route and navigation entries are v2.23's downstream seam. Grouping the navigation must keep them working
</code_context>

<deferred>
## Deferred Ideas

- Moving the Voter or Contestant App onto the library
- Replacing `Tabs`, `Expander` or `Tooltip`
</deferred>

## D-08 measured (2026-12-23, Chromium, bits-ui 2.24.1)

A menu, a popover and a combobox were opened by keyboard inside a native `showModal()` dialog.

| Where the popup is rendered | Visible on top | Escape closes the popup only | Focus returns |
|---|---|---|---|
| Portal to `body` | no, covered by the dialog | yes | yes (it never entered a menu or popover) |
| Inside the dialog | yes | yes | yes |

- **D-12** Kit popups are portalled into the nearest open `<dialog>`, else into `body`. The `<dialog>` element covers the viewport and does not scroll, so its box and a table's scroll region cannot clip them.
- **D-13** `ModalContainer` listens for Escape on `document` from mount, before the library's own listener, and would close the dialog under an open popup. Kit popups take Escape in the capture phase while open.
- **D-14** A choice in a filter bar is a native `<select>` up to 20 options and a picker above that.
- **D-15** The permissions come from `get_user_projects`. A read that fails hides nothing, as with `disabledFeatures`: hiding a link is a convenience, and the database decides access.
- **D-16** `EntityFieldsForm` moves to the editor form in Phase 283, with the entity editors. Inline row confirmations in Pending tasks stay, as the v2.21 review decided.
