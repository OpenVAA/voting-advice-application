# The Admin App's component kit: scope, library decision, baseline

Condensed from the Phase 240 audit
(`.planning/milestones/v2.21-phases/240-admin-component-audit-and-library-decision/240-AUDIT.md`),
which lists every Admin control as `file:line` with its replacement. Read the audit for the
inventory; read this for the decisions that outlive it.

## Kit components (delivered in Phase 241, under `apps/frontend/src/lib/admin/components/`)

Import each from its directory's barrel, as `#lib/admin/components/<directory>/index.ts`.
Every prop is in the component's type file beside it and in its `@component` docstring; the essentials:

| Component | Import | Essential props | Composes / replaces |
|---|---|---|---|
| `FormField` | `apps/frontend/src/lib/admin/components/formField/index.ts` | `type` (`text`, `email`, `url`, `search`, `number`, `select`, `textarea`, `checkbox`, `file`), `label`, `hint`, `error` (sets `aria-invalid`, joins `aria-describedby` after the hint), `required` (marker), `id`, bindable `value` / `checked`, `containerProps`, `children` (a select's options) | native controls styled once with `vaa-control-edge`; replaces the hand-styled `input`/`select`/`textarea` |
| `CheckboxGroup` | `apps/frontend/src/lib/admin/components/formField/index.ts` | `legend`, `options` (`{ value, label, disabled?, testId?, rowTestId? }`), bindable `selected`, `name`, `selectAll` (indeterminate row), `scrollable` (a focusable `role="group"` region capped at `max-h-[50vh]`, named by the legend, select-all row outside it), `hint`, `error`, `onChange` | a `<fieldset>` of native checkboxes |
| `LocalizedField` | `apps/frontend/src/lib/admin/components/localizedField/index.ts` | `label`, `name` (inputs named `{name}.{code}`), `locales` (`{ code, name }`, default first), `values`, `multiline`, `required` (first locale only), `maxlength`, `testIdPrefix` (`{prefix}-{code}`) | a `<fieldset>` of native inputs, each a `FormField` with `lang` set; **not** the shared `Input` multilingual kinds |
| `ErrorSummary` | `apps/frontend/src/lib/admin/components/errorSummary/index.ts` | `errors` (`{ fieldId, message }`), `focusOnMount` | a heading and one link per error that focuses the field; the caller remounts it per failed submit with `{#key}` |
| `AdminDialog` | `apps/frontend/src/lib/admin/components/dialog/index.ts` | `title`, `confirmLabel`, `onConfirm` (a string result is a refusal shown in the dialog), `confirmColor`, `confirmDisabled` + `confirmDisabledReasonId`, `pending`, `error`, `autofocusId`, `boxClass` (the box's width and the like), `children`, `actions`; bindable `openModal`/`closeModal` | the shared native-`<dialog>` `Modal`, never closed by a backdrop click; holds open while pending, restores focus to the opener on close. The box is a column as tall as its content up to the window's limit: the body (`data-testid="admin-dialog-body"`) is `min-h-0` and scrolls, the actions stay outside it and in view. A body child that should give up height before the body scrolls is `min-h-0` with its own overflow (the import preview's rows region) |
| `ConfirmDialog` | `apps/frontend/src/lib/admin/components/dialog/index.ts` | `title` (the question), `confirmLabel` (names the action, never a bare Continue), `destructive` (warning colour, focus on Cancel), `typeToConfirm`, `onConfirm`, `children` (the consequence) | an `AdminDialog`; every dialog confirmation is one. Inline row confirms are the shared `ButtonWithConfirmation`, which confirms only inline |
| `StatusBanner` | `apps/frontend/src/lib/admin/components/statusBanner/index.ts` | `mode` (`live` `role="status"`, `alert`, `static`), `tone` (`info`, `success`, `warning`, `error`), `message`, `children`, `dismissible` (default: on for a `success` or `error` banner whose mode is not `static`), `dismissKey` (what a dismissal hides; default the message, a caller whose identical text recurs passes something new per event, such as the action reply), `onDismiss`, `focusAfterDismiss` (default: the next focusable control in a dialog, else the page's `h1`), `messageId` (the message `span`'s id, for a control's `aria-describedby`) | a `bg-base-200` box with a 4-px start border in the tone's colour (`border-s-4`) and an icon, ending in a Dismiss message button (`type="button"`) when dismissible; replaces scattered `role` lines, ad-hoc `alert`s and the two browser `alert()` calls |
| `AdminPage` | `apps/frontend/src/lib/admin/components/page/index.ts` | `title` (the `h1`, the document and route title), `ingress` snippet (prose at reading width), `heading` snippet (replaces the `h1`, uncapped, for a title with actions), `primaryActions`, `children` | the frame of every protected Admin page: `MainContent` with the content column as wide as the page and only the title and ingress capped |
| `FormActions` | `apps/frontend/src/lib/admin/components/formActions/index.ts` | `submitLabel`, `submitType` (`submit` / `button` + `onSubmit`), `form`, `submitId`, `submitDescribedBy` (an element describing Save in every state), `pending`, `submitDisabled` + `submitDisabledReason` or `submitDisabledReasonId` (one or the other; the sentence shows as a tooltip on hover and keyboard focus), `onDisabledPress`, `cancelLabel`, `cancelHref` (a link) or `onCancel` (a button; neither: no Cancel), `status` (a `FormStatus`: `message`, `tone`, `key`, the last new per save so an identical outcome shows again), `statusLive` (`false` for a remounted form, whose page announces from its own always-mounted live region), `messages` snippet (an error summary, a conflict banner), `sticky` (default `true`), test ids | the save row a form or section ends in: messages above, then Cancel left of the primary Save, sticking to the bottom of the viewport while its container is on screen |
| `EmptyState` | `apps/frontend/src/lib/admin/components/emptyState/index.ts` | `message`, `icon`, `action` snippet | the lists' and panels' empty / no-result paragraphs |
| `AdminTable` | `apps/frontend/src/lib/admin/components/table/index.ts` | `rows`, `rowId`, `columns` (`AdminColumn`: `id`, `header`, `cell`, `rowHeader`, `sticky`, test ids, `cellClass`), `caption`, `regionLabel`, `selection`, `pagination` (`PaginationProps`), `empty` snippet | the one admin table; renders `Pagination` below itself |
| `Pagination` | `apps/frontend/src/lib/admin/components/table/index.ts` | `page` (from 1), `pageCount`, `href(page)` (Previous and Next are links), test ids | a labelled `<nav>` of Previous, "Page X of Y", Next; replaces the two hand-rolled pagers |

`apps/frontend/src/lib/admin/components/jobs` (`FeatureJobs`, `JobDetails`, `WithPolling`) and
`apps/frontend/src/lib/admin/components/languageFeatures` (`LanguageSelector`) live in the same directory but are feature components built on the kit, not part of it.

## Question management components (Phases 245–247)

Feature components built on the kit, checked by the markup guard like pages. Each has a `.type.ts`
beside it with every prop, and a `.svelte.test.ts`. <!-- skill-link-allow: .type.ts --> <!-- skill-link-allow: .svelte.test.ts -->

`apps/frontend/src/lib/admin/questions/components/` (barrel `index.ts`):

| Component | Purpose |
|---|---|
| `QuestionCategorySection` | one category of the question list: header band (name, type, count, status, what it lacks before publishing) and its questions' table; takes a `reorder` object in reorder mode |
| `QuestionStatus` | a question's status cell: whether voters see it, and what a draft lacks (`reasons`), under an `id` the publish action names as its disabled reason |
| `ReorderControls` | Move up / Move down buttons and the drag handle of one category or question (`kind`, `index`, `count`, `zone`, `onmove`, optional `handle` attachment) |
| `QuestionForm` | the question editor's form (`mode: 'new' \| 'edit'`, `question`, `categories`, `counts`, `elections`, `constituencies`, `form`: the `save` action's last `QuestionFormActionResult`) |
| `ChoiceEditor` | a choice question's choice list, a label per locale and, for an ordinal scale, a value; owns the list after mount, `onstructurechange` after add, remove or move |
| `TypeSettings` | the `custom_data` settings of the chosen type, one control per key |
| `SemanticChanges` | the list of changes that alter what stored answers mean, shown in the save confirmation |
| `CategoryForm` | the category editor's form (`mode`, `category`, `answerTotal`, `elections`, `constituencies`, `form`) |
| `ScopeFields` | the scope groups both forms share: elections (hidden inputs while there is one), constituencies and who answers, an `unknownScope` error on the first group shown; bindable selections, `id` base as below |
| `DeleteQuestionBody` | the delete dialog's body: the answer counts the delete removes and Unpublish instead |

`apps/frontend/src/lib/admin/questions/import/components/` (barrel `index.ts`):

| Component | Purpose |
|---|---|
| `ImportDialog` | the import flow in an `AdminDialog`: choose a file, the check, the preview, the result; posts `checkImport` and `commitImport` |
| `ExportDialog` | the export in an `AdminDialog`: XLSX (the default), CSV or JSON; posts `exportQuestions` when it opens |
| `ImportPreview` | the preview region: the file line, the summary, the rows by section, the confirmation of answered questions' changes |
| `ImportSummary` | the preview's summary band, seven counts in a fixed order, zeros included |
| `ImportRow` | one plan row: title, meta line, errors and notices, and its change table (`compact` for an unchanged row without notices) |
| `ImportChangeTable` | the field-level changes of one row, values alone for a create, now and after for an update |

Conventions:

- **Error-summary id base.** `QuestionForm` and `CategoryForm` take one `$props.id()` and build every
  control id from it; `ChoiceEditor` and `TypeSettings` take that base as their `id` prop and derive
  `{id}-choice-{key}-label-{locale}`, `{id}-choice-{key}-value`, `{id}-choice-add` and
  `{id}-setting-{key}`. The form maps each error's `field` (`name`, `choice:<key>:label`,
  `settings:<key>`, …) to its control id, which becomes the `fieldId` of the `ErrorSummary` link, so a
  link focuses the exact control. A new sub-editor takes the same `id` base prop. `ScopeFields` derives
  its group ids with `scopeGroupIds(id)` and the group a scope error links to with `scopeErrorGroup`, both
  in `scopeFields.ts`, which the forms call too.
- **Unsaved work is held through `holdUnsavedNavigation`** (`#lib/components/preventNavigation`), which
  `LeaveDialog` (`apps/frontend/src/lib/admin/components/dialog/index.ts`) calls at init and joins to the
  Leave without saving dialog. The question editor, the category form, the list's reorder mode and the
  Branding page each render one, with `isActive`, `keep` (focuses the unsaved work), an optional
  `onDiscard` for Log out, and the dialog's texts; its exported `follow` leaves without asking. It
  registers the guard Log out reads, so no page writes its own `beforeNavigate` or `beforeunload`. A page
  of several forms, such as Branding, has one guard whose `isActive` compares each save form with what it
  held when it was drawn or last saved.
- **The dialogs post with `postAction` and read replies with `deserialize`.** The questions page passes
  a `postAction(action, fields)` (an `ImportPostAction`) that `fetch`es `?/<action>` with the
  `x-sveltekit-action: true` header and returns `deserialize(await response.text())`, or `null` when
  the request itself failed. The dialogs never call `fetch` or `enhance` themselves, which keeps them
  testable with a stub.
- **XLSX is browser-only.** `apps/frontend/src/lib/admin/questions/import/xlsx.ts` imports
  `read-excel-file/browser` and `write-excel-file/browser` dynamically, so neither reaches the server <!-- skill-link-allow: read-excel-file/browser --> <!-- skill-link-allow: write-excel-file/browser -->
  or the voter closure; the table form itself is `@openvaa/app-shared`'s.

## Rules the kit enforces

- **The markup guard.** `yarn assert:admin-kit-markup` (`scripts/assert-admin-kit-markup.mjs`) runs in
  `yarn lint:check`. In `routes/admin/**`, `lib/admin/**` and `AdminNav.svelte` it refuses `btn` classes,
  raw `<button>`, `<select>`, `<textarea>`, non-hidden `<input>`, `<dialog>`, `<Modal>`-family instances,
  `alert(` calls and non-semantic
  colours (`non-semantic-colour`: Tailwind palette colours, arbitrary colours, hex literals). The seven
  kit directories (`formField`, `localizedField`, `errorSummary`, `dialog`, `statusBanner`,
  `emptyState`, `table`) are its only exemption; the `page`, `formActions`, `jobs` and `languageFeatures` directories are checked like pages.
  A hidden input (the login page's `redirectTo`) passes.
- **Semantic colours only** (`primary`, `error`, `base-*`, …), so v2.20's runtime branding applies.
- **T-shirt spacing** (`xs`, `sm`, `md`, `lg`, `xl`, `touch`). Numeric steps exist but are pixel-named in
  this theme: `p-4` is 4 px, not 16. The one arbitrary value is `CheckboxGroup`'s `max-h-[50vh]` viewport cap.
- **`vaa-control-edge`** on every text-like control: the theme sets `--border: 0px` and the
  `*-bordered` classes are not DaisyUI 5 classes, so without it a control draws no edge.
- **One `main` button per page** (the page's focal action); everything else is the default or a lesser variant.
- **Every protected Admin page renders `AdminPage`.** The content column is full width; prose (the
  title and the `ingress`) keeps a reading width. The Admin shell (`apps/frontend/src/routes/admin/+layout.svelte`) fills
  the window. The entry pages (login, forgot-password, password-reset, email-sent) are not on it.
- **One list of the Admin features.** The navigation menu (`AdminNav.svelte`) and the landing page
  render `ADMIN_FEATURE_PAGES` from `apps/frontend/src/lib/admin/features.ts` (route, title key, icon,
  optional `feature`) through `getOfferedFeaturePages(page.data.disabledFeatures)`; a new Admin page is
  added there once, with the feature keyword it needs, if any.
- **A form or section whose save may be off-screen ends in `FormActions`,** as its last child, with no
  `overflow` ancestor between it and the viewport, or the sticky row cannot stick.
- **Where messages go.** A form's save outcome, its error summary and its refusals sit in the
  `FormActions` message area above Save; the message of a row or page action stays at the top of the
  page. A page of several forms, such as Branding, shows each result at the form it concerns: it passes
  every `FormActions` `statusLive={false}` with its own `status` and announces from one always-mounted live region.
  Success and error messages are dismissible (the `StatusBanner` default); static reasons, such as
  why Save is disabled, are not. Jobs' warning and info messages, `ErrorSummary` itself and the
  sign-out `Alert` are not dismissible.
- **Language names in the UI locale.** Name a locale with `localeName(code, ctx.locale)` or
  `localeNames` from `apps/frontend/src/lib/admin/utils/localeNames.ts` (`Intl.DisplayNames`, with
  the static settings' locale names only as the fallback): an English interface says Finnish,
  not Suomi.
- **`StatusBanner` mounted before its first message**: a `live` banner is rendered unconditionally and only
  its `message` changes, or the first message is not announced.
- **`AdminDialog` restores focus** to the element that opened it; **a `destructive` `ConfirmDialog` opens on Cancel**.
- **The `admin-a11y-scan` E2E project** scans the eleven protected pages (home, contestant list, a
  contestant's page, Pending tasks, Support, question list, a question's editor, jobs, question info, argument
  condensation, branding) light and dark, 22 scans, then opens the same eleven in each non-English locale and checks
  them with `expectNoEnglishLeak` from `tests/tests/utils/englishLeakScan.ts`, one test per locale (two
  with the upstream settings), 24 tests in all;
  `scripts/assert-a11y-scan-wiring.mjs` refuses a config that drops it. A new Admin page joins it with
  one `declareLightAndDarkScans` entry and one `LOCALE_PAGES` entry in
  `tests/tests/specs/admin/admin-a11y-scan.spec.ts`.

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

## Measured after Phase 241 (production build at `db3edc892`, 2026-12-13)

| Measure | Pre-phase tree (`7b4c9acbc`) raw / gzip | After Phase 241 raw / gzip | Delta |
|---|---|---|---|
| `app.css` (root layout stylesheets) | 188,070 / 30,748 | 187,352 / 30,704 | −718 / −44 |
| Voter JS closure (86 files) | 1,914,660 / 583,667 | 1,919,245 / 584,749 | +4,585 / +1,082 |
| Admin-only JS (37 files) | 225,840 / 76,926 | 237,046 / 80,804 | +11,206 / +3,878 |

The voter-closure delta is the message catalogue (+4,344: `t()` imports every message, admin ones
included) and the shared Svelte runtime chunk (+314: the customizable-`<select>` support that
`FormField`'s `select` type compiles to); no voter file holds a kit class string. The pre-phase tree
differs from the 240 baseline above through other phases' non-admin changes. The measurement, its
three builds and the attribution of every CSS selector added and removed are in
`.planning/milestones/v2.21-phases/241-admin-kit-and-existing-pages-migrated/evidence/241-09-bundle.md`,
and its two scripts beside it in `scripts/` (`measure.mjs`, `bundle-compare.mjs`).

No client file contains `bits-ui`, before or after Phase 241. The script and the method are in the
audit's § Measurement; re-run it after any change that could reach the voter closure or `app.css`.

## Rules that follow

- Kit components live in `lib/admin/components/**`, never in `lib/components/**`, so nothing admin-only
  reaches a voter chunk.
- DaisyUI semantic colours only (`primary`, `error`, `base-*`, …), so v2.20's runtime branding applies.
- Every string comes from `t()` in the seven locales, in a namespaced `adminApp.*` file, never
  `adminApp.common.json`. The kit components' own strings are in `adminApp.components.json`, keyed by
  component, as the shared components' are in `components.json`.
- Read `ctx.X`, never destructure a reactive accessor (`context-reactivity.md`).
- Shared files owned by v2.20 (Admin front page, `Header.svelte`, `Layout.svelte`,
  `adminApp.common.json`) are listed with their owner in `.planning/workstreams/admin-content/STATE.md`
  § v2.20 ownership.
