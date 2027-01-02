<!--@component

# Choice editor

The choices of a choice question in the Admin App's question editor, as a table: a row per choice, a column per language where there is room for them, and on an ordinal question the choice's value in front of them. A row is a tinted band with white fields, and the table is no wider than its texts need.

- **Rows:** Enter goes to the next row, and adds one after the last. Lines and tabs copied from a spreadsheet and pasted into a field fill the rows and languages from it on. A row is moved by dragging or from its menu, which also adds a choice above it and removes it; two choices always remain. Every such change is announced and followed by `onstructurechange`.
- **Values:** they are 1, 2, 3 and so on in the order of the choices until they are set by hand, which a dialog advises against. A value belongs to its place in the order, not to the choice standing there. A new place gets the value halfway between its neighbours, or one step past the end. Values that are all the same, or that neither all rise nor all fall, show an error, and unevenly spaced ones a warning, which does not stop a save; both are announced as the values are typed.
- **Ready-made choices:** a set in every language of the project, or on an ordinal question the choices of another question, replace the choices. A dialog asks first when a choice has a text.
- **Shared choices:** when `peers`, the other questions with the same choices as stored, are given, the table is locked until the admin has said whether the edits go to all of them or to this question only. `sharing` holds the answer.
- **Inputs:** named by a form-local key, never by the id: `choices.<key>.label.<locale>` and, on an ordinal question, `choices.<key>.value`. The hidden `choices.order` holds `[{ key, id }]` in display order. A new choice gets a new unique `choice-` id once.

### Properties

- `type`: the choice question type.
- `choices`: the choices to start with, read once on mount.
- `locales`: the project's locales, the default locale first, which each label is required in.
- `localeNames`: each locale's language name, by code.
- `scaleQuestions`: the project's other scale questions, whose choices can be taken. Default: `[]`
- `peers`: those of them with the same choices as this question has stored. Default: `[]`
- `sharing`: bindable; where the edits go, undefined until said.
- `errors`: the form's errors; those on `choices` and on a choice's label or value are shown. Default: `[]`
- `id`: the base of the ids: a choice's label inputs are `{id}-choice-{key}-label-{locale}`, its value `{id}-choice-{key}-value`, and Add choice `{id}-choice-add`. Default: `$props.id()`
- `onstructurechange`: called after a change that fires no `input` event, once the page shows it.
- Any valid attributes of a `<div>` element.

### Usage

```tsx
<ChoiceEditor type="singleChoiceOrdinal" choices={model.choices} locales={LOCALE_CODES} localeNames={LOCALE_NAMES} {scaleQuestions} {peers} bind:sharing {errors} onstructurechange={reread} />
```
-->

