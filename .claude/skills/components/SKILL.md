---
name: components
description: 'Frontend Svelte component work in apps/frontend -- the base, dynamic and contestant-app component libraries, plus the Svelte 5 context-reactivity rules that govern how those components read data. Understands the runes-era component API ($props destructured from a co-located .type.ts, $state / $derived, snippets and {@render} -- there is no export-let prop and no slot left in the tree), Tailwind/DaisyUI styling through concatClass, WCAG 2.1 AA patterns and the axe scan that enforces them, and above all the context destructure trap (destructuring a reactive accessor such as opinionQuestions captures an empty array for the life of the component) and the dataRoot #version-bridge carve-out (a $derived read alias over dataRoot goes stale on cold / direct-URL entry). Use this skill rather than data, matching, filters or database whenever the file is a .svelte component or a context consumer under apps/frontend/src/lib: those skills own the package-internal models and the backend, this one owns how a component reads and renders them. Activate when creating, modifying or reviewing a Svelte component, when calling getVoterContext(), getContestantContext() or getAppContext(), or when debugging a context value that renders empty or goes stale after navigation.'
targets:
  - apps/frontend/src/lib/components
  - apps/frontend/src/lib/dynamic-components
  - apps/frontend/src/lib/contestant/components
---

# OpenVAA Component Library Expert

## Library Purpose

Three component libraries, all Svelte 5 with `runes: true` forced in
`apps/frontend/kit.config.js` for everything outside `node_modules`:

- `apps/frontend/src/lib/components` — base components. Presentational, data-model-agnostic, no
  context reads beyond the component context. Imported as `#lib/components/<dir>/index.ts`.
- `apps/frontend/src/lib/dynamic-components` — data-aware components. These read `@openvaa/data`
  objects and the voter/candidate contexts. Imported as `#lib/dynamic-components/<dir>/index.ts`.
- `apps/frontend/src/lib/contestant/components` — contestant-app-only components. Imported as
  `#contestant/components/<dir>/index.ts`.

The split is a dependency rule, not a filing convention: a base component that reaches for a
`DataRoot` belongs in `dynamic-components`.

Two dynamic components show the served project, not the deployment:

- **`AppLogo`** (`dynamic-components/appLogo`) shows the project's stored app-customization
  `publisherLogo` (its dark file on a dark background when it has one), else the bundled OpenVAA logo.
  The logo is a per-project setting: `instance/staticSettings.json` may not set `publisherLogo`, and
  the build refuses one that does.
- **`LanguageSelection`** (`dynamic-components/navigation/languages`), the language switcher, offers
  only the project's locales, the app context's `locales` (`getProjectLocales()` taken at context
  init), each linked with `localizeHref`, and is not shown when the project offers one locale.

## Conventions

1. **Runes only. NEVER `export let`, NEVER `$$Props`, NEVER `<slot>`.** Props are a single
   destructuring of `$props()` typed by a co-located type file (`Button.type.ts` beside
   `Button.svelte`); children and named regions are `Snippet` props rendered with `{@render …}`.
   Measured on the three target directories
   2026-12-23: `export let` 0 files, `$$Props` 0 files, `<slot` 0 files, against 149 files calling
   `$props()` (four of them test-only harnesses, which type their props inline) and
   147 co-located `*.type.ts` files (`git grep -l -F '$props()'` over the directories'
   `*.svelte` files; `git ls-files` of the directories filtered to `*.type.ts`). The tree has no pre-runes component left, so a
   new one written in the old dialect is a lone regression rather than a local convention.

2. **The prop type lives beside the component, not inline.** `Button.svelte` imports
   `ButtonProps` from `apps/frontend/src/lib/components/button/Button.type.ts`; the type extends the
   host element attributes (`HTMLAttributes`, or the `<a>` / `<button>` union) so callers can pass
   arbitrary valid attributes through `...restProps`. Each property carries a JSDoc comment with a
   `@default` where one exists — those comments are what the `@component` docstring restates.

3. **Forward `class` with `concatClass`, NEVER by overwriting it.** Spread the rest props through
   `concatClass(restProps, classes)` from `apps/frontend/src/lib/utils/components.ts` so a caller's
   `class` is combined with the component's own Tailwind/DaisyUI classes instead of replacing them.
   96 files in the three directories above depend on this, and 141 across all of
   `apps/frontend/src` (re-derived 2026-12-23: `git grep -l -F concatClass`, less `components.ts`
   itself and its test); a component that writes `class={classes}` directly silently
   drops every caller-supplied utility class.

   **It MERGES, it no longer merely concatenates (changed 2026-09-22).** `concatClass` is implemented
   over `cn` — `clsx` composition followed by a `tailwind-merge` instance configured for this repo's
   theme — so where the component's classes and the caller's CONFLICT, exactly one survives and the
   **caller wins** (its classes are passed last). `concatClass(restProps, 'h-16')` called with
   `class="h-32"` yields `h-32` alone, not both. Classes targeting different CSS properties are all
   kept, so `border-md border-neutral` keeps its width and its colour. Two consequences worth holding
   on to: a caller override now actually takes effect instead of depending on Tailwind's source order,
   and a class CAN now be dropped — if you need two utilities in the same group to coexist, they
   cannot be passed through one `concatClass` call. The merge configuration mirrors the custom scales
   in `apps/frontend/src/app.css`'s `@theme` block (word-named spacing, t-shirt-sized border widths)
   and must be updated alongside it; it lives in one commented place in `components.ts`.

