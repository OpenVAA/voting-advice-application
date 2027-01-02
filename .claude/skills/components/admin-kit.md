# The Admin App's component kit: scope, library decision, baseline

Condensed from the Phase 240 audit
(`.planning/milestones/v2.21-phases/240-admin-component-audit-and-library-decision/240-AUDIT.md`),
which lists every Admin control as `file:line` with its replacement. Read the audit for the
inventory; read this for the decisions that outlive it.

## Kit components (under `apps/frontend/src/lib/admin/components/`)

Import each from its directory's barrel, as `#lib/admin/components/<directory>/index.ts`.
Every prop is in the component's type file beside it and in its `@component` docstring; the essentials:

| Component | Import | Essential props | Composes / replaces |
|---|---|---|---|
| `FormField` | `apps/frontend/src/lib/admin/components/formField/index.ts` | `type` (`text`, `email`, `url`, `search`, `number`, `select`, `textarea`, `checkbox`, `file`), `label`, `hint`, `error` (sets `aria-invalid`, joins `aria-describedby` after the hint), `invalid` (for an error shown elsewhere), `required` (marker), `suffix` (a greyed fixed ending of a text control), `id`, bindable `value` / `checked`, `labelClass` (`sr-only` hides the label), `containerProps`, `children` (a select's options) | native controls with the look of the shared `Input`: label above, filled field |
| `SubdomainField` | `apps/frontend/src/lib/admin/components/subdomainField/index.ts` | `zone`, `checkAction` (a page action that answers `{ availability }`), `checkFields`, `suggestFrom`, bindable `value`, `error` | a project's subdomain: greyed zone, a suggestion from the name and a live check |
| `SuspendedNotice` | `apps/frontend/src/lib/admin/components/suspendedNotice/index.ts` | the attributes of a `<div>` | the static warning shown while the open project is suspended (`page.data.projectStatus`) |
| `CheckboxGroup` | `apps/frontend/src/lib/admin/components/formField/index.ts` | `legend`, `options` (`{ value, label, disabled?, testId?, rowTestId? }`), bindable `selected`, `name`, `selectAll` (indeterminate row), `scrollable` (a focusable `role="group"` region capped at `max-h-[50vh]`, named by the legend, select-all row outside it), `hint`, `error`, `aria-describedby` (joined after them), `onChange` | a `<fieldset>` of native checkboxes |
| `LocalizedField` | `apps/frontend/src/lib/admin/components/localizedField/index.ts` | `label`, `name` (inputs named `{name}.{code}`), `locales` (`{ code, name }`, default first), `values`, `onChange` (all the texts on every input), `multiline`, `required` (first locale only), `translationsExpected` (shows every translation at first; otherwise a button shows them; default `required`), `maxlength`, `hint`, `error`, `id` (inputs are `{id}-{code}`), `testIdPrefix` (`{prefix}-{code}`) | a `<fieldset>` of `JoinedTexts` with `lang` set; **not** the shared `Input` multilingual kinds |
| `ErrorSummary` | `apps/frontend/src/lib/admin/components/errorSummary/index.ts` | `errors` (`{ fieldId, message }`, in the form's order; none renders nothing), `focusOnMount` (default `true`), `id` | one line of the save bar: the only error, or their count and a button that unfolds them, each a link that focuses its field; the caller remounts it per failed submit with `{#key}` |
| `AdminDialog` | `apps/frontend/src/lib/admin/components/dialog/index.ts` | `title`, `confirmLabel`, `onConfirm` (a string result is a refusal shown in the dialog, `false` keeps it open without one), `confirmColor`, `confirmDisabled` + `confirmDisabledReasonId`, `pending`, `error`, `autofocusId`, `boxClass` (the box's width and the like), `children`, `actions`; bindable `openModal`/`closeModal` | the shared native-`<dialog>` `Modal`, never closed by a backdrop click; holds open while pending, restores focus to the opener on close. The box is a column as tall as its content up to the window's limit: the body (`data-testid="admin-dialog-body"`) is `min-h-0` and scrolls, the actions stay outside it and in view. A body child that should give up height before the body scrolls is `min-h-0` with its own overflow (the import preview's rows region) |
| `ConfirmDialog` | `apps/frontend/src/lib/admin/components/dialog/index.ts` | `title` (the question), `confirmLabel` (names the action, never a bare Continue), `destructive` (warning colour, focus on Cancel), `typeToConfirm`, `onConfirm`, `children` (the consequence) | an `AdminDialog`; every dialog confirmation is one. Inline row confirms are the shared `ButtonWithConfirmation`, which confirms only inline |
| `StatusBanner` | `apps/frontend/src/lib/admin/components/statusBanner/index.ts` | `mode` (`live` `role="status"`, `alert`, `static`), `tone` (`info`, `success`, `warning`, `error`), `message`, `children`, `dismissible` (default: on for a `success` or `error` banner whose mode is not `static`), `dismissKey` (what a dismissal hides; default the message, a caller whose identical text recurs passes something new per event, such as the action reply), `onDismiss`, `focusAfterDismiss` (default: the next focusable control in a dialog, else the page's `h1`), `messageId` (the message `span`'s id, for a control's `aria-describedby`) | a `bg-base-200` box with a 4-px start border in the tone's colour (`border-s-4`) and an icon, ending in a Dismiss message button (`type="button"`) when dismissible; replaces scattered `role` lines, ad-hoc `alert`s and the two browser `alert()` calls |
| `FormActions` | `apps/frontend/src/lib/admin/components/formActions/index.ts` | `submitLabel`, `submitType` (`submit` / `button` + `onSubmit`), `form`, `submitId`, `submitDescribedBy`, `dirty` (whether there is something to save: the bar shows only while there is, or while it has something to say), `keepShown` (the bar stays in view with nothing to save, for a form that cannot tell), `pending`, `submitDisabled` + `submitDisabledReason` or `submitDisabledReasonId` (one or the other), `onDisabledPress`, `cancelLabel`, `cancelHref` (a link) or `onCancel` (a button; neither: no Cancel), `errors` + `errorsKey` (folded behind their count), `status` (`message`, `tone`), `statusLive` (`false` for a remounted form, whose page announces from its own live region), `messages` snippet (a conflict; pass `undefined` while there is none, since it keeps the bar shown), `sticky` (default `true`), test ids | the save bar of a form or section, over the page's width at the bottom of the window: what is unsaved, wrong or saved, then Cancel and the primary Save |
| `EmptyState` | `apps/frontend/src/lib/admin/components/emptyState/index.ts` | `message`, `icon`, `action` snippet | the lists' and panels' empty / no-result paragraphs |
| `AdminPage` | `apps/frontend/src/lib/admin/components/page/index.ts` | `title`, `back`, `ingress`, `actions` snippet (the main ones), `secondaryActions` (`PageAction`: icon buttons, with their text when `showLabel`, a “…” menu on a phone), `children` | every protected page: see the width rule below |
| `ActionMenu` | `apps/frontend/src/lib/admin/components/actionMenu/index.ts` | `label`, `items` (`ActionItem`: `label`, `icon`, `href` or `onSelect`, `disabled` + `disabledReason`, `danger`, `separated`, `testId`), `showLabel` | the “…” menu; closes and returns focus before it runs `onSelect` |
| `PartTabs` | `apps/frontend/src/lib/admin/components/partTabs/index.ts` | `tabs` (`PartTab`: `id`, `label`, `content`, `mark`), `label`, `testIdPrefix` (`{prefix}-panel-{id}`) | the parts of a long page or form behind tabs, one shown and the others hidden in the document; the part shown is in the address as `?part=` |
| `IconText` | `apps/frontend/src/lib/admin/components/iconText/index.ts` | `icon`, `text`, `description`, `mode` (`auto`, `icon`, `full`), `tone` | a status in a cell: an icon whose text shows where the table has room |
| `OptionList` | `apps/frontend/src/lib/admin/components/optionList/index.ts` | `options` (`id`, `label`, `description`), `disabled`, `onChoose`, `itemTestId` | a list in a dialog of which one is chosen by pressing it |
| `JoinedTexts` | `apps/frontend/src/lib/admin/components/localizedField/index.ts` | `id`, `name`, `locales`, `values`, `shown`, `hasHeaderRow`, `onInput`, `onKeydown`, `onPaste` | one text per language in joined fields, side by side where they fit; what `LocalizedField` and the choices table are made of |
| `AdminTable` | `apps/frontend/src/lib/admin/components/table/index.ts` | `rows`, `rowId`, `rowName`, `columns` (`AdminColumn`: `id`, `header`, `cell`, `rowHeader`, `sortable`, `sortAs`, `filter`, `numeric`, `hideBelow`, `optional`, test ids, `cellClass`), `caption`, `regionLabel`, `selection`, `sort`, `filters`, `actions` (the row's “…” menu), `groups`, `drag`, `columnsKey` (the user's choice of columns is kept under it), `pagination`, `empty` snippet | the one admin table: sorting and filters in the headers' menus, a menu per row, rows in groups that fold, dragging. The header's checkbox takes the rows in view, so a folded group's rows are left out. Give every column but the name and the most telling one a `hideBelow`, or a phone scrolls sideways |
| `Pagination` | `apps/frontend/src/lib/admin/components/table/index.ts` | `page` (from 1), `pageCount`, `href(page)` (Previous and Next are links), `navTestId`, `previousTestId`, `nextTestId` | a labelled `<nav>` of Previous, "Page X of Y", Next |
| `Picker` | `apps/frontend/src/lib/admin/components/picker/index.ts` | `label`, `options` (`{ value, label, description?, disabled? }`; thousands are fine), `type` (`single` / `multiple`), bindable `value`, `name`, `hint`, `error`, `aria-describedby` (joined after them), `required`, `onChange`; `sortedOptions(options, locale)` sorts them by label | `bits-ui` Combobox; a searchable choice of one or several |
| `ImageField` | `apps/frontend/src/lib/admin/components/imageField/index.ts` | `label`, `name`, `url` (the stored image), `hint`, `error`, `onChange` | the shared `Input` image kind in a posted form, with Remove; a removed stored image posts `<name>.remove` |
| `ColorField` | `apps/frontend/src/lib/admin/components/colorField/index.ts` | `label`, `name`, `value` (`normal`, `dark`), `error`, `darkError` | two shared `Input` colours, posted as `<name>.normal` and `<name>.dark` |
| `VisibilityNote` | `apps/frontend/src/lib/admin/components/visibilityNote/index.ts` | `name`, `visibility` (`writer.getVoterVisibility`), `confirmed`, `prospective` | whether voters see an entity and every reason why not |
| `DateField` | `apps/frontend/src/lib/admin/components/dateField/index.ts` | `label`, bindable `value` (`YYYY-MM-DD` or empty), `name`, `min`, `max`, `hint`, `error`, `required` | `bits-ui` DatePicker, in the interface's locale |
| `FilterBar` | `apps/frontend/src/lib/admin/components/filterBar/index.ts` | `fields` (`search`, or `select` with options or a function of the values chosen, `multiple`), `kept`, `href(params)`, `count`, `inColumns`, `replacement`, `testIdPrefix` | the count, then the search at the end of the row, and the filters that no column header offers behind one button with a badge of how many are in use |
| `SelectionBar`, `createRowSelection` | `apps/frontend/src/lib/admin/components/selection/index.ts` | `label`, `count` (the sentence), `onClear` (the button that clears; none without it), `testId` (also `-count`, `-clear`), `children`; `rows`, `ids`, `table` (the `selection` of the table), `clear` | the actions on the selected rows |
| `CollectionList` | `apps/frontend/src/lib/admin/components/collectionList/index.ts` | `testIdPrefix`, `filters`, `rows`, `total`, `columns`, `actions`, `groups`, `drag`, `loadError`, `emptyText`, `noResultsText`, `pagination`, `sort`, `selection`, `bulk`, `emptyAction` | the shell of every list page: `FilterBar`, the total, `AdminTable` (`sort` comes from `sortKey` of `defineListQuery`), the bulk actions in place of the filter bar while rows are selected, and what to say when it is empty, narrowed to nothing, past its last page or unread |
| `EditorForm` | `apps/frontend/src/lib/admin/components/editorForm/index.ts` | `testIdPrefix`, `submitLabel`, `cancelHref`, `version`, `conflict`, `editsOnly` (the form posts only what was edited, and the conflict message says so), `edits` (what the editor holds outside its fields; a change of it counts as unsaved), `errors`, `refusal`, `reply`, `status`, `check`, `children` | the shell of every editor: `expectedVersion`, unsaved-changes guard, conflict and Reload, error summary, refusal, `FormActions`; `leave(href)` goes on without asking, as after a delete |
| `Toggle` | `apps/frontend/src/lib/admin/components/toggle/index.ts` | `label`, `info`, bindable `checked`, `confirmOff` (`{ title, body, action }`, asked before it is turned off), `name`, `disabled`, `onShadedBg`, `onChange` | a yes-or-no setting as a switch: the shared boolean `Input` with a `ConfirmDialog` |
| `LanguagesField` | `apps/frontend/src/lib/admin/components/languagesField/index.ts` | `label`, `info`, `pool` (`{ code, name }`), bindable `locales` and `defaultLocale`, `error`, `id`, `testId` | a project's languages, added from a searchable list, with a Default radio on each when there are several |
| `Waiting` | `apps/frontend/src/lib/admin/components/table/index.ts` | `waiting`, `children` | an area that waits for its data, such as a table: its content stays, faded, and the sign comes only after a moment |
| `FoldSection` | `apps/frontend/src/lib/admin/components/foldSection/index.ts` | `title`, `summary` (while folded), `open`, `onToggle`, `headingId` (the button's id), `lead` and `marks` snippets (phrasing content), `children` (rendered only while open), `testId` | a bordered section around the shared `Expander` (`headingLevel={2}`, `expanded` bound to the caller's state), whose heading is the button that folds it |

`apps/frontend/src/lib/admin/components/jobs` (`FeatureJobs`, `JobDetails`, `WithPolling`) and
`apps/frontend/src/lib/admin/components/languageFeatures` (`LanguageSelector`) live in the same directory but are feature components built on the kit, not part of it.
`apps/frontend/src/lib/admin/components/popup` holds what the popups share: where they are rendered and placed, Escape and their look.
A field that is not a `FormField` takes its hint, error and required marker from `FieldMessages` and `RequiredMark` of `formField`.

A list page declares its address with `defineListQuery` (`apps/frontend/src/lib/admin/utils/listQuery.ts`):
one `choiceKey`, `flagKey`, `uuidKey`, `searchKey` or `pageKey` per parameter gives the parser, the
serializer and the link builder. The server load, `FilterBar.href` and the pagination share it.

## Question management components (Phases 245–247)

Feature components built on the kit, checked by the markup guard like pages. Each has a `.type.ts`
beside it with every prop, and a `.svelte.test.ts`. <!-- skill-link-allow: .type.ts --> <!-- skill-link-allow: .svelte.test.ts -->

`apps/frontend/src/lib/admin/questions/components/` (barrel `index.ts`):

| Component | Purpose |
|---|---|
| `QuestionBulkActions` | the bar for the selected questions: publish, unpublish, move, delete |
| `MoveQuestionsDialog` | where to move one or several questions: a stored category but the one they are all in, or a new one |
| `DeleteQuestionsDialog` | the delete of one or several questions |
| `QuestionForm` | the question editor's form (`mode: 'new' \| 'edit'`, `question`, `categories`, `counts`, `elections`, `constituencies`, `form`: the last reply of the save) |
| `ChoiceEditor` | a choice question's choices as a table, a label per language and, on an ordinal scale, a value; numbers the values itself unless they are set by hand, warns of uneven ones, takes ready-made or another question's choices and pasted lists, and locks a scale that other questions share until the admin says which questions the change is for |
| `SharedChoicesDialog`, `OtherChoicesDialog` | that question, and the choices of the project's other scales |
| `TypeSettings` | the `custom_data` settings of the chosen type, one control per key |
| `SemanticChanges` | the list of changes that alter what stored answers mean, and of reworded texts, shown in the save confirmation |
| `CategoryForm` | the category editor's form (`mode`, `category`, `answerTotal`, `elections`, `constituencies`, `form`) |
| `ScopeFields` | the scope filters both forms share, each a `Picker`: elections (hidden inputs while there is one), constituencies and who answers, an `unknownScope` error on the first filter shown; bindable selections, `id` base as below |
| `DeleteQuestionBody` | the delete dialog's body: the answer counts the delete removes and Unpublish instead |

`apps/frontend/src/lib/admin/collections/import/components/` (barrel `index.ts`) holds the import and export of any
collection. Each dialog takes a `description` (`TransferDescription`: the format, the planner, the
texts), and `lib/admin/questions/import/` binds the questions' own (`QUESTION_TRANSFER`) in thin `ImportDialog` and
`ExportDialog` wrappers that also send the analytics events:

| Component | Purpose |
|---|---|
| `ImportDialog` | the import flow in an `AdminDialog`: choose a file, the check, the preview, the result; sends the Commands `checkImport` and `commitImport` |
| `ExportDialog` | the export in an `AdminDialog`: XLSX (the default), CSV or JSON, or a workbook or JSON; sends the Command `exportRows` when it opens |
| `ImportPreview` | the preview region: the file line, the summary, the rows by section, the confirmation of answered questions' changes |
| `ImportSummary` | the preview's summary band, seven counts in a fixed order, zeros included |
| `ImportRow` | one plan row: title, meta line, errors and notices, and its change table (`compact` for an unchanged row without notices) |
| `ImportChangeTable` | the field-level changes of one row, values alone for a create, now and after for an update |
| `ImportCodes` | the registration codes an import made, downloaded at once and again on request |

### A described collection

`apps/frontend/src/lib/admin/collections/` makes the pages of a collection from one description. To add one, describe it;
write page code only for what is particular to it.

1. Its interchange collection and format in `@openvaa/app-shared` (`defineInterchangeCollection`, `defineInterchangeFormat`)
   say what each field holds, whether it can be empty and what it refers to.
2. `defineAdminCollection({ format, name, testId, permission, texts, fields, columns, editor })` adds the words, the list's
   columns and the editor's fields. It throws at load for a field without a control, a cell or words for a choice. The
   collection's name is its table; a referenced collection must have a localized `name`.
3. `defineCollectionTransfer({ format, collections, fileSlug, rules, texts })` makes the `TransferDescription` of the dialogs
   with the generic words of `adminApp.collections.transfer`. `rules` are the planner's `ImportRules`;
   `rules.linkKeys` names the reference lists that are links, which the preview keeps when a file leaves them out and
   offers to remove. `exportOptions` are checkboxes of the export, `workbook` replaces the single table with a workbook of a sheet per
   collection (`projectWorkbook.ts`), read by `parseImportSheets`, and `limits` sets how large a file may be.
   `RowDetails` is a component for what a row shows besides its changes; `QuestionImportRowDetails` is the example.
   A transfer whose rows need more than their tables gives `TRANSFERS` a `StoredReader`; see `QUESTION_TRANSFER`
   with `questionReader`, `ENTITY_TRANSFER` with `entityReader`, and `PROJECT_TRANSFER` with `projectReader`, which joins the rules of the other transfers.
   A page that is not a `CollectionPage` mounts `CollectionTransferDialogs` and has Export and Import among its secondary actions with
   `transferTools`, or mounts `CollectionTransferActions`, the same dialogs with two buttons of their own.
   The dialogs send `adminRows_exported` and `adminRows_imported` with the `fileSlug` as `transfer`, and the pages of step 4 send
   `adminRow_saved` with the collection's name, so page code sends neither. A new transfer or collection is first added to
   those events' enums in `lib/analytics/events.schema.ts`; without it the code does not typecheck.
   `apps/docs/static/agents/openvaa-project.instructions.md` restates the project import's rules for AI agents, and no test
   compares the rules. Change it with them; after a change to a format's fields, also run
   `yarn workspace @openvaa/docs generate:project-schema`.
4. The routes render `CollectionPage` and `CollectionEditor` (`collections/components/index.ts`). Each `+page.server.ts`
   exports the `load` of `collectionListLoad`, `collectionNewLoad` or `collectionRowLoad`
   (`#lib/server/admin/collectionRoutes.ts`). The row page's route parameter is `id` unless `collectionRowLoad` is given
   another, and a route that serves several collections gives a function from its parameters to the collection.
   Add the routes to `pageviewRoutes.ts`.
   The writes are the Commands `createRow`, `saveRow`, `previewRowDeletion` and `deleteRow`: add the table to
   `COLLECTION_NAMES` (`lib/commands/admin/collections.ts`) and the description to `COLLECTIONS` (`collections.ts`). A new
   transfer goes into `TRANSFER_NAMES` (`lib/commands/admin/transfers.ts`), and into `TRANSFERS` of its handlers with the
   writer's method that commits an import. The handlers call `collectionPages.ts` and `transferPages.ts` of `#lib/server/admin/`.
5. The page gets an entry in `ADMIN_FEATURE_PAGES` with the same permission.

The list reads every row and searches, sorts and pages them on the server, so it suits collections of up to some thousands.

- A check across fields is the interchange collection's `issues`; the field's `misfit` words it in the editor.
- `texts.deletion` words the counts of a delete, which is always previewed and made only as shown. The writer sends every
  write to the electoral structure's functions or the entities' (`supabaseCollectionAdminWriter.ts`); a collection of
  another kind needs its own.
- `nameFields` names a row that has no one name column. A `derived` field is shown and never written, such as an alliance's
  members (`supabaseEntityAdminWriter.ts` reads them).
- `entity` adds the image, the answers to information questions and the visibility note to the editor of a stored row.
  `readEntityForm` of `lib/admin/collections/entityForm.ts` reads them from the form, for the Commands `createContestant`, `createRow` and `saveRow`.
- `lib/admin/structure/structure.ts` and `lib/admin/entities/entities.ts` are the real examples.

Not covered yet: row selection, and filters besides the search. The contestant list has both; its bulk actions
(`lib/admin/contestants/components/ContestantBulkActions.svelte`) are the example of a `bulk` snippet with `createRowSelection`.

### Settings

`apps/frontend/src/lib/admin/settings/settingsFields.ts` describes every stored setting: its path, type (which decides the control), words, options and group; `appField` writes one whose label is named by its path.
A new setting needs a field there (the test names any that lacks one), its words in `adminApp.settings.json`, and a rule in
`settingsAdvice.ts` if it can contradict something (`settingWarnings`) or takes something from the public (`settingEffects`).
`SettingControl` draws a field by its type, `SettingsForm` the form of a group; the server side is `lib/server/admin/settingsPages.ts`.
A settings or text form posts only what the admin edited (`editedValues`, per language for a text), so a save over a newer version leaves
what somebody else changed alone. Never post a whole group.

### Project setup and getting started

`lib/admin/setup/projectSetup.ts` holds the setup's rules for the browser and the server: the three steps (`SETUP_STEPS`), `setupErrors`, the project-file document the answers make (`setupDocument`, partial while the arrangement is unanswered), `savedSteps`, and `stepAnswers` / `adoptStep` / `isStepChanged` for saving one step at a time.
`lib/admin/setup/gettingStarted.ts` holds the list's steps and which are done (`gettingStartedSteps`), and `HAND_MARKED_STEPS`, the ones marked by hand (`projects.getting_started_done`).
`lib/server/admin/projectSetup.ts` reads and writes (`loadGettingStarted`, `setupPending`, `saveSetupStep`, `markGettingStartedStep`). A new question needs a member of `SetupAnswersSchema`, its errors, its place in a step component and its way back in `initialAnswers`.
The page is `GettingStarted.svelte` (cards are the kit's `FoldSection`, one `SetupStepForm` per setup step). That the languages were chosen is the mark `languages`, because a project that offers every language stores no list.
Who answers the questions is a step of its own, outside `SETUP_STEPS` and `setupPending`: its rules are `lib/admin/setup/registration.ts`, its form `RegistrationStep.svelte`, its write `saveRegistrationStep`, and the mark `registration` says it is saved (`SAVE_MARKED_STEPS`). Choosing somebody never opens a closed Contestant App.
Rows made by the setup are known by their external ids alone (`isSetupOnly`): never change those ids.

### Your settings and the project chooser

`lib/dynamic-components/userSettings/UserSettings.svelte` is the user's own settings for both apps: the address, the mail language, the password (with the second factor asked first when the page's data says so) and the deletion of the account. An app passes its texts, the writing functions of its context and, through the `sections` snippet, what only it has. The Admin App's page, `/your-settings`, adds `lib/admin/account/components/SecondFactorSettings.svelte` there; the Contestant App's adds its pending-address panel through `emailExtra`. A change to signing in is made in the shared component, never in one app's page.
`lib/admin/account/components/ProjectChooser.svelte` is the menu's chooser for a caller with more than one project, drawn from `page.data.projectChoices` unless a downstream registers its own `ProjectSelection`. Its links reload the document, because the target project's locales may differ.

### Texts

`lib/admin/texts/` holds what the form, the import and the server share about rewording the apps' texts: `textRules.ts` (what makes a text
unusable; a new rule needs its sentence in `TEXT_PROBLEM_LABELS` and `adminApp.texts.json`), `storedTexts.ts` (what a save writes),
`textQuery.ts` and `textTransfer.ts`. The server side is `lib/server/admin/textPages.ts`, the only importer of
`virtual:openvaa/text-catalog`; unit tests get the stand-in `lib/testing/__mocks__/text-catalog.ts`. Never pass the catalogue to a page.

### Nominations of an entity

`EntityNominations` (`lib/admin/nominations/components/index.ts`; `data`, `collection`, `row`) is the panel of any entity's
nominations, with the dialog that adds and edits one; `NominationFields` is the form inside it, used by the page that creates a contestant as well. The server side is
`lib/server/admin/nominations.ts` (the choices, the save and the delete), and `entityRoutes.ts` adds it to the row page of a
described entity collection. `nominationDraft.ts` holds the draft, its rules under the nomination shape and what is sent.
`collections/fixtures/sampleCollection.ts` is a whole example, used by the tests.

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
  Leave without saving dialog. The question editor, the category form and the
  Branding page each render one, with `isActive`, `keep` (focuses the unsaved work), an optional
  `onDiscard` for Log out, and the dialog's texts; its exported `follow` leaves without asking. It
  registers the guard Log out reads, so no page writes its own `beforeNavigate` or `beforeunload`. A page
  of several forms, such as Branding, has one guard whose `isActive` compares each save form with what it
  held when it was drawn or last saved.
- **Every write is a Command.** A page or component calls `commands.<name>(payload)` of `getAdminContext()`
  (`commands` is a stable reference), or sends a form with `use:commandForm={{ run, submit }}`, whose `run` calls one; such a
  form has `method="POST"`, so that one sent before the page is ready puts nothing in the address. The result never rejects:
  read `type` first. In a test, `fakeAdminCommands` of `#lib/testing/fakeCommands.testUtils.ts` stands in for the callers.
  A new Command needs a definition in `lib/commands/admin/` and a handler of the same name in `lib/server/commands/admin/`,
  and its rule in the database, not in the handler; `lib/_guards/admin-commands-guard.test.ts` holds this.
- **XLSX is browser-only.** `apps/frontend/src/lib/admin/collections/import/xlsx.ts` imports
  `read-excel-file/browser` and `write-excel-file/browser` dynamically, so neither reaches the server <!-- skill-link-allow: read-excel-file/browser --> <!-- skill-link-allow: write-excel-file/browser -->
  or the voter closure; the table form itself is `@openvaa/app-shared`'s.

## Rules the kit enforces

- **The markup guard.** `yarn assert:admin-kit-markup` (`scripts/assert-admin-kit-markup.mjs`) runs in
  `yarn lint:check`. In `routes/admin/**`, `lib/admin/**` and `AdminNav.svelte` it refuses `btn` classes,
  raw `<button>`, `<select>`, `<textarea>`, non-hidden `<input>`, `<dialog>`, `<Modal>`-family instances,
  `alert(` calls and non-semantic
  colours (`non-semantic-colour`: Tailwind palette colours, arbitrary colours, hex literals). The
  directories named in its `KIT_DIRS` are its only exemption; the other kit directories are checked like pages.
  A hidden input (the login page's `redirectTo`) passes.
- **Semantic colours only** (`primary`, `error`, `base-*`, …), so v2.20's runtime branding applies.
- **T-shirt spacing** (`xs`, `sm`, `md`, `lg`, `xl`, `touch`). Numeric steps exist but are pixel-named in
  this theme: `p-4` is 4 px, not 16. The one arbitrary value is `CheckboxGroup`'s `max-h-[50vh]` viewport cap.
- **`vaa-control-edge`** on every text-like control: the theme sets `--border: 0px` and the
  `*-bordered` classes are not DaisyUI 5 classes, so without it a control draws no edge.
- **One `main` button per page** (the page's focal action); everything else is the default or a lesser variant.
- **Every protected Admin page renders `AdminPage`.** The content column is full width. Each block in it keeps the
  reading width unless it is or contains an element with the class `page-wide` (`.page-columns` in `app.css`), which
  `AdminTable`, `FilterBar`, `FormActions` and `ChoiceEditor` carry themselves; a page adds it to a block of its own that needs the room. The Admin shell (`apps/frontend/src/routes/admin/+layout.svelte`) fills
  the window. The entry pages (login, forgot-password, password-reset, email-sent) are not on it.
- **One list of the Admin features.** The navigation menu (`AdminNav.svelte`) and the landing page
  render `ADMIN_FEATURE_PAGES` from `apps/frontend/src/lib/admin/features.ts` (route, title key, icon,
  `group`, `permission`, optional `feature`) under their groups' headings, through
  `getOfferedPageGroups(page.data)`; a new Admin page is added there once. A page is left out when the
  project has its feature disabled or the protected load's `permissions` lack its permission. When either
  could not be read nothing is left out: the database decides the access.
- **A form or section whose save may be off-screen ends in `FormActions`,** as its last child, with no
  `overflow` ancestor between it and the viewport, or the sticky row cannot stick.
- **Where messages go.** A form's save outcome sits beside Save in the `FormActions` bar, and so does its
  error summary, which folds several errors behind their count; its `messages`, such as a refusal or a
  conflict, are above that row. The message of a row or page action stays at the top of the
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
  condensation, branding) and five parts behind tabs (a question's scope, settings and scale choices, a category's
  scope, a contestant's history) light and dark, 32 scans. The pages of `COLLECTION_PAGES` are scanned by section, two
  tests for each of the four. Then every page is opened in each non-English locale and checked with
  `expectNoEnglishLeak` from `tests/tests/utils/englishLeakScan.ts`, one test per section and locale (ten with the
  upstream settings), 50 tests in all. `scripts/assert-a11y-scan-wiring.mjs` refuses a config that drops it. A new
  Admin page joins `COLLECTION_PAGES` in `tests/tests/specs/admin/admin-a11y-scan.spec.ts`; a part behind a tab needs a
  `declareLightAndDarkScans` entry of its own, because axe does not judge what is hidden.

Kept as they are, because the voter and Contestant Apps use them: `Button`, `Modal`,
`ButtonWithConfirmation`, `ErrorMessage`, `Loading`, `Tabs`, `Select`, `Input`, `Alert`,
the account screens and gates, `EntityProfileFields`, `Navigation`/`NavItem`.

## The `bits-ui` decision

Phase 240 found no control that needed a library. The operator chose `bits-ui` for v2.24, for the
controls native HTML has no accessible form of.

- **What it draws:** `Picker` and `DateField`. A native control stays the first
  choice: a `<select>` up to 20 options, a `<fieldset>` of checkboxes, visible buttons for primary actions.
- **Import boundary:** `bits-ui` and `@internationalized/date` are importable only from
  `lib/admin/components/**`, and its `Dialog` and `AlertDialog` nowhere (`apps/frontend/eslint.config.mjs`,
  guarded by `apps/frontend/src/lib/_guards/eslint-component-library-guard.test.ts`). Dialogs are the native
  `<dialog>`'s: a portalled `div[role=dialog]` escapes `viewTransition.ts`'s `dialog[open]` check and
  `openDialogs.ts`.
- **Popups in a dialog:** a popup is rendered into the open `<dialog>` that holds its trigger
  (`popupTarget`) and takes Escape before the dialog does (`closeOnEscape`).
- **Voter bundle:** `yarn check:voter-bundle` reads the production build and fails when a file the voter's
  pages load holds the library. CI runs it after the build.
- **Announcements:** the library writes its own English into its live region. `DateField` rewords "Selected
  Date:" with `localizeAnnouncement`. In 2.24.1 the date's parts announce nothing, because they take the
  announcer before it is ready; after an upgrade that changes this, reword "Empty" in the same way.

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

The script and the method are in the
audit's § Measurement; re-run it after any change that could reach the voter closure or `app.css`.

## Measured after Phase 280 (2026-12-23)

| Measure | Pre-phase tree (`05604c81f`) raw / gzip | After Phase 280 raw / gzip | Delta |
|---|---|---|---|
| `app.css` | 188,741 / 30,851 | 190,448 / 31,191 | +1,707 / +340 |
| Voter JS closure (83 files) | 2,458,573 / 716,308 | 2,461,645 / 716,775 | +3,072 / +467 |
| Admin-only JS (58 files) | 477,690 / 154,828 | 585,137 / 188,547 | +107,447 / +33,719 |

The library is a chunk of the Admin App's own.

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
