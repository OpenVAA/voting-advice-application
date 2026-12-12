# Phase 240: Admin Component Audit

**Date:** 2026-12-12
**Tree audited:** `feat/admin-content-editing` at `bc53df3f1` (240-01's code commit); line numbers below are that tree's.
**Scope:** the 35 `.svelte` files (19 under `lib/admin`, 16 under `routes/admin`) of `apps/frontend/src/routes/admin/**` and `apps/frontend/src/lib/admin/**`, plus `apps/frontend/src/lib/dynamic-components/navigation/admin/AdminNav.svelte`, and (as reuse candidates only) the shared components those files import.
**Purpose:** Phase 241's migration checklist (KIT-02, KIT-03) and the evidence for the `bits-ui` decision (KIT-01). Paths below are relative to `apps/frontend/src/`; `R/` abbreviates `routes/admin/(protected)/` and `E/` abbreviates `routes/admin/(protected)/contestants/[entityType=servedEntityType]/[entityId=uuid]/`.

## How this was measured

Run from `apps/frontend/src`. `S` is the scope:

```bash
S=$(find routes/admin lib/admin -name '*.svelte' | sort)      # 35 files
grep -nE '\bbtn( |")' $S          # raw DaisyUI button class on an element:       16
grep -n  '<button' $S             # raw <button> elements:                        12
grep -n  '<input' $S              # every <input> (hidden ones included):         48
grep -n  '<select' $S             # raw <select>:                                 10
grep -n  '<textarea' $S           # raw <textarea>:                                4
grep -nE '^\s*<Modal(\s|$)' $S    # shared Modal instances:                        5
grep -n  '<ButtonWithConfirmation' $S   # shared confirm button instances:       11
grep -nE '<Button($| )' $S        # shared Button instances:                      37
grep -nE 'type="checkbox"' $S     # checkboxes (attribute may be on a later line): 8
grep -nE 'type="radio"' $S        # radios:                                        3
grep -nE 'aria-live' $S           # live regions:                                  7
grep -nE 'role="(alert|status)"|class="[^"]*\balert\b|<Alert\b' $S   # alerts and status: 16
grep -nE '\balert\(' $S           # browser alert() calls:                         2
grep -nE 'dropdown|popover|<details|role="menu|combobox|<dialog' $S  # hand-made menus/popovers/dialogs: 0
```

Phase 241's KIT-03 check ("no raw `btn`/`input`/`select` outside the kit") reconciles against the first five greps: every hit is listed below in its pattern section, so after the migration the same greps over `$S` minus `lib/admin/components/**` should return only the hidden inputs this audit marks as out of the kit's scope.

## Per-file index

| File | Lines | Patterns present |
|---|---|---|
| `lib/admin/components/jobs/FeatureJobs.svelte` | 140 | Button ×2, card, badge |
| `lib/admin/components/jobs/JobDetails.svelte` | 171 | Button, ButtonWithConfirmation, status badge, card, `alert()` |
| `lib/admin/components/jobs/WithPolling.svelte` | 32 | none (logic wrapper) |
| `lib/admin/components/languageFeatures/LanguageSelector.svelte` | 55 | shared `Select` |
| `lib/admin/components/table/AdminTable.svelte` | 145 | table, checkbox ×2 (selection) |
| `lib/admin/contestants/components/AccountSummary.svelte` | 158 | raw button ×3, input (email) + hidden ×4, ButtonWithConfirmation, hint text |
| `lib/admin/contestants/components/ContestantHistory.svelte` | 62 | definition list (read-only) |
| `lib/admin/contestants/components/ContestantTable.svelte` | 159 | AdminTable |
| `lib/admin/contestants/components/CopyLinkDialog.svelte` | 174 | Modal, Button ×4, read-only input, live status, error text |
| `lib/admin/contestants/components/EntityFieldsForm.svelte` | 122 | multilingual text inputs, input ×2, hidden, raw button, form alert |
| `lib/admin/contestants/components/InvitationList.svelte` | 151 | raw button ×3, input (email) ×2, hidden ×2, hint |
| `lib/admin/contestants/components/NominationCell.svelte` | 60 | none (text cell) |
| `lib/admin/contestants/components/NominationsPanel.svelte` | 260 | raw button, input, hidden ×6, ButtonWithConfirmation ×2, alerts, empty state |
| `lib/admin/gates/AdminSetPasswordGate.svelte` | 28 | shared gate (dynamic component) |
| `lib/admin/pendingTasks/components/ActionResultReport.svelte` | 96 | result list with error rows |
| `lib/admin/pendingTasks/components/BulkActionBar.svelte` | 163 | Modal, Button ×4, textarea, live count |
| `lib/admin/pendingTasks/components/CreatePartyDialog.svelte` | 267 | Modal, Button ×3, `EntityProfileFields` (multilingual), status/alert |
| `lib/admin/pendingTasks/components/ResolveRequestDialog.svelte` | 249 | Modal, Button ×4, checkbox, select, textarea, error text |
| `lib/admin/pendingTasks/components/RowActions.svelte` | 276 | Modal, Button ×4, ButtonWithConfirmation ×5, select, textarea (row actions) |
| `routes/admin/+layout.svelte` | 75 | Layout shell, shared `Alert` (sign-out failure) |
| `routes/admin/email-sent/+page.svelte` | 37 | shared account screen |
| `routes/admin/forgot-password/+page.svelte` | 33 | shared account screen |
| `routes/admin/login/+page.svelte` | 223 | shared `Input` ×2, `Button` ×4, `ErrorMessage`, `HeadingGroup`, hidden input |
| `routes/admin/password-reset/+page.svelte` | 35 | shared account screen |
| `R/+layout.svelte` | 57 | `ErrorMessage`, `Loading` |
| `R/+page.svelte` (Admin front page, v2.20-owned) | 46 | `Button` ×5 (front-page links: `:20,26,32,34,40`; `:32` has the "Jobs Monitoring" literal) |
| `R/argument-condensation/+layout.svelte` | 69 | `ErrorMessage`, `Loading` |
| `R/argument-condensation/+page.svelte` | 233 | form: select, radio, checkbox ×2, Button, error text |
| `R/contestants/+page.svelte` | 244 | Tabs, search input, select ×4, raw button ×2, raw `btn` link, hidden ×2, pager, empty/no-result, live total, alert |
| `E/+page.svelte` (contestant page) | 317 | raw `btn` links ×2, file input, raw button, hidden ×3, ButtonWithConfirmation, status + alert |
| `R/jobs/+layout.svelte` | 16 | none |
| `R/jobs/+page.svelte` | 102 | ButtonWithConfirmation, card, DaisyUI stats, `alert()` |
| `R/pending-tasks/+page.svelte` | 529 | AdminTable, select ×2, search input, raw button, raw `btn` link, hidden, pager, empty/no-result, status, alert |
| `R/question-info/+layout.svelte` | 69 | `ErrorMessage`, `Loading` |
| `R/question-info/+page.svelte` | 338 | form: select, radio ×2, checkbox ×3, text input ×2, textarea, hidden ×4, DaisyUI alerts ×4, Button |
| `lib/dynamic-components/navigation/admin/AdminNav.svelte` | 60 | shared `Navigation`/`NavGroup`/`NavItem`, `LanguageSelection` |

## Button

Kit target: the shared **`Button`** (`#lib/components/button`) everywhere; a submit button is `<Button type="submit" …>`; a link styled as a button is `<Button href=…>`. No raw `btn` class outside the kit (KIT-03).

Raw `<button class="btn …">` (12, all `type="submit"` in server-action forms):

- `lib/admin/contestants/components/AccountSummary.svelte:108` reveal identifier (`btn-outline btn-sm`)
- `lib/admin/contestants/components/AccountSummary.svelte:128` change address
- `lib/admin/contestants/components/AccountSummary.svelte:135` send sign-in link
- `lib/admin/contestants/components/EntityFieldsForm.svelte:120` save fields (`btn-primary`)
- `lib/admin/contestants/components/InvitationList.svelte:106` replace invitation
- `lib/admin/contestants/components/InvitationList.svelte:114` send invitation link
- `lib/admin/contestants/components/InvitationList.svelte:148` create invitation
- `lib/admin/contestants/components/NominationsPanel.svelte:170` save election symbol
- `R/contestants/+page.svelte:139` search submit (`btn-primary`)
- `R/contestants/+page.svelte:195` apply filters (`btn-primary`)
- `E/+page.svelte:234` upload portrait
- `R/pending-tasks/+page.svelte:472` apply filters (`btn-primary`)

Raw `<a class="btn …">` (4):

- `R/contestants/+page.svelte:198-199` clear filters (`btn-ghost`)
- `E/+page.svelte:162-163` edit nominations in the Contestant App (`btn-outline`)
- `E/+page.svelte:170-171` open in the Contestant App (`btn-primary`)
- `R/pending-tasks/+page.svelte:475` clear filters (`btn-ghost`)

Shared `Button` already used (37 instances; keep): `FeatureJobs:70,112`, `JobDetails:157`, `CopyLinkDialog:114,152,160,167`, `BulkActionBar:95,102,148,156`, `CreatePartyDialog:232,244,258`, `ResolveRequestDialog:201,211,220,228`, `RowActions:114,132,199,208`, `R/+page.svelte:20,26,32,34,40` (front page), `R/argument-condensation/+page.svelte:206`, `R/contestants/+page.svelte:227,234` (pager), `R/pending-tasks/+page.svelte:513,520` (pager), `R/question-info/+page.svelte:310`, `routes/admin/login/+page.svelte:192,201,205,215`. Borderline: `FeatureJobs:76,115` pass `class="btn-sm"` to `Button`; the kit should expose a size prop instead of a raw class.

## Text input

Kit target: **`FormField`** (label, hint, error, `aria-describedby`/`aria-invalid`, required marker) wrapping a native `<input>` styled once inside the kit; for read-only copy fields the same field with `readonly`.

Visible raw text-like and file inputs (12; with the multilingual input at `EntityFieldsForm:57`, the 8 checkboxes, the 3 radios and the 24 hidden inputs they make the `<input` grep's 48):

- `lib/admin/contestants/components/AccountSummary.svelte:117` email, with a hint (`aria-describedby`)
- `lib/admin/contestants/components/CopyLinkDialog.svelte:132` read-only link (`font-mono`, selects on focus)
- `lib/admin/contestants/components/EntityFieldsForm.svelte:92` first name
- `lib/admin/contestants/components/EntityFieldsForm.svelte:104` last name
- `lib/admin/contestants/components/InvitationList.svelte:97` replacement address
- `lib/admin/contestants/components/InvitationList.svelte:137` invitation address, with a hint
- `lib/admin/contestants/components/NominationsPanel.svelte:161` election symbol (inline form)
- `R/contestants/+page.svelte:130` search (`type="search"`)
- `R/pending-tasks/+page.svelte:463` search (`type="search"`)
- `R/question-info/+page.svelte:250` section topics (`class="input"`, no `input-bordered`: a second input style)
- `R/question-info/+page.svelte:282` question context (`class="input"`, likewise)
- `E/+page.svelte:226` portrait file (`file-input file-input-bordered`): kit **`FormField`** with a file input variant
- `routes/admin/login/+page.svelte:157,173` use the shared `Input` (email, password): keep; they are the shared account-screen pattern

Hidden inputs (24, out of the kit's scope: no visual, they carry form-action values): `AccountSummary:107,114,134,143`; `EntityFieldsForm:77`; `InvitationList:93,113`; `NominationsPanel:156,157,187,188,189,236`; `R/contestants/+page.svelte:126,147`; `E/+page.svelte:212,244,245`; `R/pending-tasks/+page.svelte:429`; `R/question-info/+page.svelte:143,144,145,146`; `routes/admin/login/+page.svelte:155`.

The remaining `<input` hits are checkboxes and radios (next sections) and the multilingual inputs (`EntityFieldsForm:57`, see Multilingual input).

## Select

Kit target: one select style. **`FormField`** around a native `<select>` styled once in the kit (KIT-03 "one select style"); the shared `Select` (`#lib/components/select`, a WAI-ARIA combobox in its `autocomplete` mode) where a searchable list is needed.

Raw `<select>` (10), in three styles today:

- `select select-bordered`: `lib/admin/pendingTasks/components/ResolveRequestDialog.svelte:159` (parent party), `lib/admin/pendingTasks/components/RowActions.svelte:176` (merge parent), `R/contestants/+page.svelte:151` (state filter), `:160` (confirmed filter), `:170` (election filter), `:184` (constituency filter), `R/pending-tasks/+page.svelte:445` (kind filter), `:454` (election filter)
- `select w-full` (no border): `R/argument-condensation/+page.svelte:127` (election), `R/question-info/+page.svelte:153` (election)
- shared `Select`: `lib/admin/components/languageFeatures/LanguageSelector.svelte:51` (target language, `autocomplete="off"`)

## Textarea

Kit target: **`FormField`** with a textarea control (counter for `maxlength` optional).

- `lib/admin/pendingTasks/components/BulkActionBar.svelte:136` reason (`textarea textarea-bordered`)
- `lib/admin/pendingTasks/components/ResolveRequestDialog.svelte:181` reason
- `lib/admin/pendingTasks/components/RowActions.svelte:100` reason (inside the `reasonField` snippet)
- `R/question-info/+page.svelte:267` custom instructions (`textarea h-24`, no border: a second style)

## Checkbox and radio

Kit target: a **`CheckboxGroup`/`RadioGroup` inside a `<fieldset>` with `<legend>`** (the shared `RadioGroup` in the input library is the reuse candidate for radios); a single checkbox through **`FormField`**'s checkbox variant. `AdminTable`'s selection checkboxes stay inside `AdminTable`.

- `lib/admin/components/table/AdminTable.svelte:104` select all on page (`indeterminate`), `:125` row select: keep (already the kit's table)
- `lib/admin/pendingTasks/components/ResolveRequestDialog.svelte:135` group members, checked by default
- `R/argument-condensation/+page.svelte:147` question-type radios (in a `<fieldset>` with an sr-only `<legend>`)
- `R/argument-condensation/+page.svelte:172` select all questions, `:190` per question
- `R/question-info/+page.svelte:168,178` all / selected questions radios (no fieldset)
- `R/question-info/+page.svelte:202` per question, `:231` terms, `:235` info sections

Styles: `checkbox` (AdminTable, ResolveRequestDialog) vs `checkbox-primary checkbox` (LLM pages); `radio-primary radio`.

## Dialog

Kit target: **`AdminDialog`** (title, body, footer actions, focus return, Escape) and **`ConfirmDialog`** (consequence text, danger styling, optional type-to-confirm), both composing the shared native-`<dialog>` **`Modal`** so the `dialog[open]` View Transition invariant and `openDialogs.ts` keep working. No hand-assembled dialog (KIT-03); never a non-native dialog.

`Modal` assembled by hand (5):

- `lib/admin/contestants/components/CopyLinkDialog.svelte:121` copy sign-in link, warning first
- `lib/admin/pendingTasks/components/BulkActionBar.svelte:112` bulk action confirmation with reason
- `lib/admin/pendingTasks/components/CreatePartyDialog.svelte:187` create party (form in a dialog)
- `lib/admin/pendingTasks/components/ResolveRequestDialog.svelte:119` resolve request (form in a dialog)
- `lib/admin/pendingTasks/components/RowActions.svelte:166` merge placeholder into a party

`ButtonWithConfirmation` (11; modal or `confirmationType="inline"`): `JobDetails:104` (abort job), `AccountSummary:145`, `NominationsPanel:192` (confirm/unconfirm), `:242` (confirm all), `RowActions:122,139,218,230,251`, `E/+page.svelte:247` (confirm/unconfirm contestant), `R/jobs/+page.svelte:43` (emergency cleanup). Kit: **`ConfirmDialog`**, with `ButtonWithConfirmation`'s inline mode kept for row-level confirms if Phase 241 judges it a distinct pattern.

Browser `alert()` used as error feedback (2): `lib/admin/components/jobs/JobDetails.svelte:65`, `R/jobs/+page.svelte:35`. Kit: **`StatusBanner`** (see Status and alert).

## Table

Kit target: **`AdminTable`** (`lib/admin/components/table/AdminTable.svelte:98`, the only `<table>`), extended in Phase 241 with sorting (`aria-sort`) and pagination.

- `lib/admin/contestants/components/ContestantTable.svelte:150` renders through `AdminTable`
- `R/pending-tasks/+page.svelte:492` renders through `AdminTable`
- Read-only `<dl>` lists that are not tables and stay: `ContestantHistory.svelte`, `NominationsPanel.svelte` rows, `ActionResultReport.svelte` list

## Status and alert

Kit target: **`StatusBanner`** (persistent, `aria-live="polite"`, error/success/info variants with DaisyUI semantic colours) for a form's or page's outcome; **`ErrorSummary`** for a failed submit with several field errors; the shared **`ErrorMessage`** for a failed route load (keep).

`role="status"` / `aria-live` outcome lines (7):

- `lib/admin/contestants/components/CopyLinkDialog.svelte:142` copy outcome
- `lib/admin/pendingTasks/components/BulkActionBar.svelte:92` selected count
- `lib/admin/pendingTasks/components/CreatePartyDialog.svelte:218` create problem (`text-error` in a status)
- `R/contestants/+page.svelte:211` total count
- `E/+page.svelte:188` action outcome (`text-error`/success by state)
- `R/pending-tasks/+page.svelte:409` send outcome
- `R/pending-tasks/+page.svelte:485` total count

`role="alert"`, DaisyUI `alert` and the shared `Alert`/`ErrorMessage` with a role (13; the alert-and-status grep's 16 hits are these plus the three `role="status"` lines above):

- `lib/admin/contestants/components/EntityFieldsForm.svelte:81` save refusal
- `lib/admin/contestants/components/NominationsPanel.svelte:106` action refusal, `:114` load failed
- `lib/admin/pendingTasks/components/CreatePartyDialog.svelte:223` logo upload failed (`text-warning`)
- `R/contestants/+page.svelte:207` load failed
- `E/+page.svelte:193` load failed
- `R/pending-tasks/+page.svelte:481` load failed
- `R/question-info/+page.svelte:192` (`alert alert-error`), `:295,299,303` (`alert alert-warning`, availability notes)
- `routes/admin/+layout.svelte:71` shared `Alert` for a failed sign-out: keep (v2.20's top bar area)
- `routes/admin/login/+page.svelte:185` shared `ErrorMessage` inline: keep

Plain `text-error` lines without a role: `CopyLinkDialog:144`, `ResolveRequestDialog:173`, `RowActions:189`, `ActionResultReport:90`, `R/argument-condensation/+page.svelte:162`, `R/jobs/+page.svelte:74` (a stat colour, not an error). Kit: `StatusBanner` or `FormField` error, by context.

## Tabs

Kit target: the shared **`Tabs`** (`#lib/components/tabs`): keep.

- `R/contestants/+page.svelte:115` candidates / parties tabs (with a labelled tab panel)

Known need: per-locale tabs in the question editor (Phase 246) → shared `Tabs` or **`LocalizedField`** laid out as a list.

## Menu, popover and dropdown

**None in the Admin App today.** The grep for `dropdown|popover|<details|role="menu|combobox|<dialog` over the scope returns nothing. Row actions are a vertical stack of buttons and inline confirms (`lib/admin/pendingTasks/components/RowActions.svelte`), which is accessible as it is. See § bits-ui decision for the known needs.

## Empty state

Kit target: **`EmptyState`** (sentence, optional icon and primary action).

- `lib/admin/contestants/components/NominationsPanel.svelte:118` no nominations
- `R/contestants/+page.svelte:217` no result, `:219` empty list
- `R/pending-tasks/+page.svelte:503` no result, `:505` empty queue

## Pagination

Kit target: **`AdminTable` pagination** (a `Pagination` part the table renders, KIT-02), replacing two hand-rolled pagers.

- `R/contestants/+page.svelte:221-240` `<nav aria-label>` with previous/next `Button`s and "page X of Y"
- `R/pending-tasks/+page.svelte:507-525` the same, duplicated

## Form-error display

Kit target: **`FormField`** error slot (`aria-invalid`, `aria-describedby` to the error) and **`ErrorSummary`** focused on a failed submit.

No field today sets `aria-invalid`. Field-level help is wired with `aria-describedby` at `AccountSummary:124` and `InvitationList:144` only. Errors are reported per form, not per field: `EntityFieldsForm:81`, `NominationsPanel:106`, `CreatePartyDialog:218`, `E/+page.svelte:188`, `CopyLinkDialog:144`. The login page (`routes/admin/login/+page.svelte:127,185`) ties its error to the heading with `aria-describedby`.

## Multilingual input

Kit target: **`LocalizedField`** (one labelled group per field, one input per project locale with `lang`), composing the shared `Input` `text-multilingual`/`textarea-multilingual` variants where their layout fits.

- `lib/admin/contestants/components/EntityFieldsForm.svelte:53-67` per-locale name inputs (`name="{column}.{locale.code}"`, `lang`), the only hand-written multilingual input
- `lib/admin/pendingTasks/components/CreatePartyDialog.svelte` uses `EntityProfileFields` (`#lib/contestant/components/entityProfileFields`), shared with the Contestant App: keep
- `lib/admin/components/languageFeatures/LanguageSelector.svelte` picks one target language (not a multilingual field)

## Loading

Kit target: the shared **`Loading`**: keep. `R/+layout.svelte:52`, `R/argument-condensation/+layout.svelte:64`, `R/question-info/+layout.svelte:64`.

## Badge, card and stats

Kit target: DaisyUI `badge`/`card`/`stats` with semantic colours only (KIT-04); no kit component needed beyond a status badge if Phase 245 shows draft/published state.

- `lib/admin/components/jobs/FeatureJobs.svelte:61` card, `:107` count badge
- `lib/admin/components/jobs/JobDetails.svelte:84` card, `:89-95` status badge (success/error/warning/info)
- `R/jobs/+page.svelte:55` card, `:59-81` stats

## Page shell and navigation

Kit target: `MainContent` (`#layouts/main`) stays the page shell; v2.20 owns `Layout.svelte`/`Header.svelte`. `AdminNav.svelte` uses the shared `Navigation`/`NavGroup`/`NavItem` (`:39,43-48,55`) and `LanguageSelection`: keep. Its two defects are fixed in 240-01 (`:46` jobs label from `adminApp.jobs.title`; no factor-analysis item).

## Reuse candidates (shared, unchanged)

The kit composes these; they stay unchanged because the voter and contestant apps use them (D-03). Counts are import lines over the scope (`grep -hoE "from '#lib/(components|dynamic-components)/[^']+'" $S | sort | uniq -c`).

| Shared component | Imports | The kit composes it into |
|---|---|---|
| `#lib/components/button` (`Button`) | 13 | every kit action; `Pagination` links |
| `#lib/components/buttonWithConfirmation` | 6 | `ConfirmDialog` (or kept for inline row confirms) |
| `#lib/components/modal` (`Modal`, native `<dialog>`) | 5 | `AdminDialog`, `ConfirmDialog` |
| `#lib/components/errorMessage` | 4 | route-load failures (kept as is) |
| `#lib/components/loading` | 3 | route loading (kept) |
| `#lib/dynamic-components/accountScreens` | 3 | the login-flow pages (kept) |
| `#lib/dynamic-components/gates` | 2 | `AdminSetPasswordGate` (kept) |
| `#lib/components/tabs` | 1 | locale or view tabs |
| `#lib/components/select` (WAI combobox mode) | 1 | searchable pickers (category, election) |
| `#lib/components/input` (`Input`, incl. `text-multilingual`, `select-multiple`, `date`, `ranking`) | 1 | `LocalizedField`, multi-selects |
| `#lib/components/headingGroup`, `#lib/components/controller`, `#lib/components/alert` | 1 each | login page; sign-out failure (kept) |
| `#lib/dynamic-components/navigation/admin`, `#lib/dynamic-components/footer` | 1 each | the admin layout (kept) |
| `#lib/contestant/components/entityProfileFields` | 1 (not counted by the grep above, which reads `#lib/components` and `#lib/dynamic-components`) | `CreatePartyDialog` (kept, shared with the Contestant App) |
| `#lib/components/ranking/sortable.svelte.ts` (not imported by admin yet) | 0 | keyboard + pointer reordering for Phase 245 |

## bits-ui decision

**Rule (D-04):** adopt a `bits-ui` primitive only for a control that has no accessible native-HTML, DaisyUI or in-repo form, counting today's ad-hoc implementations and the controls Phases 245–247 clearly need. Dialog and AlertDialog are excluded in every case: `bits-ui`'s dialog is a portalled `div[role=dialog]`, which `viewTransition.ts` (`dialog[open]`) and `openDialogs.ts` (`HTMLDialogElement`) do not see.

| Control | Ad-hoc implementations today | Known need (Phases 245–247) | Accessible form available | Verdict |
|---|---|---|---|---|
| Combobox / searchable picker | 0 (the one searchable list uses the shared `Select`) | category picker, election/constituency picker in the editor and filters | shared `Select` in `autocomplete` mode: WAI-ARIA combobox (arrow keys, Enter, Esc, `aria-activedescendant`, `aria-selected`), with a component test; native `<select>` for short lists | no |
| Multi-select (scope: elections, constituencies, entity types) | 0 | editor scope fields (Phase 246) | checkbox group in a `<fieldset>`; shared `Input` `select-multiple` | no |
| Menu (row actions) | 0 (`RowActions` is a stack of buttons) | question row actions (publish, edit, delete, move) | visible buttons; DaisyUI `dropdown` over `<details>`/`<summary>` or the native `popover` attribute for an overflow list of links/buttons (disclosure pattern, not `role=menu`) | no |
| Popover / hint | 0 | field hints, "locked by answers" explanations | inline hint text with `aria-describedby`; native `popover` | no |
| Dialog / AlertDialog | 5 hand-assembled `Modal`s, 11 `ButtonWithConfirmation` | editor confirms, delete with type-to-confirm | shared native-`<dialog>` `Modal` | **excluded** |
| Tabs | 1 (shared `Tabs`) | locale tabs | shared `Tabs` | no |
| Reorder | 0 | drag and keyboard reorder (Phase 245) | `sortable.svelte.ts` + move-up/down buttons | no |
| Date picker | 0 | none named (question type `date` is an answer type, not an admin control) | native `<input type="date">`, shared `Input` `date` | no |

STACK.md's own threshold for adoption ("three or more ad-hoc popover, menu or combobox implementations") is met by zero. Every known need has an accessible native, DaisyUI or in-repo form, and adopting `bits-ui` would add a required peer (`@internationalized/date`) and four runtime dependencies (`runed`, `svelte-toolbelt`, `@floating-ui/dom`, `tabbable`) for no control that lacks one.

Verdict: none

Consequences: no `bits-ui` dependency, no ESLint `no-restricted-imports` boundary (D-06: designed only if adopted), and KIT-04's library clause stays vacuous until a later phase adopts a library on new evidence; that phase then adds the boundary (`bits-ui` importable only from `lib/admin/components/**`, its `Dialog`/`AlertDialog` banned) with a negative control, and re-runs the measurement below. A row-actions overflow menu, if Phase 245 wants one, is built as a disclosure (`<details>` or `popover`) of buttons, not as an ARIA `menu`; if it ever needs roving focus and type-ahead, `bits-ui` `DropdownMenu` is the one primitive to re-evaluate.

## Measurement

Baseline for Phase 241/248 (D-05: measure only, no limit set).

Build: `yarn build --filter='./packages/*'` then `yarn workspace @openvaa/frontend build`, at commit `8a68b5fa6` (the tree after 240-01; 242's schema work was uncommitted then and does not reach the client bundle), on 2026-12-12. The measurement reads the adapter's output under `apps/frontend/build/`: each server node file (`build/server/nodes/<n>.js`) lists the client files its page loads (`imports`, its full static closure) and its `stylesheets`, and `build/server/manifest.js` lists the start entry's `imports`. That is more robust than `.svelte-kit/output/client/.vite/manifest.json`, which a concurrently started dev server deletes. A voter node is node 0 (root layout, which imports `app.css`), node 1 (root error page) or any node whose route file is under `routes/(voters)/`. Gzip is `zlib` level 9.

| Measure | Files | Raw bytes | Gzip bytes |
|---|---|---|---|
| `app.css` (root layout stylesheets: `0.<hash>.css` 185,877 / 29,968 + `main.<hash>.css` 2,193 / 780) | 2 | 188,070 | 30,748 |
| All client CSS | 4 | 188,578 | 31,080 |
| Voter JS closure (start entry + 21 voter nodes) | 86 | 1,916,663 | 584,551 |
| Admin-only JS (16 admin nodes' imports not in the voter closure) | 37 | 225,840 | 76,917 |
| All client JS | 244 | 2,371,665 | 757,703 |

Largest voter chunks (raw / gzip): `chunks/BDv1PvME.js` 1,177,279 / 321,183; `chunks/CsVQyna0.js` 115,781 / 33,421; `chunks/DXJrJro3.js` 83,452 / 23,393; `chunks/CZGeHxV3.js` 59,625 / 22,491; `chunks/DE_7djRG.js` 46,391 / 16,858 (hashes change per build; compare totals).

Files containing the string `bits-ui`: voter closure 0, all client JS 0, all client CSS 0.

Projected delta: none (verdict none). If a later phase adopts a library, it re-runs this script before and after and records both the voter-closure delta (must be 0, KIT-04) and the `app.css` delta (from any `@source` it adds).

The script (`node measure.mjs apps/frontend` from the repo root, after the build):

```js
// Voter-chunk and app.css baseline from a production build.
// Usage: yarn workspace @openvaa/frontend build && node measure.mjs apps/frontend
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

const root = process.argv[2] ?? 'apps/frontend';
const client = path.join(root, 'build/client');
const serverNodes = path.join(root, 'build/server/nodes');
const list = (src, name) => JSON.parse(src.match(new RegExp(`export const ${name} = (\\[[^\\]]*\\])`))?.[1] ?? '[]');
const size = (f) => {
  const b = fs.readFileSync(path.join(client, f));
  return { raw: b.length, gzip: zlib.gzipSync(b, { level: 9 }).length, text: b.toString('utf8') };
};
const nodes = fs.readdirSync(serverNodes).filter((f) => f.endsWith('.js')).map((f) => {
  const src = fs.readFileSync(path.join(serverNodes, f), 'utf8');
  return { index: Number(f.replace('.js', '')), src, imports: list(src, 'imports'), stylesheets: list(src, 'stylesheets') };
});
// Node 0 is the root layout, node 1 the root error page; every other voter node names a (voters) route file.
const voter = nodes.filter((n) => n.index <= 1 || n.src.includes('(voters)'));
const admin = nodes.filter((n) => n.src.includes('pages/admin/'));
const startImports = JSON.parse(
  fs.readFileSync(path.join(root, 'build/server/manifest.js'), 'utf8').match(/client: \{[^}]*imports:(\[[^\]]*\])/)[1]
);
const sum = (files) => {
  let raw = 0, gzip = 0, bits = 0;
  const rows = [...files].map((f) => { const s = size(f); raw += s.raw; gzip += s.gzip; if (s.text.includes('bits-ui')) bits++; return { f, raw: s.raw, gzip: s.gzip }; });
  rows.sort((a, b) => b.raw - a.raw);
  return { files: rows.length, raw, gzip, bitsUiFiles: bits, largest: rows.slice(0, 5) };
};
const voterJs = new Set([...startImports, ...voter.flatMap((n) => n.imports)]);
const adminOnlyJs = new Set(admin.flatMap((n) => n.imports).filter((f) => !voterJs.has(f)));
const appCss = nodes.find((n) => n.index === 0).stylesheets;
const allCss = fs.readdirSync(path.join(client, '_app/immutable/assets')).filter((f) => f.endsWith('.css')).map((f) => `_app/immutable/assets/${f}`);
const allJs = fs.readdirSync(path.join(client, '_app/immutable'), { recursive: true }).filter((f) => f.endsWith('.js')).map((f) => `_app/immutable/${f}`);
console.log(JSON.stringify({
  nodes: nodes.length, voterNodes: voter.length, adminNodes: admin.length,
  voterJs: sum(voterJs), adminOnlyJs: { ...sum(adminOnlyJs), largest: undefined },
  appCss: sum(appCss), allClientCss: { ...sum(allCss), largest: undefined },
  allClientJs: { ...sum(allJs), largest: undefined }
}, null, 1));
```


## Findings outside the kit

- **Admin front page "Jobs Monitoring" literal.** `R/+page.svelte` still has `<Button … text="Jobs Monitoring" …>` at `:32`. The page is v2.20's (FRONT-04) and D-07 granted only the factor-analysis removal, so the literal is left to its owner: it should read `t('adminApp.jobs.title')`, which now says "Jobs Monitoring" in all seven locales. Recorded in STATE.md's ownership table. E2E fixtures and specs find the admin home by this link's name (`adminLoginPage.fixture.ts:166,268`, `admin-access.spec.ts:94`, `perm-closed-project.spec.ts:155`), so the change must keep the en text.
- **Browser `alert()` for failures** in `JobDetails.svelte:65` and `R/jobs/+page.svelte:35`: not localised UI chrome and not announced consistently; replace with `StatusBanner` in Phase 241.
- **Three select styles, two input styles, two textarea styles** (see the sections above): KIT-03's "one select style".
- **No `aria-invalid` anywhere**: field errors are form-level only.
- **Hard-coded English:** none found in the scope's markup beyond the front-page literal (`grep -nE '>[A-Z][a-z]+( [a-z]+)*<' $S` returns nothing; attribute literals were read file by file).

## Phase 241 checklist

Suggested order (smallest blast radius first; each file's occurrences are listed above):

1. Kit components: `FormField`, `StatusBanner`, `EmptyState`, `AdminDialog`, `ConfirmDialog`, `ErrorSummary`, `LocalizedField`, `AdminTable` sorting + pagination.
2. `R/contestants/+page.svelte` and `R/pending-tasks/+page.svelte`: pagers → `AdminTable` pagination; filters → `FormField` selects; search inputs; empty states; status lines; raw buttons/links.
3. `lib/admin/contestants/components/*`: `AccountSummary`, `InvitationList`, `EntityFieldsForm` (→ `LocalizedField`), `NominationsPanel`, `CopyLinkDialog` (→ `AdminDialog`).
4. `E/+page.svelte`: links → `Button href`, file input, status.
5. `lib/admin/pendingTasks/components/*`: `BulkActionBar`, `CreatePartyDialog`, `ResolveRequestDialog`, `RowActions` (→ `AdminDialog`/`ConfirmDialog`, `FormField`).
6. `R/question-info/+page.svelte`, `R/argument-condensation/+page.svelte`: forms → `FormField`, fieldsets, `StatusBanner` for the DaisyUI alerts.
7. `R/jobs/+page.svelte`, `lib/admin/components/jobs/*`: `alert()` → `StatusBanner`; `Button` size prop.
8. Re-run the greps in § How this was measured; the KIT-03 check reconciles against them.
