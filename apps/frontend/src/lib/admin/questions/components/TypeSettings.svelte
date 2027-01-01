<!--@component

# Type settings

The settings of one question type in the Admin App's question editor, each posted as `settings.<custom_data key>`. The editor remounts it when the type changes.

- **Text:** Long answer, a checkbox, and Maximum length, at least 1.
- **Number:** Lowest and Highest value in one row; both set makes the question usable in matching.
- **Several texts:** Fewest and Most rows, each at least 1.
- **Several choices:** Fewest choices, from 0, and Most choices, from 1.
- **Preference order:** Fewest and Most ranked, from 1 up to the current number of choices. With `rankingNote`, a warning says that adding a choice is refused while the stored answers rank every former choice, and offers to set Most ranked to the stored count: the button fills it, moves focus to it and fires an `input` event so the form reads it.
- **Image:** Largest file, in bytes, from 1048576 to 20971520.
- Yes or no and date say that they have no settings; the single-choice types show nothing, as their choices are their settings.
- Each field shows its own error.

### Properties

- `type`: the question type.
- `settings`: each setting's initial value, by key, read once on mount.
- `errors`: the form's errors; a `settings:<key>` error is shown on its field. Default: `[]`
- `choiceCount`: the current number of choices, the most a ranking limit may be.
- `id`: the base of the ids: each setting's control is `{id}-setting-{key}`. Default: `$props.id()`
- `rankingNote`: the stored choice count to offer as Most ranked, or `null`. Default: `null`
- Any valid attributes of a `<div>` element.

### Usage

```tsx
{#key type}
  <TypeSettings {type} settings={model.settings} {errors} choiceCount={model.choices.length} {rankingNote} />
{/key}
```
-->

<script lang="ts">
  import { tick, untrack } from 'svelte';
  import { FormField } from '#lib/admin/components/formField/index.ts';
  import { StatusBanner } from '#lib/admin/components/statusBanner/index.ts';
  import { MAX_UPLOAD_BYTES, MIN_UPLOAD_BYTES, TYPE_SETTING_KEYS } from '#lib/admin/questions/questionForm.ts';
  import { questionFormErrorMessage } from '#lib/admin/questions/questionFormMessages.ts';
  import { Button } from '#lib/components/button/index.ts';
  import { labelClass } from '#lib/components/input/shared.ts';
  import { getAppContext } from '#lib/contexts/app/index.ts';
  import { concatClass } from '#lib/utils/components.ts';
  import type { TranslationKey } from '#types/index.ts';
  import type { TypeSettingsProps } from './TypeSettings.type';

  const uid = $props.id();

  let {
    id = uid,
    type,
    settings,
    errors = [],
    choiceCount,
    rankingNote = null,
    ...restProps
  }: TypeSettingsProps = $props();

  const { t } = getAppContext();

  /** A numeric setting's field. */
  type NumberSetting = { key: string; label: TranslationKey; min?: number; max?: number; hint?: TranslationKey };

  /** The two-field row of a type with a lower and an upper bound, and the hint under it. */
  type BoundRow = { fields: [NumberSetting, NumberSetting]; hint?: TranslationKey; step?: 'any' };

  const NO_SETTINGS: ReadonlyArray<string> = ['boolean', 'date'];

  /** The numeric settings as typed, by key. */
  const numbers = $state<Record<string, string | number | null>>(
    untrack(() =>
      Object.fromEntries(
        Object.entries(settings).flatMap(([key, value]) => (typeof value === 'string' ? [[key, value]] : []))
      )
    )
  );
  let longText = $state(untrack(() => settings.longText === true));

  const hasSettings = $derived(TYPE_SETTING_KEYS[type].length > 0);
  const rowHintId = $derived(`${id}-settings-hint`);

  const boundRow = $derived.by((): BoundRow | undefined => {
    switch (type) {
      case 'number':
        return {
          fields: [
            { key: 'min', label: 'adminApp.questions.editor.settings.min' },
            { key: 'max', label: 'adminApp.questions.editor.settings.max' }
          ],
          hint: 'adminApp.questions.editor.settings.rangeHint',
          step: 'any'
        };
      case 'multipleText':
        return {
          fields: [
            { key: 'minItems', label: 'adminApp.questions.editor.settings.minItems', min: 1 },
            { key: 'maxItems', label: 'adminApp.questions.editor.settings.maxItems', min: 1 }
          ]
        };
      case 'multipleChoiceCategorical':
        return {
          fields: [
            {
              key: 'minSelections',
              label: 'adminApp.questions.editor.settings.minSelections',
              min: 0,
              hint: 'adminApp.questions.editor.settings.minSelectionsHint'
            },
            {
              key: 'maxSelections',
              label: 'adminApp.questions.editor.settings.maxSelections',
              min: 1,
              hint: 'adminApp.questions.editor.settings.maxSelectionsHint'
            }
          ]
        };
      case 'preferenceOrder':
        return {
          fields: [
            { key: 'minSelections', label: 'adminApp.questions.editor.settings.minRanked', min: 1, max: choiceCount },
            { key: 'maxSelections', label: 'adminApp.questions.editor.settings.maxRanked', min: 1, max: choiceCount }
          ],
          hint: 'adminApp.questions.editor.settings.rankedHint'
        };
      default:
        return undefined;
    }
  });

  function idOf(key: string): string {
    return `${id}-setting-${key}`;
  }

  function errorOn(key: string): string | undefined {
    const error = errors.find((candidate) => candidate.field === `settings:${key}`);
    return error ? questionFormErrorMessage(error, t, {}) : undefined;
  }

  async function setMaxRanked(count: number): Promise<void> {
    numbers.maxSelections = count;
    await tick();
    const control = document.getElementById(idOf('maxSelections'));
    if (!(control instanceof HTMLInputElement)) return;
    control.focus();
    control.dispatchEvent(new Event('input', { bubbles: true }));
  }