<script lang="ts">
  import { ordinalScaleIssues } from '@openvaa/data';
  import { tick, untrack } from 'svelte';
  import { ActionMenu } from '#lib/admin/components/actionMenu/index.ts';
  import { AdminDialog, ConfirmDialog } from '#lib/admin/components/dialog/index.ts';
  import { FormField } from '#lib/admin/components/formField/index.ts';
  import { besideClass, JoinedTexts } from '#lib/admin/components/localizedField/index.ts';
  import { newChoiceId } from '#lib/admin/questions/choiceId.ts';
  import { isAutomatic, isEven, widened } from '#lib/admin/questions/choiceScale.ts';
  import { CHOICE_SET_NAMES, choiceSetLabels } from '#lib/admin/questions/choiceSets.ts';
  import { labelMap } from '#lib/admin/questions/questionForm.ts';
  import { questionFormErrorMessage } from '#lib/admin/questions/questionFormMessages.ts';
  import { Button } from '#lib/components/button/index.ts';
  import { LiveErrorMessage } from '#lib/components/errorMessage/index.ts';
  import { Icon } from '#lib/components/icon/index.ts';
  import { createLiveAnnouncer } from '#lib/components/input/liveAnnouncer.svelte.ts';
  import { inputBgColor, labelClass } from '#lib/components/input/shared.ts';
  import { RANKED_ROWS, RowHandle } from '#lib/components/ranking/index.ts';
  import { getAppContext } from '#lib/contexts/app/index.ts';
  import { cn, concatClass, idRefs } from '#lib/utils/components.ts';
  import { moveItem } from '#lib/utils/moveItem.ts';
  import { createPointerDrag, landingIndex } from '#lib/utils/pointerSortable.svelte.ts';
  import OtherChoicesDialog from './OtherChoicesDialog.svelte';
  import SharedChoicesDialog from './SharedChoicesDialog.svelte';
  import type { OrdinalScaleIssue } from '@openvaa/data';
  import type { ActionItem } from '#lib/admin/components/actionMenu/index.ts';
  import type { ScaleQuestion } from '#lib/admin/questions/choiceScale.ts';
  import type { QuestionFormField } from '#lib/admin/questions/questionForm.ts';
  import type { ChoiceEditorProps } from './ChoiceEditor.type';

  const uid = $props.id();

  let {
    id = uid,
    type,
    choices,
    locales,
    localeNames,
    scaleQuestions = [],
    peers = [],
    sharing = $bindable(),
    errors = [],
    onstructurechange,
    ...restProps
  }: ChoiceEditorProps = $props();

  // `t` is a stable reference; `locale` is a reactive accessor and is read as `ctx.locale`.
  const ctx = getAppContext();
  const { t } = ctx;

  const announcer = createLiveAnnouncer();

  /** A choice and the text of the value of its place, which counts only while the values are set by hand. */
  type Row = { key: string; id: string; label: Record<string, string>; value: string };

  let rows = $state<Array<Row>>(untrack(() => choices.map((choice) => ({ ...choice, label: { ...choice.label } }))));
  const values = $derived(rows.map(({ value }) => (value.trim() === '' ? NaN : Number(value))));
  let byHand = $state(untrack(() => !isAutomatic(values) && values.some((value) => !Number.isNaN(value))));
  let addedCount = 0;

  let sharedDialog = $state<SharedChoicesDialog | undefined>();
  let otherDialog = $state<OtherChoicesDialog | undefined>();
  let byHandDialog = $state<AdminDialog | undefined>();
  let replaceDialog = $state<ConfirmDialog | undefined>();
  /** The choices that replace the present ones once the admin has confirmed it. */
  let pending = $state<{ labels: ReadonlyArray<Record<string, string>>; next?: ReadonlyArray<number> } | undefined>();

  const ordinal = $derived(type === 'singleChoiceOrdinal');
  const locked = $derived(ordinal && peers.length > 0 && !sharing);
  const editsValues = $derived(ordinal && byHand && !locked);
  const languages = $derived(locales.map((code) => ({ code, name: localeNames[code] ?? code })));
  const order = $derived(JSON.stringify(rows.map(({ key, id }) => ({ key, id }))));
  const atMinimum = $derived(rows.length <= 2);

  const titleId = $derived(`${id}-choices-title`);
  const hintId = $derived(`${id}-choices-hint`);
  const sharedId = $derived(`${id}-choices-shared`);
  const errorId = $derived(`${id}-choices-error`);
  const unevenId = $derived(`${id}-choices-uneven`);

  /** The error each scale issue of `@openvaa/data` is shown by. */
  const SCALE_ERRORS = {
    zeroRange: 'scaleFlat',
    notMonotonic: 'scaleNotMonotonic'
  } as const satisfies Record<OrdinalScaleIssue['code'], string>;

  /** What is wrong with the values as they are typed, once each is a number. */
  const scaleIssue = $derived(
    editsValues && !values.some(Number.isNaN) ? ordinalScaleIssues(values)[0]?.code : undefined
  );
  /** The form's error of the whole list, or that of the values as they are typed. */
  const listError = $derived(
    errorOn('choices') ?? (scaleIssue ? t(`adminApp.questions.editor.errors.${SCALE_ERRORS[scaleIssue]}`) : undefined)
  );
  const uneven = $derived(editsValues && !values.some(Number.isNaN) && !scaleIssue && !isEven(values));

  $effect(() => {
    if (uneven) untrack(() => announcer.announce(t('adminApp.questions.editor.choices.uneven')));
  });

  const GRID_CLASS = 'grid grid-cols-[2rem_auto_minmax(0,1fr)_auto] items-center gap-x-6 px-6';
  /** The place of the texts: below the rest of the row where it is narrow. */
  const TEXTS_CLASS =
    '@container col-span-full row-start-2 min-w-0 @min-[34rem]:col-span-1 @min-[34rem]:col-start-3 @min-[34rem]:row-start-1';
  const VALUE_CLASS = 'col-start-2 row-start-1 w-[4.5rem]';

  /** The most the whole block is wide, its heading and buttons included: every language's column as wide as the longest text needs, within limits, beside the rest of a row, and never less than the fields above it. */
  const maxWidth = $derived.by(() => {
    const longest = Math.max(0, ...rows.flatMap((row) => languages.map(({ code }) => row.label[code]?.length ?? 0)));
    return `max(var(--max-width-xl), min(72rem, ${languages.length * Math.min(34, Math.max(11, longest + 3))}ch + 13rem))`;
  });

  function rowId(key: string): string {
    return `${id}-choice-${key}`;
  }

  function errorOn(field: QuestionFormField): string | undefined {
    const error = errors.find((candidate) => candidate.field === field);
    return error ? questionFormErrorMessage(error, t, localeNames) : undefined;
  }

  function spokenLabel({ label }: Row, position: number): string {
    return (
      [ctx.locale, locales[0]].map((locale) => label[locale]?.trim()).find(Boolean) ??
      t('adminApp.questions.editor.choices.heading', { position })
    );
  }

  function focusText(index: number, locale = locales[0]): void {
    if (rows[index]) document.getElementById(`${rowId(rows[index].key)}-label-${locale}`)?.focus();
  }

  function added(label: Record<string, string> = {}, taken: ReadonlyArray<Row> = rows): Row {
    return { key: `n${addedCount++}`, id: newChoiceId(taken.map((row) => row.id)), label, value: '' };
  }

  /** Show other rows, whose places get `next`, and say so. */
  async function put(shown: ReadonlyArray<Row>, next: ReadonlyArray<number>, message: string): Promise<void> {
    rows = shown.map((row, index) => ({
      ...row,
      value: byHand && !Number.isNaN(next[index]) ? String(next[index]) : ''
    }));
    await tick();
    announcer.announce(message);
    onstructurechange?.();
  }

  async function add(at = rows.length, locale = locales[0]): Promise<void> {
    await put(
      rows.toSpliced(at, 0, added()),
      widened(values, at),
      t('adminApp.questions.editor.choices.added', { position: at + 1 })
    );
    focusText(at, locale);
  }

  async function move(from: number, to: number): Promise<void> {
    const moved = moveItem(rows, from, to);
    if (!moved) return;
    const row = rows[from];
    await put(
      moved,
      values,
      t('adminApp.questions.editor.choices.moved', {
        label: spokenLabel(row, to + 1),
        position: to + 1,
        count: rows.length
      })
    );
  }

  async function remove(at: number): Promise<void> {
    if (atMinimum) return;
    await put(
      rows.toSpliced(at, 1),
      values.toSpliced(at, 1),
      t('adminApp.questions.editor.choices.removed', { position: at + 1 })
    );
    focusText(Math.min(at, rows.length - 1));
  }

  /** Replace every choice, by new ones with their own ids, asking first when a choice has a text. */
  async function replace(labels: ReadonlyArray<Record<string, string>>, next?: ReadonlyArray<number>): Promise<void> {
    if (rows.some(({ label }) => Object.values(label).some((text) => text.trim()))) {
      pending = { labels, next };
      replaceDialog?.openModal();
    } else await replaceNow(labels, next);
  }

  async function replaceNow(
    labels: ReadonlyArray<Record<string, string>>,
    next?: ReadonlyArray<number>
  ): Promise<void> {
    byHand = !!next && !isAutomatic(next);
    const fresh: Array<Row> = [];
    for (const label of labels) fresh.push(added({ ...label }, [...rows, ...fresh]));
    await put(fresh, next ?? [], t('adminApp.questions.editor.choices.sets.used', { count: labels.length }));
  }

  function takeFrom(question: ScaleQuestion): Promise<void> {
    return replace(
      question.choices.map(({ label }) => {
        const texts = labelMap(label, locales[0]);
        return Object.fromEntries(locales.map((locale) => [locale, texts[locale] ?? '']));
      }),
      question.choices.map(({ normalizableValue }) => normalizableValue ?? NaN)
    );
  }

  function handleKeydown(event: KeyboardEvent, at: number, column: number): void {
    if (event.key !== 'Enter' || event.isComposing) return;
    event.preventDefault();
    if (locked) sharedDialog?.open();
    else if (at === rows.length - 1) void add(undefined, locales[column]);
    else focusText(at + 1, locales[column]);
  }

  /** Fill the rows and languages from the field on with the lines and tabs of a spreadsheet. A plain text is pasted as usual. */
  function handlePaste(event: ClipboardEvent, at: number, column: number): void {
    const text = event.clipboardData?.getData('text/plain') ?? '';
    if (locked || !/[\n\t]/.test(text.trim())) return;
    event.preventDefault();
    const filled = [...rows];
    let next = values;
    const lines = text.split(/\r?\n/).filter((line) => line.trim() !== '');
    for (const [line, cells] of lines.map((content) => content.split('\t')).entries()) {
      const index = at + line;
      if (!filled[index]) {
        filled[index] = added({}, filled);
        next = widened(next, index);
      }
      const label = { ...filled[index].label };
      for (const [offset, cell] of cells.entries())
        if (locales[column + offset]) label[locales[column + offset]] = cell.trim();
      filled[index] = { ...filled[index], label };
    }
    void put(filled, next, t('adminApp.questions.editor.choices.pasted', { count: filled.length }));
  }

  async function setByHand(): Promise<void> {
    byHand = true;
    rows = rows.map((row, index) => ({ ...row, value: String(index + 1) }));
    byHandDialog?.closeModal();
    await tick();
    document.getElementById(`${rowId(rows[0].key)}-value`)?.focus();
    onstructurechange?.();
  }

  async function setAutomatic(): Promise<void> {
    byHand = false;
    await tick();
    document.getElementById(`${id}-by-hand`)?.focus();
    onstructurechange?.();
  }

  const drag = createPointerDrag<string>({
    ...RANKED_ROWS,
    ids: () => rows.map(({ key }) => key),
    onDrop: (key, gap) => {
      const from = rows.findIndex((row) => row.key === key);
      void move(from, landingIndex(from, gap));
    }
  });

  /** Move a row from its menu and give the focus back to the menu's button: a row moved in the document drops it. */
  async function moveFromMenu(index: number, to: number): Promise<void> {
    const { key } = rows[index];
    await move(index, to);
    document.getElementById(`${rowId(key)}-actions`)?.focus();
  }

  function rowActions(index: number): Array<ActionItem> {
    return [
      {
        label: t('adminApp.questions.editor.choices.addAbove'),
        icon: 'add',
        onSelect: () => add(index),
        testId: 'admin-question-editor-choice-add-above'
      },
      {
        label: t('adminApp.questions.actions.moveUp'),
        icon: 'moveUp',
        disabled: index === 0,
        onSelect: () => moveFromMenu(index, index - 1),
        testId: 'admin-question-editor-choice-up'
      },
      {
        label: t('adminApp.questions.actions.moveDown'),
        icon: 'moveDown',
        disabled: index === rows.length - 1,
        onSelect: () => moveFromMenu(index, index + 1),
        testId: 'admin-question-editor-choice-down'
      },
      {
        label: t('adminApp.questions.editor.choices.remove'),
        icon: 'trash',
        danger: true,
        separated: true,
        disabled: atMinimum,
        disabledReason: t('adminApp.questions.editor.choices.minimum'),
        onSelect: () => remove(index),
        testId: 'admin-question-editor-choice-remove'
      }
    ];
  }

  const readyMade = $derived<Array<ActionItem>>([
    ...CHOICE_SET_NAMES.map((name) => ({
      label: t(`adminApp.questions.editor.choices.sets.${name}`),
      onSelect: () => replace(choiceSetLabels(name, locales)),
      testId: `admin-question-editor-choice-set-${name}`
    })),
    ...(ordinal && scaleQuestions.length > 0
      ? [
          {
            label: t('adminApp.questions.editor.choices.other.open'),
            icon: 'search' as const,
            separated: true,
            onSelect: () => otherDialog?.open(),
            testId: 'admin-question-editor-choice-set-other'
          }
        ]
      : [])
  ]);
