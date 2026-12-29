<!--@component

# Choice editor

The choices of a choice question in the Admin App's question editor, as a list of cards an admin adds to, removes from and reorders with buttons only.

- **Cards:** each choice has a heading with its position, its id, a label per project locale (required in the default locale) and, on an ordinal question, a required value. The inputs are named by a form-local key, never by the id: `choices.<key>.label.<locale>` and `choices.<key>.value`. The hidden `choices.order` holds `[{ key, id }]` in display order, each id the text it is stored as.
- **Move:** Move up and Move down swap a choice with its neighbour, changing neither its id nor its value. Focus stays on the button pressed, or moves to the other one at an edge.
- **Add:** a new choice gets a new unique `choice-` id once, empty labels and, on an ordinal question, the highest value plus one. Focus moves to its default-locale label.
- **Remove:** focus moves to the next choice's heading, else the previous one's, else Add choice. While two choices remain, Remove is disabled and says why.
- Every add, remove and move is announced in an assertive live region and followed by `onstructurechange`.
- On an ordinal question, values that do not run one way in display order, or that repeat, show a warning. It does not stop a save.

### Properties

- `type`: the choice question type.
- `choices`: the choices to start with, read once on mount.
- `locales`: the project's locales, the default locale first, which each label is required in.
- `localeNames`: each locale's language name, by code.
- `errors`: the form's errors; those on `choices` and on a choice's label or value are shown. Default: `[]`
- `missingLines`: a missing-translation sentence per form-local key, shown after that choice's label. Default: `{}`
- `id`: the base of the ids: a choice's label inputs are `{id}-choice-{key}-label-{locale}`, its value `{id}-choice-{key}-value`, and Add choice `{id}-choice-add`. Default: `$props.id()`
- `onstructurechange`: called after a choice is added, removed or moved and the page shows it.
- Any valid attributes of a `<fieldset>` element.

### Usage

```tsx
<ChoiceEditor type="singleChoiceOrdinal" choices={model.choices} locales={LOCALE_CODES} localeNames={LOCALE_NAMES} {errors} {missingLines} onstructurechange={reread} />
```
-->