4. **Every component directory exports through an `index.ts` barrel.** Import
   `#lib/components/button/index.ts`, never `#lib/components/button/Button.svelte`. Intra-directory imports
   use relative paths (`../loading`).

5. **Every component carries an `@component` docstring, and it is load-bearing.** The block is
   `<!--` then `@component` on its own line then prose; the documentation generator matches it with
   the multiline pattern `/<!--\s*@component\s*([\s\S]*?)-->/i`
   (`apps/docs/scripts/generate-component-docs.ts`). A component without one is absent from the
   generated listing entirely. **A line-oriented grep for the marker undercounts by an order of
   magnitude** — the marker sits on its own line inside a multi-line comment — so any count you take
   must be multiline-aware.

6. **Accessibility is a gate, not an aspiration.** WCAG 2.1 AA is the standard, and the axe scan
   family in the Playwright suite enforces it; `scripts/assert-a11y-scan-wiring.mjs` (link 6 of
   `yarn lint:check`) statically asserts that the scan projects and their dependency edges still
   exist, because dropping a scan project makes the suite report fewer tests and still zero
   failures — a green that means nothing. Icon-only controls take their `aria-label` and `title`
   from the required `text` prop; do not add an icon-only variant without that path.
   - **Every scan judges the label of every button and select.** axe alone leaves text over a
     background image undecided, and daisyUI gives a filled button and a select one; the scan core
     (`tests/tests/utils/axeContrast.ts`) judges them in a second pass. A button or a select given a
     real picture or gradient behind its label fails the scan, because its contrast cannot be judged.
   - **The Contestant App's entry screens are scanned too.** `contestant-entry-scan` scans every
     signed-out screen of the entry flow in both themes through `declareEntryScans`
     (`tests/tests/utils/entryAxeScan.ts`, which the wiring gate reads under the same rules as
     `contestantAxeScan.ts` and `themedAxeScans.ts`, where both declare their light and dark scans); `contestant-a11y-scan` scans the set-password view, as it opens and with
     its confirmation in error, under the stored session of a user with no password, and the reset
     page; `contestant-entry-phone` measures each entry screen for overflow at 320 and 390 px. A new
     entry screen gets an entry in the first and two tests in the third.
   - **`Input` describes its controls programmatically, and a part added to it must do the same.** The
     info line carries the id `{id}-info` and the inline error `{id}-error`; every control names the
     ones that are rendered in its `aria-describedby`, after any the caller passed. A kind that renders
     one control is `aria-required` while `required`, and `aria-invalid` while its error is shown. The
     `color` kind is a hex text field beside the platform colour picker over a swatch, and its value is
     lowercase `#rrggbb` or nothing. `requiredLocale`, for the two multilingual text kinds, judges
     `required` on that locale's entry and shows that locale's field while the translations are hidden.
     The contract a new part follows is in `apps/frontend/src/lib/components/input/parts/README.md`.
   - **A ranking of choices is `RankingInput`** (`apps/frontend/src/lib/components/ranking`). Its move
     buttons are the accessible baseline and pointer drag an enhancement with a button equivalent for
     every drag; each action is announced through `createLiveAnnouncer`; the ranked rows are rendered by
     position, so a focused button survives a move; and a row has Remove only
     where a partial ranking is allowed. Its `RowButtons` and `RowHandle` also make the rows of
     `Input`'s `select-multiple` and multi-text kinds. It is reached through `Input`'s
     `ranking` kind, and so `QuestionInput`, and through `OpinionQuestionInput`, whose ranking branch
     sets the bound `valid` synchronously from the class's `isAnswered` before bubbling `onChange`.
     A ranking is shown read-only by `RankingDisplay` (an ordered list and the unranked choices) and
     compared by `RankingCompare` (the voter's and any number of others' rankings as a captioned table), both
     base components over `options` and `Array<Id>`, with their accessibility checked in jsdom through
     `apps/frontend/src/lib/testing/axe.ts`.
   - **A label that holds text of any length wraps.** DaisyUI's `label` class forbids a line break,
     and a label that cannot wrap makes its container, and so the page, wider than a phone viewport
     (WCAG 1.4.10); where the container is centred, the control at the label's start is pushed beyond
     the viewport's left edge and cannot be reached at all. Three users of the class carry
     `whitespace-normal` for that reason: `inputLabelClass` in
     `apps/frontend/src/lib/components/input/shared.ts`, the option label of `ElectionSelector` and the
     checkbox label of `TermsOfUseForm`. A new user of the class whose text is not fixed and short
     needs the same.
   - **A single choice among entities is `EntitySelector`**
     (`apps/frontend/src/lib/dynamic-components/entitySelector`): a `<fieldset>` with the role
     `radiogroup` whose options are entities shown as compact `EntityCard`s, with plain options before
     and after them. The radios are native and share one name, so the group is one tab stop and the
     arrow keys move and choose. Each radio is named by its option's name alone, through a label that
     covers the row; the card is hidden from assistive technology and takes no pointer events, so a
     press on it reaches the label. axe still evaluates colour contrast inside that hidden card, so an
     entity's colours must pass in both themes.
   - **A single choice among plain options is `RadioGroup`**
     (`apps/frontend/src/lib/components/input`, exported beside `Radio`): a `<fieldset>` named by its
     `<legend>`, native radios sharing one `name` and no added role, the caller's content under the
     chosen option only (the `option` snippet), and a bindable `error` in an `aria-live="assertive"` region
     that is always rendered, that names the fieldset's description and clears on a choice.
     `RegistrationModeSelector` is built on it; a new radio list builds on it rather than re-rolling the
     fieldset.
   - **An inline error goes into an `aria-live="assertive"` region rendered from the start**, never
     into a `role="alert"` element inserted with its message, which VoiceOver does not read. That
     region is `LiveErrorMessage` (`apps/frontend/src/lib/components/errorMessage`, beside
     `ErrorMessage`): it always renders the region and puts an inline `ErrorMessage` into it while
     `message` is set, passing the other props (`id`, `class`, `data-testid`) to the message;
     `collapseGap: 'sm' | 'md'` lets the empty region take back its flex column's gap. A component
     that announces the result of its own action (an add, move or removal) does so through
     `createLiveAnnouncer` (`apps/frontend/src/lib/components/input/liveAnnouncer.svelte.ts`).
     What a search leads to is given to `TextEntityFilter` as `status`, which reads it once the typing
     has paused for two seconds: VoiceOver drops a message written while keys are still being pressed,
     or while it reads the typed word, about a second after the last key.
   - **Several constituencies in one election is `MultiConstituencySelector`**
     (`apps/frontend/src/lib/components/constituencySelector`, beside `ConstituencySelector`, which
     selects one per election): a checkbox `<fieldset>` per constituency group, `selected` as
     `Record<electionId, Array<constituencyId>>` kept per election even where two elections share a
     constituency, and with `useSingleGroup` one list whose selection applies to every election.
   - **A long free text with a limit is `CountedTextarea`**
     (`apps/frontend/src/lib/components/input`): a visible label, a `maxlength` and a counter of the
     characters left that describes the field. Its bindable `value` follows every keystroke, unlike
     that of `Input`'s `textarea` kind, which reports on commit or after a pause; `element` binds the
     textarea. The support form's message and the feedback form's description use it.
   - **A button disabled for something the user can fix says why and stays reachable.** A natively
     `disabled` button leaves the Tab order, so its reason is never heard. Pass `Button` a
     `disabledReasonId` naming the visible sentence that says why, beside the button: while
     `disabled` (and not `loading`) it renders a `<button>` with `aria-disabled="true"`, described by
     the sentence, that swallows every press, a form's submission included, and calls
     `onDisabledPress`, which moves focus to the field to fix. Playwright's `toBeDisabled()` still
     holds. In place of the id (the types allow one or the other), `disabledReason` takes the sentence
     itself: a hidden copy describes the button and a DaisyUI `tooltip` shows it on hover and keyboard
     focus, never on touch, so a reason a phone user must read stays on the page. Keep the plain
     `disabled` for in-flight states. A field whose `Input` refuses an entry
     (`QuestionInput`'s bindable `error`, `EntityProfileFields`' `color.onErrorChange`) blocks its
     page's save this way, so the refused entry is never dropped unsaid.
   - **A destructive action on one item among several, or on the user's own data in the Voter or
     Contestant App, confirms inline.**
     `ButtonWithConfirmation` confirms inline only, with a bindable `open`: the button is replaced by a
     warning asking `modalTitle` with Confirm (focused on open, described by the question, loading while
     `onConfirm`'s promise is pending) and Cancel (disabled while pending, returns focus to the button);
     a `data-testid` on the button yields `-prompt`, `-confirm` and `-cancel`. In the Admin App, an
     action on the page or the whole of its data confirms in the Admin kit's `ConfirmDialog`. The
     nominations view's delete, the Admin App's row actions and the results page's clear button are its
     users.

7. **Accepted Svelte compiler warnings are annotated, never silently tolerated.** Use
   `// svelte-warning: accepted — <one-sentence-rationale>` immediately above the offending line.
   The preferred outcome is still to fix the warning at source.

8. **No hard-coded locale.** A default or fallback locale is `getDefaultLocale()` from
   `#lib/i18n/index.ts`: the project's `projects.default_locale`, else the static `isDefault` entry of
   `staticSettings.supportedLocales`. It is read through the function every time, never copied into a
   constant, and never a literal `'en'`; code outside the frontend reads it with
   `defaultLocaleCode(staticSettings.supportedLocales)` from `@openvaa/app-shared`. See
   `.agents/code-review-checklist.md`.
   - **The offered locales are the project's, not the pool.** Each project offers a subset of
     `staticSettings.supportedLocales`. A list of locales a component shows, validates or loops over
     is `getProjectLocales()` (test one with `isProjectLocale()`), both from `#lib/i18n/index.ts`, or
     the `locales` of the i18n/app context, which is that list taken once at context init: a plain
     array, safe to destructure. A localized href is built with `localizeHref` from
     `#lib/i18n/routing.ts` (or `buildRoute`/`getRoute`), never with Paraglide's URL functions, which
     answer against the compile-time base locale; `apps/frontend/src/lib/i18n/routingImports.test.ts` fails on an
     import of them.

## Context reactivity — read this before wiring any data into a component

This is the one rule in this skill an agent cannot recover by reading the code, because the failing
behaviour is a Svelte 5 referential-equality property that is invisible at the call site. Compressed
statement — the full treatment, with its mechanism, its canonical patterns and its four
external references, is in `.claude/skills/components/context-reactivity.md`:

- **Two property classes.** Contexts expose *stable references* (`t`, `getRoute`, `locales`,
  `answers`, `userData`, the lifecycle functions), which are safe to destructure, and *reactive
  accessors* (`appSettings`, `dataRoot`, `locale`, `selectedElections`, `opinionQuestions`,
  `matches`, and ~20 more), which are not. The contestant context's task accessors — `taskState`,
  `tasks`, `nextStep`, `previewOpen` and `nominations` — are reactive accessors too.
- **NEVER destructure a reactive accessor.** Destructuring invokes the getter once at
  component-init and binds the captured value — usually the initial empty array — as a static local.
  Read `ctx.X` instead, so the getter is re-invoked inside the tracking scope on every read.
- **NEVER bind `dataRoot` to an intermediate read alias.** `dataRoot` is identity-stable behind a
  private `#version` counter, so `const dataRoot = $derived(ctx.dataRoot)` recomputes but yields the
  same reference, Svelte 5 skips downstream notification, and the consumer keeps its pre-mount
  snapshot on cold / direct-URL entry. Read `ctx.dataRoot.<prop>` directly inside the consuming
  tracking scope.

Both defects have been shipped and diagnosed in this codebase — the destructure trap in v2.6
Phase 61, the alias-indirection hole in v2.13 Phase 117.

For the full rule, read `.claude/skills/components/context-reactivity.md`.

**Fake the contestant context with `fakeContestantContext`** in a component test
(`apps/frontend/src/lib/contexts/contestant/contestantContext.testUtils.svelte.ts`, handed to a
`vi.mock('#lib/contexts/contestant/index.ts')`). Its members are getters over one `$state.raw` box, replaced
whole by `box.set(changes)`, so the test reads them as the component reads the real reactive
accessors and a destructured accessor fails the test instead of passing on a static value. `t`
answers the key, `getRoute` answers `/route/<name>`, and nothing is derived from the box: a test that
needs a derived member such as `taskState` adds it as a getter in `members`. Every route test under
`apps/frontend/src/routes/contestant` uses it; the component tests under `apps/frontend/src/lib` still declare their
own small mocks, and a new test uses the helper.

## View controllers and Commands — where a view and an act belong

- A page of the Voter App holds no markup. Its view is an entry of `SCREENS` in
  `apps/frontend/src/lib/voterFlow/screens.ts`, its screen is in `voterFlow/screens/`, and a part of a
  screen in `voterFlow/parts/`. A frame that several views share is listed in `within` and stays mounted.
- A component asks `flow` what is open and where a button leads (`flow.steps`, `flow.menuItem`,
  `flow.href`). It tests no condition of a view itself: that is the controller's `resolve`.
- A component changes the voter's data through a method of the context or `voterCtx.commands`, and moves
  the voter with `flow.go` or a Command, never with `goto`.
- The rules and how to add a view or a Command: `apps/docs/src/routes/(content)/developers-guide/frontend/`,
  pages `view-controllers` and `commands`.

## Shared components of the Admin App and the Contestant App

Four components and one helper are shared between the Admin App's review screens and the Contestant
App, so neither app grows a second copy:

- **`AdminTable<TRow>`** (`apps/frontend/src/lib/admin/components/table`, `generics="TRow"`, outside
  this skill's targets): the one table of the Admin App. Typed `AdminColumn<TRow>[]` columns (`id`,
  `header`, `cell` snippet called with the row and the column id, `rowHeader`, `sticky`, test ids,
  `cellClass`), a caption, `scope="col"` headers and a focusable, labelled scroll region
  (`regionLabel`, its `svelte-warning: accepted` comment). Optional `selection`
  (`AdminTableSelection<TRow>`), held by the caller: `selected` ids (which may include other pages'
  rows), a labelled native checkbox per row, a page select-all with `indeterminate` and disabled on an
  empty page, and `onChange(nextSet)`; an optional `isSelectable(row)` leaves a row with no checkbox
  and out of the select-all, which counts and toggles only the selectable rows. `pagination` renders the kit's `Pagination` below it, and the
  `empty` snippet replaces the body when `rows` is empty. A list page renders it through
  `CollectionList`, which adds the filter bar, the bulk actions and the empty and unread states, and an
  editor page renders `EditorForm`; a new collection does too, rather than writing `<table>` or a save flow.
- **`EntityProfileFields`** (`#lib/dynamic-components/entityProfileFields`): a candidate's or
  organization's name, image and colour fields, prop-driven, reading **no** context (its test mocks
  `getContestantContext` to throw). `type`, `values`, `nameEditable`, `requiredLocale`, `nameNoteId`,
  `onNameChange(property, value)`, optional `color` and `image` (with the caller's `action` snippet),
  `lockedRows`, and `identityFrame` / `editableFrame` snippets so the profile keeps its own section
  markup; `testIdPrefix` (default none) is put before every test id, so two instances on a page differ: the
  profile passes none (`profile-first-name`), the name-change dialog `name-request-` and the Admin
  App's create-party dialog `admin-create-party-`.
- **`NameChangeRequest`** (`#contestant/components/nameChangeRequest`): the profile's name-change
  request. Props `type`, `currentNames`, `nameState`, `editingLocked`, `notices`,
  `requestNameChange` and `onStale`; act-as is read from `nameState` (`'locked-act-as'`). The open
  button shows only under `nameState === 'locked-confirmed'` with editing not locked; the dialog is
  a `Modal` holding `EntityProfileFields`, whose fields exist only while it is open. It shows the
  pending request in an always-rendered `role="status"` region and each decided notice through
  `DecidedNotice`, which offers Dismiss unless `nameState` is `'locked-act-as'`.
- **`NominationsPanel`** (`apps/frontend/src/lib/admin/contestants/components`, outside the targets):
  the Admin App contestant page's nominations, read from `admin_get_nomination_panel`. Per row a
  `<dl>` of election, constituency, party, status, symbol and confirmed; for a `mayConfirm` caller an
  inline symbol form, an inline `ButtonWithConfirmation` confirm or unconfirm whose sentence says what
  voters will see, and a Confirm all modal over the confirmable rows; read-only otherwise. A requested
  parent offers no confirm and links to Pending tasks. Its three Commands
  (`setNominationConfirmed`, `saveNominationSymbol`, `confirmAllNominations`) send `admin_nomination_actions` with the versions
  the panel read; `changed` answers 409, a mix answers `partial`. The page wraps it in `{#key}` over
  every nomination's `id@updated_at`, so it redraws after a write.
- **`createEntityNotices(contestantCtx)`** (`apps/frontend/src/lib/contestant/utils/entityNotices.svelte.ts`):
  the rune helper that reads the selected entity's pending name request and decided notices through
  the context's `getNotices` (by the entity's editor or an administrator acting as it), drops a read
  that lands after a later one, keeps `current` on a failed read (`failed: 'load'`), and `dismiss(id)`s
  through the context's `dismissNotice`, refused while acting as the entity (`failed: 'dismiss'` on a
  failure). `parentNoticeOf(notices, nominationId)` (`#lib/contestant/nominations`, `parentNotice.ts`)
  picks a nomination's newest parent notice, and `parentNoticeSentence` its message key and values
  for the nominations page's card.