</script>

{#snippet numberField(field: NumberSetting, step: 'any' | undefined, describedBy: string | undefined)}
  <FormField
    type="number"
    id={idOf(field.key)}
    label={t(field.label)}
    name="settings.{field.key}"
    min={field.min}
    max={field.max}
    {step}
    bind:value={numbers[field.key]}
    hint={field.hint ? t(field.hint) : undefined}
    error={errorOn(field.key)}
    aria-describedby={describedBy}
    containerProps={{ class: 'flex-1' }}
    data-testid="admin-question-editor-setting-{field.key}" />
{/snippet}

<div {...concatClass(restProps, 'gap-md flex flex-col')}>
  {#if hasSettings}
    <fieldset class="gap-md flex flex-col">
      <legend class={labelClass}>{t('adminApp.questions.editor.settings.legend')}</legend>
      {#if type === 'text'}
        <FormField
          type="checkbox"
          id={idOf('longText')}
          label={t('adminApp.questions.editor.settings.longText')}
          name="settings.longText"
          bind:checked={longText}
          hint={t('adminApp.questions.editor.settings.longTextHint')}
          error={errorOn('longText')}
          data-testid="admin-question-editor-setting-longText" />
        {@render numberField(
          { key: 'maxlength', label: 'adminApp.questions.editor.settings.maxlength', min: 1 },
          undefined,
          undefined
        )}
      {/if}
      {#if type === 'image'}
        {@render numberField(
          {
            key: 'maxUploadBytes',
            label: 'adminApp.questions.editor.settings.maxUploadBytes',
            min: MIN_UPLOAD_BYTES,
            max: MAX_UPLOAD_BYTES,
            hint: 'adminApp.questions.editor.settings.maxUploadBytesHint'
          },
          undefined,
          undefined
        )}
      {/if}
      {#if boundRow}
        <div class="gap-sm flex flex-col">
          <div class="gap-sm flex flex-wrap">
            {#each boundRow.fields as field (field.key)}
              {@render numberField(field, boundRow.step, boundRow.hint ? rowHintId : undefined)}
            {/each}
          </div>
          {#if boundRow.hint}
            <p id={rowHintId} class="small-info">{t(boundRow.hint)}</p>
          {/if}
        </div>
      {/if}
      {#if type === 'preferenceOrder' && rankingNote}
        {@const count = rankingNote.storedChoiceCount}
        <StatusBanner
          mode="static"
          tone="warning"
          message={t('adminApp.questions.editor.settings.rankingAddRefused', { count })}
          data-testid="admin-question-editor-ranking-note">
          <Button
            type="button"
            text={t('adminApp.questions.editor.settings.setMaxRanked', { count })}
            onclick={() => setMaxRanked(count)} />
        </StatusBanner>
      {/if}
    </fieldset>
  {:else if NO_SETTINGS.includes(type)}
    <p class="small-info">{t('adminApp.questions.editor.settings.none')}</p>
  {/if}
</div>