<script lang="ts">
  import { tick, untrack } from 'svelte';
  import { FormField } from '#lib/admin/components/formField/index.ts';
  import { LocalizedField } from '#lib/admin/components/localizedField/index.ts';
  import { newChoiceId } from '#lib/admin/questions/choiceId.ts';
  import { questionFormErrorMessage } from '#lib/admin/questions/questionFormMessages.ts';
  import { Button } from '#lib/components/button/index.ts';
  import { Icon } from '#lib/components/icon/index.ts';
  import { createLiveAnnouncer } from '#lib/components/input/liveAnnouncer.svelte.ts';
  import { getAppContext } from '#lib/contexts/app/index.ts';
  import { concatClass, idRefs } from '#lib/utils/components.ts';
  import type { QuestionFormField } from '#lib/admin/questions/questionForm.ts';
  import type { ChoiceEditorProps } from './ChoiceEditor.type';

  const uid = $props.id();

  let {
    id = uid,
    type,
    choices,
    locales,
    localeNames,
    errors = [],
    missingLines = {},
    onstructurechange,
    ...restProps
  }: ChoiceEditorProps = $props();

  // `t` is a stable reference; `locale` is a reactive accessor and is read as `ctx.locale`.
  const ctx = getAppContext();
  const { t } = ctx;

  const announcer = createLiveAnnouncer();

  /** One choice as the editor holds it. The labels are only the initial texts: the inputs own what is typed. */
  type Card = { key: string; id: string; label: Record<string, string>; value: string | number | null };

  let cards = $state<Array<Card>>(
    untrack(() => choices.map(({ key, id, label, value }) => ({ key, id, label: { ...label }, value })))
  );
  let addedCount = 0;

  let fieldset = $state<HTMLFieldSetElement | undefined>();

  const ordinal = $derived(type === 'singleChoiceOrdinal');
  const localeList = $derived(locales.map((code) => ({ code, name: localeNames[code] ?? code })));
  const order = $derived(JSON.stringify(cards.map(({ key, id }) => ({ key, id }))));
  const atMinimum = $derived(cards.length <= 2);

  const hintId = $derived(`${id}-choices-hint`);
  const errorId = $derived(`${id}-choices-error`);
  const minimumId = $derived(`${id}-choices-min`);

  const listError = $derived(errorOn('choices'));
  const scaleWarningId = $derived(`${id}-choices-scale`);

  /** The warning the ordinal values call for, read in display order. */
  const scaleWarning = $derived.by(() => {
    if (!ordinal) return undefined;
    const values = cards.map((card) => numberOf(card.value)).filter((value) => value !== undefined);
    if (values.length < 2) return undefined;
    if (new Set(values).size < values.length) return 'scaleDuplicate' as const;
    const ascending = values.every((value, index) => index === 0 || value > values[index - 1]);
    const descending = values.every((value, index) => index === 0 || value < values[index - 1]);
    return ascending || descending ? undefined : ('scaleOrder' as const);
  });

  const describedBy = $derived(
    idRefs(hintId, listError ? errorId : undefined, scaleWarning ? scaleWarningId : undefined)
  );

  function headingId(key: string): string {
    return `${id}-choice-${key}`;
  }

  function labelId(key: string): string {
    return `${headingId(key)}-label`;
  }

  function errorOn(field: QuestionFormField): string | undefined {
    const error = errors.find((candidate) => candidate.field === field);
    return error ? questionFormErrorMessage(error, t, localeNames) : undefined;
  }

  function numberOf(value: string | number | null): number | undefined {
    if (typeof value === 'number') return Number.isFinite(value) ? value : undefined;
    if (typeof value !== 'string' || value.trim() === '') return undefined;
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : undefined;
  }

  /** The choice's label as typed in the UI locale, else the default locale, else its heading. */
  function spokenLabel(card: Card, position: number): string {
    for (const locale of [ctx.locale, locales[0]]) {
      const input = document.getElementById(`${labelId(card.key)}-${locale}`);
      const text = input instanceof HTMLInputElement ? input.value.trim() : '';
      if (text) return text;
    }
    return t('adminApp.questions.editor.choices.heading', { position });
  }

  function nextKey(): string {
    const taken = new Set(cards.map((card) => card.key));
    let key: string;
    do key = `n${addedCount++}`;
    while (taken.has(key));
    return key;
  }

  async function move(index: number, direction: 'up' | 'down'): Promise<void> {
    const to = direction === 'up' ? index - 1 : index + 1;
    if (to < 0 || to >= cards.length) return;
    const card = cards[index];
    const next = [...cards];
    next.splice(index, 1);
    next.splice(to, 0, card);
    cards = next;
    await tick();
    const item = document.getElementById(headingId(card.key))?.closest('li');
    const same = item?.querySelector<HTMLButtonElement>(`[data-move="${direction}"]`);
    const other = item?.querySelector<HTMLButtonElement>(`[data-move="${direction === 'up' ? 'down' : 'up'}"]`);
    (same && !same.disabled ? same : other)?.focus();
    announcer.announce(
      t('adminApp.questions.editor.choices.moved', {
        label: spokenLabel(card, to + 1),
        position: to + 1,
        count: cards.length
      })
    );
    onstructurechange?.();
  }

  async function add(): Promise<void> {
    const key = nextKey();
    const values = cards.map((card) => numberOf(card.value)).filter((value) => value !== undefined);
    const value = ordinal ? String(values.length > 0 ? Math.max(...values) + 1 : 1) : '';
    cards = [...cards, { key, id: newChoiceId(cards.map((card) => card.id)), label: {}, value }];
    await tick();
    document.getElementById(`${labelId(key)}-${locales[0]}`)?.focus();
    announcer.announce(t('adminApp.questions.editor.choices.added', { position: cards.length }));
    onstructurechange?.();
  }

  async function remove(index: number): Promise<void> {
    cards = cards.filter((_, position) => position !== index);
    await tick();
    const neighbour = cards[index] ?? cards[index - 1];
    const target = neighbour
      ? document.getElementById(headingId(neighbour.key))
      : fieldset?.querySelector<HTMLElement>('[data-testid="admin-question-editor-choice-add"]');
    target?.focus();
    announcer.announce(t('adminApp.questions.editor.choices.removed', { position: index + 1 }));
    onstructurechange?.();
  }
</script>