## Voter components a project turns on

Four components of the Voter App, each with the setting that controls it and the rule it keeps. The
settings are described in the developers' guide,
`apps/docs/src/routes/(content)/developers-guide/configuration/app-settings/+page.md`.

- **`Video`** (`apps/frontend/src/lib/components/video/Video.svelte`): one instance, mounted by the main
  `Layout`, which passes it `video.waitingLoop` and `video.startMode`; a page loads its video through
  the layout context's `video` controller, never by mounting a second player. The app draws the captions
  itself in an `aria-hidden` layer that is never a live region: the transcript is the text path to the
  same words, so a new video feature keeps both. Cue text is rendered as text with only `<i>`, `<b>` and
  `<u>` built as elements, never as HTML. The main video starts through the player's `load`, never through
  an `autoplay` attribute, and under reduced motion or data saving no waiting loop plays.
- **`PageHero`** (`apps/frontend/src/lib/dynamic-components/pageHero`): the hero of About, Info, Privacy,
  the intro and the results, from `appCustomization.current.pages.<page>.hero`, a customization and not an
  app setting. A page looks it up once, `const hero = usePageHero(() => ctx.appCustomization.current.pages?.about?.hero)`
  during initialisation, passes `hero.current` to `PageHero` and passes the snippet to `MainContent` only
  while `hero.inFigure`, which holds for an absent, `emoji` or `image` hero. Both members are getters, so
  never destructure `hero`. A `video` hero plays in the layout's player, into which `usePageHero` loads it;
  give it `retainWithin` where the video must survive navigations inside a route group, as the results
  layout does. An image without alt text is decorative, and the figure is then presentational.