</script>

<div
  {...concatClass(restProps, 'page-wide gap-sm @container mx-auto flex w-full flex-col')}
  style:max-width={maxWidth}
  role="group"
  aria-labelledby={titleId}
  aria-describedby={idRefs(locked ? sharedId : hintId, listError ? errorId : undefined, uneven ? unevenId : undefined)}
  data-testid="admin-question-editor-choices">
  <div class="gap-sm min-h-touch flex flex-wrap items-center justify-between">
    <span id={titleId} class={cn(labelClass, 'mx-md')}>{t('adminApp.questions.editor.choices.legend')}</span>
    {#if locked}
      <Button
        type="button"
        icon="create"
        text={t('adminApp.questions.editor.choices.shared.edit')}
        onclick={() => sharedDialog?.open()}
        data-testid="admin-question-editor-choice-unlock" />
    {:else if type === 'singleChoiceOrdinal' || type === 'singleChoiceCategorical'}
      <ActionMenu
        showLabel
        label={t('adminApp.questions.editor.choices.sets.use')}
        items={readyMade}
        data-testid="admin-question-editor-choice-sets" />
    {/if}
  </div>

  {#if ordinal && peers.length > 0}
    <div
      id={sharedId}
      class="small-info mx-md gap-x-sm flex flex-wrap items-center"
      data-testid="admin-question-editor-choice-shared">
      {#if locked}
        {t('adminApp.questions.editor.choices.shared.count', { count: peers.length })}
      {:else}
        {sharing === 'all'
          ? t('adminApp.questions.editor.choices.shared.goesToAll', { count: peers.length + 1 })
          : t('adminApp.questions.editor.choices.shared.goesToThis')}
        <Button
          type="button"
          text={t('adminApp.questions.editor.choices.shared.change')}
          onclick={() => sharedDialog?.open()} />
      {/if}
    </div>
  {/if}

  <LiveErrorMessage message={listError} id={errorId} collapseGap="sm" class="mx-md" />

  <input type="hidden" name="choices.order" value={order} />

  <div class="flex flex-col gap-6" style:--inputBgColor={inputBgColor(true)} {@attach drag.zone}>
    <div class={cn(GRID_CLASS, 'small-label hidden @min-[34rem]:grid')} aria-hidden="true">
      {#if ordinal}
        <span class={cn(VALUE_CLASS, 'px-sm text-end')}>{t('adminApp.questions.editor.choices.value')}</span>
      {/if}
      <div class={TEXTS_CLASS}>
        <div class={cn('flex h-[calc(var(--beside)*1rem)] overflow-hidden', besideClass(languages.length, true))}>
          {#each languages as { code, name } (code)}
            <span class="px-md min-w-0 flex-1 truncate">{name}</span>
          {/each}
        </div>
      </div>
    </div>
    {#each rows as row, index (row.key)}
      {@const position = index + 1}
      {@const heading = t('adminApp.questions.editor.choices.heading', { position })}
      {@const labelError = errorOn(`choice:${row.key}:label`)}
      {@const valueError = errorOn(`choice:${row.key}:value`)}
      <div
        class="bg-base-200 @container relative rounded-lg py-6"
        class:opacity-40={drag.draggingId === row.key}
        role="group"
        aria-label={heading}
        data-ranked-item
        data-drag-source
        data-testid="admin-question-editor-choice"
        data-choice-id={row.id}>
        <div class={GRID_CLASS}>
          {#if !locked}
            <RowHandle {index} count={rows.length} itemId={row.key} gap={drag.gap} handle={drag.handle} />
          {/if}
          <div class={TEXTS_CLASS}>
            <JoinedTexts
              id="{rowId(row.key)}-label"
              label={heading}
              name="choices.{row.key}.label"
              locales={languages}
              values={row.label}
              hasHeaderRow
              required
              readonly={locked}
              invalid={!!labelError}
              placeholder={t('adminApp.questions.editor.choices.missing')}
              describedBy={labelError ? `${rowId(row.key)}-error` : undefined}
              testIdPrefix="admin-question-editor-choice-label"
              onInput={(code, text) => (row.label[code] = text)}
              onKeydown={(event, column) => handleKeydown(event, index, column)}
              onPaste={(event, column) => handlePaste(event, index, column)}
              onclick={locked ? () => sharedDialog?.open() : undefined} />
          </div>
          {#if ordinal}
            {#if editsValues}
              <FormField
                type="number"
                step="any"
                id="{rowId(row.key)}-value"
                name="choices.{row.key}.value"
                class="px-sm [appearance:textfield] text-end [&::-webkit-inner-spin-button]:appearance-none"
                containerProps={{ class: VALUE_CLASS }}
                label={t('adminApp.questions.editor.choices.valueOf', { position })}
                labelClass="sr-only"
                invalid={!!valueError}
                aria-describedby={valueError ? `${rowId(row.key)}-error` : undefined}
                required
                value={row.value}
                oninput={({ currentTarget }) => (row.value = currentTarget.value)}
                data-testid="admin-question-editor-choice-value" />
            {:else}
              {@const value = byHand ? row.value : String(position)}
              <input
                type="hidden"
                name="choices.{row.key}.value"
                {value}
                data-testid="admin-question-editor-choice-value" />
              <span id="{rowId(row.key)}-value" tabindex="-1" class={cn(VALUE_CLASS, 'text-secondary px-sm text-end')}>
                <span class="@min-[34rem]:sr-only">{t('adminApp.questions.editor.choices.value')}</span>
                {value}
              </span>
            {/if}
          {/if}
          {#if !locked}
            <div class="col-start-4 row-start-1">
              <ActionMenu
                id="{rowId(row.key)}-actions"
                label={t('adminApp.questions.editor.choices.actions', { position })}
                items={rowActions(index)}
                data-testid="admin-question-editor-choice-actions" />
            </div>
          {/if}
          {#if labelError || valueError}
            <p id="{rowId(row.key)}-error" class="text-error mx-md col-span-full mt-6 text-sm">
              {[labelError, valueError].filter(Boolean).join(' ')}
            </p>
          {/if}
        </div>
      </div>
    {/each}
  </div>

  {#if uneven}
    <p id={unevenId} class="small-info gap-xs mx-md flex items-start" data-testid="admin-question-editor-scale-warning">
      <Icon name="warning" size="sm" class="text-warning" aria-hidden="true" />{t(
        'adminApp.questions.editor.choices.uneven'
      )}
    </p>
  {/if}

  {#if !locked}
    <div class="gap-sm flex flex-wrap items-center justify-between">
      <Button
        type="button"
        icon="add"
        text={t('adminApp.questions.editor.choices.add')}
        id="{id}-choice-add"
        data-testid="admin-question-editor-choice-add"
        onclick={() => add()} />
      {#if ordinal}
        <Button
          type="button"
          color="secondary"
          id="{id}-by-hand"
          text={t(`adminApp.questions.editor.choices.byHand.${byHand ? 'automatic' : 'open'}`)}
          onclick={() => (byHand ? setAutomatic() : byHandDialog?.openModal())}
          data-testid="admin-question-editor-choice-by-hand" />
      {/if}
    </div>
  {/if}
  <p id={hintId} class="small-info mx-md" hidden={locked}>{t('adminApp.questions.editor.choices.hint')}</p>

  <div aria-live="assertive" aria-atomic="true" class="sr-only" data-testid="admin-question-editor-choice-announcer">
    {announcer.message}
  </div>
</div>

<!-- bind: keep — the dialogs below are $state single refs, opened from the editor -->
<AdminDialog bind:this={byHandDialog} title={t('adminApp.questions.editor.choices.byHand.title')}>
  <p>{t('adminApp.questions.editor.choices.byHand.body')}</p>
  {#snippet actions()}
    <div class="flex w-full flex-col items-center">
      <Button
        type="button"
        variant="main"
        text={t('adminApp.questions.editor.choices.byHand.keep')}
        onclick={() => byHandDialog?.closeModal()} />
      <Button
        type="button"
        text={t('adminApp.questions.editor.choices.byHand.confirm')}
        onclick={setByHand}
        data-testid="admin-question-editor-choice-by-hand-confirm" />
    </div>
  {/snippet}
</AdminDialog>

<ConfirmDialog
  bind:this={replaceDialog}
  destructive
  title={t('adminApp.questions.editor.choices.sets.replaceTitle', { count: rows.length })}
  confirmLabel={t('adminApp.questions.editor.choices.sets.replaceConfirm')}
  onConfirm={() => {
    if (pending) void replaceNow(pending.labels, pending.next);
    pending = undefined;
  }}
  confirmTestId="admin-question-editor-choice-replace-confirm" />

{#if peers.length > 0}
  <SharedChoicesDialog
    bind:this={sharedDialog}
    {peers}
    onChoose={async (choice) => {
      sharing = choice;
      await tick();
      focusText(0);
    }} />
{/if}
{#if scaleQuestions.length > 0}
  <OtherChoicesDialog bind:this={otherDialog} {scaleQuestions} defaultLocale={locales[0]} onChoose={takeFrom} />
{/if}