<!-- bind: keep — fieldset is a $state single ref; Add choice is found in it after the last choice is removed -->
<fieldset
  {...concatClass(restProps, 'gap-md flex flex-col')}
  bind:this={fieldset}
  aria-describedby={describedBy}
  data-testid="admin-question-editor-choices">
  <legend class="font-bold">{t('adminApp.questions.editor.choices.legend')}</legend>
  <p id={hintId} class="small-info">
    {t(ordinal ? 'adminApp.questions.editor.choices.ordinalHint' : 'adminApp.questions.editor.choices.hint')}
  </p>
  {#if listError}
    <p id={errorId} class="text-error gap-xs flex items-start text-sm">
      <Icon name="warning" size="sm" aria-hidden="true" />{listError}
    </p>
  {/if}

  <input type="hidden" name="choices.order" value={order} />

  <ol class="gap-md flex flex-col">
    {#each cards as card, index (card.key)}
      {@const position = index + 1}
      {@const missing = missingLines[card.key]}
      <li
        class="rounded-box border-base-300 p-md gap-md flex flex-col border"
        data-testid="admin-question-editor-choice"
        data-choice-id={card.id}>
        <div class="gap-sm flex flex-wrap items-start justify-between">
          <div class="flex flex-col">
            <h3 id={headingId(card.key)} class="text-md" tabindex="-1">
              {t('adminApp.questions.editor.choices.heading', { position })}
            </h3>
            <span class="small-info">{t('adminApp.questions.editor.choices.id', { id: card.id })}</span>
          </div>
          <div class="gap-sm flex">
            <Button
              type="button"
              variant="icon"
              color="secondary"
              icon="moveUp"
              text={t('adminApp.questions.editor.choices.moveUp', { position })}
              disabled={index === 0}
              data-move="up"
              data-testid="admin-question-editor-choice-up"
              onclick={() => move(index, 'up')} />
            <Button
              type="button"
              variant="icon"
              color="secondary"
              icon="moveDown"
              text={t('adminApp.questions.editor.choices.moveDown', { position })}
              disabled={index === cards.length - 1}
              data-move="down"
              data-testid="admin-question-editor-choice-down"
              onclick={() => move(index, 'down')} />
            <Button
              type="button"
              color="warning"
              icon="trash"
              class="w-auto"
              text={t('adminApp.questions.editor.choices.remove')}
              disabled={atMinimum}
              disabledReasonId={minimumId}
              aria-describedby={headingId(card.key)}
              data-testid="admin-question-editor-choice-remove"
              onclick={() => remove(index)} />
          </div>
        </div>
        <LocalizedField
          id={labelId(card.key)}
          label={t('adminApp.questions.editor.choices.label')}
          name="choices.{card.key}.label"
          locales={localeList}
          values={card.label}
          required
          error={errorOn(`choice:${card.key}:label`)}
          aria-describedby={missing ? `${labelId(card.key)}-missing` : undefined}
          testIdPrefix="admin-question-editor-choice-label" />
        {#if missing}
          <p
            id="{labelId(card.key)}-missing"
            class="small-info gap-xs flex items-start"
            data-testid="admin-question-editor-missing">
            <Icon name="warning" size="sm" class="text-warning" aria-hidden="true" />{missing}
          </p>
        {/if}
        {#if ordinal}
          <FormField
            type="number"
            id="{headingId(card.key)}-value"
            label={t('adminApp.questions.editor.choices.value')}
            name="choices.{card.key}.value"
            step="any"
            required
            bind:value={card.value}
            hint={t('adminApp.questions.editor.choices.valueHint')}
            error={errorOn(`choice:${card.key}:value`)}
            data-testid="admin-question-editor-choice-value" />
        {/if}
      </li>
    {/each}
  </ol>

  {#if atMinimum}
    <p id={minimumId} class="small-info">{t('adminApp.questions.editor.choices.minimum')}</p>
  {/if}
  {#if scaleWarning}
    <p id={scaleWarningId} class="small-info gap-xs flex items-start" data-testid="admin-question-editor-scale-warning">
      <Icon name="warning" size="sm" class="text-warning" aria-hidden="true" />{t(
        `adminApp.questions.editor.choices.${scaleWarning}`
      )}
    </p>
  {/if}

  <Button
    type="button"
    icon="add"
    iconPos="left"
    class="w-auto self-start"
    text={t('adminApp.questions.editor.choices.add')}
    id="{id}-choice-add"
    data-testid="admin-question-editor-choice-add"
    onclick={add} />

  <div aria-live="assertive" aria-atomic="true" class="sr-only" data-testid="admin-question-editor-choice-announcer">
    {announcer.message}
  </div>
</fieldset>