- **`QuestionWeightInput`** (`apps/frontend/src/lib/components/questions`): how much a question matters to
  the voter, shown while `matching.questionWeights` offers options. It is a `<fieldset>` of native radios
  whose keys go through `handleRadioGroupKeydown`, and it stores nothing: read and write through
  `voterCtx.questionWeights` (`apps/frontend/src/lib/contexts/voter/questionWeightState.svelte.ts`), which
  drops a stored weight the current options do not offer. `btn-ghost` belongs to the unchosen options
  alone; together with `btn-primary` it takes the chosen one's fill away. `mode="display"` is the line on
  an entity's page, rendered only for a weight other than the default.
- **`ResultsPreview`** (`apps/frontend/src/lib/dynamic-components/resultsPreview`): the live top results on
  the question pages, off unless `questions.resultsPreview.enabled`. It has no live region, so a re-rank is
  not announced. It opens by itself only as a question appears, never under the pointer while the voter
  answers, and the voter's own choice then wins. It reads the matches only while it is open, so that a
  closed preview costs nothing; keep any new read behind `open`. The accessors and functions it reads are in
  [context-reactivity.md](context-reactivity.md). Its chip opens the entity drawer without a route change,
  so the prohibition on named View Transitions under an open modal applies to it (`CLAUDE.md` § Results
  Navigation Invariants).

## Support and feedback forms

Three components and one context handle make up the support path; reuse them rather than writing a
second form or a `mailto:` link:

- **`SupportForm`** (`#lib/dynamic-components/support`): the one support form. It files a ticket
  through the app context's `fileSupportTicket` (`file_support_ticket`) with the category, the
  message (a `CountedTextarea` of 4,000 characters), an optional reply address (prefilled from
  the opener or the page data's signed-in user), a honeypot and the fill time, and lists under "Details sent with
  your message" exactly the context it sends (`collectSupportContext`, `apps/frontend/src/lib/support/collectContext.ts`:
  the closed vocabulary, never a URL). Its `SupportFormState` goes `default` -> `sending` (announced in a hidden
  status region that takes focus, the text fields read-only) -> `sent` (the reference, in a focused status
  region) | `error` (an alert that takes focus, the message kept editable, Retry and `SendFallback`; it
  sends the `support_error` event with the reason, while a filed request sends none). A retry keeps
  the draft's client token while the request is unchanged and takes a new one once it is edited. The draft
  lives in `sessionStorage` under `openvaa:support-draft:<projectId>` until filed; it keeps no prefilled
  reply address, and the fill time counts from when it was begun. Its project is `page.data.projectId`,
  or `<body data-project-id>` when the page's data does not say; with `null` there or neither (the
  Admin App's login on the central host in host mode) it says it cannot file and shows the email fallback at once without taking focus. Its contact is
  the app settings' `admin.email`, else the static settings' `admin.email` <!-- skill-link-allow: admin.email -->, so it works on the error page and
  when the app's data failed. `variant="inline"` (no Close, no heading of its own) is used on
  `+error.svelte` (inside a closed disclosure, mounted when opened) and the Contestant App's Help page.
  Props: `entity`, `replyEmail`, `failure`, `errorStatus`, `onClose`, `variant`.
- **`SupportModal`** (same directory): the dialog the root layout mounts once, outside its error,
  loading and maintenance branches. On mount it registers its opener on the app context and withdraws
  it on unmount; each opening mounts a fresh form.
- **`openSupportModal`** on the app context (and the voter, contestant and admin contexts that inherit it):
  a writable rune handle, called `ctx.openSupportModal.current?.(input)` with a `SupportOpenInput`
  (`apps/frontend/src/lib/support/supportOpenInput.ts`: `failure`, `errorStatus`, `entity`, `replyEmail`). It is a stable
  reference. `supportEntityOf(type, id)` in the same file turns route params or a query into the
  entity shape (served type and canonical uuid, else none); in the Contestant App the entity comes
  from the route's `entityType`/`entityId` or the Help page's query, never
  `contestantCtx.selectedEntity`.
- **`SendFallback`** (`#lib/dynamic-components/sendFallback`): the shared error-state block of the
  support and feedback forms: a focused alert (`message`), Copy, and a `mailto:` built by
  `getEmailUrl` (`apps/frontend/src/lib/utils/email.ts`, which always returns `{ href, truncated }` within a
  1,900-character budget, the message first, never the page address) to the published contact, with
  a notice when the text was shortened. `textField` lets a caller keep its own editable field;
  `focusOnMount` (default `true`) is off where the block shows with the page.

**No entry point builds a `mailto:` link.** `ContactSupport`'s `'form'` action, in both button and
sentence mode, opens the support form (`openSupportModal`) with its `failure`, the code of the screen it was opened from; a sentence's control is a
`<button type="button" data-support-open>` inside the sanitised sentence, caught by an attachment on
the paragraph. The sign-in, forgot-password, password-reset, email-sent, read-failure and
identity-provider error screens and the Voter App's menu open the form the same way. The only
`mailto:` links left in components are `SendFallback`'s and the feedback form's contact paragraph,
both to the published contact (the app settings' `admin.email`), never an opted-in administrator's address.

## Admin kit

The Admin App's own kit (`apps/frontend/src/lib/admin/components/`), what each kit component replaces,
the decision to use `bits-ui` for two controls, its import boundary and the bundle and CSS measurements are in
[admin-kit.md](admin-kit.md). The delivered kit is `FormField`, `CheckboxGroup`, `LocalizedField`,
`ErrorSummary`, `AdminDialog`, `ConfirmDialog`, `StatusBanner` (success and error banners
dismissible), `EmptyState`, `AdminTable`, `Pagination`, the page frame `AdminPage`, the sticky save
row `FormActions`, the `bits-ui` controls `Picker` and `DateField`, and the
shells `FilterBar`, `SelectionBar`, `CollectionList` and `EditorForm`; `admin-kit.md` gives each one's import path and props and the rules the markup guard,
the `admin-a11y-scan` project and the page, save-row and message-placement conventions hold them to. Read it before adding an Admin control or any UI library.
It also lists the question-management components (`apps/frontend/src/lib/admin/questions/components/`
and `apps/frontend/src/lib/admin/collections/import/components/`) with the error-summary id-base convention and how the
pages and dialogs save through Commands.

## Downstream seams in the Admin App (phase 271)

A downstream adds Admin pages, navigation entries and a project selection as files under its overlay
(`instance/admin/`), never by editing upstream. <!-- skill-link-allow: instance/admin/ --> The contract is
`apps/docs/src/routes/(content)/developers-guide/configuration/downstream-contract/+page.md`; the
fixture that uses every file seam is `tests/downstream-fixture/instance/`. Three upstream places render them:

- **`AdminNav`** (`apps/frontend/src/lib/dynamic-components/navigation/admin/AdminNav.svelte`) draws the
  downstream entries and the `ProjectSelection` slot from `virtual:openvaa/admin-extension-nav` — the
  only registry module it may import, <!-- skill-link-allow: virtual:openvaa/admin-extension-nav --> so no downstream page lands in the navigation's bundle. The
  entries and the component are **module imports, not context values**: NEVER move them into a
  context, and NEVER destructure them (or the `projectChoices` beside them) out of one. The project
  list is `page.data.projectChoices`, which the protected layout's server load answers only when a
  `ProjectSelection` is registered; read it through `$derived(page.data.…)`. An entry's label is an
  `ext.` key, translated with `#lib/extension/translate.ts`'s `t` (the same function `$extension`
  re-exports). Every link a downstream selection draws must carry `data-sveltekit-reload`.
- **The dispatcher page**,
  `apps/frontend/src/routes/admin/[[project=uuid]]/(protected)/ext/[extPage=extPage]/[...extRest]/+page.svelte`,
  takes the page from `virtual:openvaa/admin-extension` (`pages`, <!-- skill-link-allow: virtual:openvaa/admin-extension --> a frozen null-prototype registry,
  looked up with `Object.hasOwn`) and renders it with `data.ext`, `form` and `rest`. <!-- skill-link-allow: data.ext --> Its server module
  reads `virtual:openvaa/admin-extension-server`. <!-- skill-link-allow: virtual:openvaa/admin-extension-server --> Nothing else imports the pages module.
- **The two public modules** a downstream imports, `$extension`
  (`apps/frontend/src/lib/extension/index.ts`) and `$extension-server`
  (`apps/frontend/src/lib/server/extension/index.ts`), re-export only. Upstream code imports neither alias.

**An upstream edit here is a contract change.** `$extension` re-exports the admin kit (`AdminPage`,
`AdminTable`, `Pagination`, `StatusBanner`, `EmptyState`, `FormField`, `SubdomainField`, `AdminDialog`, `ConfirmDialog`)
and `Button`, `Input`, `Select`, `Icon`, `Loading`, each with its `*Props` type. Renaming, removing or
retyping one of those exports or a member of its `*Props` — or of `AdminExtensionPageProps`,
`ProjectSelectionProps`, `ProjectChoice`, `AdminNavEntry` — fails `yarn assert:downstream-contract`
(in `lint:check`). Run `node scripts/assert-downstream-contract.mjs --print`, replace the contract
page's marked block with it and describe the change in that page's prose, in the same commit. Vitest
resolves the three virtual modules to the stubs under `apps/frontend/src/lib/testing/__mocks__/`
(`admin-extension*.ts`); a new registry export needs its stub and `virtual.d.ts` entry too.

## The component listing — linked, never copied

The enumeration of every component lives in exactly one place, and it is generated:
`apps/docs/src/routes/(content)/developers-guide/frontend/components/generated/+page.md`. Its own
header states what it is — *"This documentation is automatically generated from the `@component`
docstrings in Svelte files."* — and its footer carries the total.

It is **linked here rather than copied** deliberately. A second hand-maintained copy would have no
guard and would drift; the generated one already drifted once, standing at 98 entries against 104
live when this skill was written. Regenerate it with
`yarn workspace @openvaa/docs generate:docs`, which runs
`apps/docs/scripts/generate-all-docs-and-validate.ts` — the one working entry point. Several sibling
`generate:*` scripts in `apps/docs/package.json` name files that do not exist; they are filed as a
todo, not repaired here. The directories it scans are configured in
`apps/docs/scripts/docs-scripts.config.ts` and are the same three this skill declares as `targets:`.

## Re-check This Skill After Changing a Component

After adding, removing, renaming or moving a component, verify:

1. The component has an `@component` docstring and a co-located `*.type.ts`, and is exported from its
   directory `index.ts` barrel.
2. `yarn workspace @openvaa/docs generate:docs` has been re-run, so the generated listing this skill
   links to still enumerates the live tree — then read its diff rather than committing it unread.
3. `yarn workspace @openvaa/docs validate:links` exits 0.
4. **Re-check this skill itself** — `.claude/skills/components/SKILL.md` and
   `.claude/skills/components/context-reactivity.md` — and update whatever the change invalidated, in
   the same commit. Both carry claims no build step keeps true: the measured counts in convention 1,
   the directory split above, and every path and line citation in the context-reactivity file.
5. The two mechanisms are complements, not substitutes. `.claude/scripts/audit-skill-drift.sh` reads
   this skill's `targets:` and reports the source commits that landed since this skill was last
   touched — it will flag your component change. But the guard only *flags*; step 4 is what makes a
   human act on it. `bash .claude/scripts/audit-skill-links.sh components` must exit 0 afterwards.

## Freshness Record

**Reviewed 2026-11-21** (PR 898 review fixes). `.claude/scripts/audit-skill-drift.sh` reported
`DRIFT 15 commits, 43 files` since `0d9c1535`, summed over the targets (the base library 7 commits, 19
files; the dynamic one 3, 11; the contestant one 5, 13): nine distinct commits, each below.

| Commits | What changed | Effect here |
|---|---|---|
| `e1ad9a80` | new `RadioGroup` in the input library; `RegistrationModeSelector` rebuilt on it | convention 6 gains the `RadioGroup` bullet |
| `bd173245` `7d7bcd80` | new `MultiConstituencySelector` for an organization's several constituencies | convention 6 gains its bullet |
| `61ee5d15` | `ButtonWithConfirmation`'s `confirmationType: 'inline'` and bindable `open`, with a component test | convention 6 gains the inline-confirmation rule |
| `dcda2e67` | new `NominationCard` in the contestant library | none beyond the counts: listed in the generated listing and the directory README |
| `4f4c8132` | new `PendingAddressPanel` in the contestant library, shared by the identity-provider gate and settings | none beyond the counts, likewise |
| `1d02d3f0` | `ConstituencySelector` asks `Election.getImpliedConstituency()` | none here; recorded in the `data` skill |
| `ef7fd315` | `fakeContestantContext` (outside the targets, beside the contestant context) for the route tests | the context section gains the paragraph on it |
| `f90940ca` `35e2c049` | account copy moved to `common.account.*` and `common.json` keys in `EmailEntry`, `PasswordSetter`, `PasswordSignIn`, `AccountAddress`, the account screens and panels, `ContestantNav` and their tests | none -- message keys only |

Re-measured on this date: convention 1's 122 `$props()` files and 122 `*.type.ts` files, convention 3's
75 and 80 `concatClass` files. No count in `context-reactivity.md` changed.

**Reviewed 2026-12-06.** The audit reported `DRIFT 1 commits, 1 files` since `2b1729e37`: `849b8e038`
narrows the `onNavigate` mock of `LogoutButton.svelte.test.ts` in the dynamic library to a callback with
no argument. It is a test-only change: no component, convention or count in this skill moves.

**Reviewed 2026-12-18** (support tickets). Added § Support and feedback forms for the new
`SupportForm`, `SupportModal` and `SendFallback` and the app context's `openSupportModal`. The other
components support touched (`ContactSupport`, `Feedback`, `FeedbackPopup`, `VoterNav`,
`ForgotPasswordScreen`, `PasswordResetScreen`, `EmailSentPanel`, `ReadFailure`) changed behaviour,
not their conventions; their entry points are listed in that section. Convention counts were not
re-measured.

**Reviewed 2026-12-17** (Admin UAT gap closure). Re-checked the Admin kit section and `admin-kit.md`
against `apps/frontend/src/lib/admin/components/`: `AdminPage` and `FormActions` added to the kit
list and table; `StatusBanner`'s `dismissible`, `dismissKey`, `onDismiss`, `focusAfterDismiss` and
`messageId`; `AdminDialog`'s column layout and `boxClass`; the rules for `AdminPage`, the save row, where
messages go and language names in the UI locale. The markup guard's seven exempt kit directories are
unchanged. No count in this file or in `context-reactivity.md` moved.

**Reviewed 2026-12-20** (downstream seams). Added § Downstream seams in the Admin App for the
registry-fed entries and `ProjectSelection` slot in `AdminNav`, the `ext` dispatcher page and the two
public modules `$extension` and `$extension-server`. No convention or count in this file or in
`context-reactivity.md` moved.

**Reviewed 2026-12-21** (multi-project sign-off). Checked against the tree:
`dynamic-components/appLogo/AppLogo.svelte` reads `appCustomization.current.publisherLogo` and falls
back to the bundled OpenVAA logo, and `resolveStaticSettings` refuses `publisherLogo` in the overlay;
`dynamic-components/navigation/languages/LanguageSelection.svelte` loops over the app context's
`locales`, which `contexts/i18n/i18nContext.ts` takes from `getProjectLocales()`. Added the two lines
under § Library Purpose. Both are behaviour changes, not convention changes: no convention or count
in this file or in `context-reactivity.md` moved, and convention counts were not re-measured.

**Reviewed 2026-12-23.** The audit reported `DRIFT 8 commits, 7 files`. The section on the voter components
a project turns on is new; `QuestionWeightInput`'s chosen option keeps its fill (`357198e41`), which that
section states as a rule. `ShareAction` sends a `share` event (`b49f6eb58`), recorded in its docstring and the
event catalogue. The other six commits are layout and focus-ring fixes at 320 px in `QuestionChoices`,
`RankingInput`, `EntityCard`, `Tabs` and the weight tooltips, and move no convention here. Convention 1's
and convention 3's counts were re-measured.

**Reviewed 2026-12-23** (support opener names). § Support and feedback forms follows the tree: the app
context's handle is `openSupportModal`, `ContactSupport`'s action that opens the form is `'form'`, and
`SupportOpenInput` and `supportEntityOf` are in `apps/frontend/src/lib/support/supportOpenInput.ts`.
`SupportFormProps` is built on `SupportOpenInput`. No convention or count in this file or in
`context-reactivity.md` moved.

**Reviewed 2026-12-30** (merge of the security audit after the new Input). The audit reported `DRIFT 23 commits, 90 files`. Seventeen of the commits are the shared Input and ranking work, which this file's own sections on fields already describe. The audit's commit adds `PrivacyDetails` (dynamic) and `AiGeneratedLabel`, renders an answer in `InfoAnswer` through `sanitizeAnswerHtml`, and edits `QuestionInput`, `EntityInfo`, `QuestionHeading`, `QuestionArguments`, `QuestionExtendedInfo` and `TermsOfUse`. No prop convention, styling rule or count in this file or in `context-reactivity.md` moved.
