<!--@component

# Setting control

The control of one setting, chosen by the setting's kind. It holds nothing of its own: it shows `value` and tells every new one.

### Properties

- `field`: the setting.
- `value`, `onChange`: the value shown, and what is called with every new one.
- `id`: the base of the ids. See `settingControlId` for the element that takes focus.
- `error`: the setting's error.
- `choices`: the languages, constituency groups, elections and questions a control offers.
-->

<script lang="ts">
  import { REGISTRATION_MODES, SERVED_ENTITY_TYPES } from '@openvaa/app-shared';
  import { CheckboxGroup, FormField } from '#lib/admin/components/formField/index.ts';
  import { LocalizedField } from '#lib/admin/components/localizedField/index.ts';
  import { Picker } from '#lib/admin/components/picker/index.ts';
  import { getAppContext } from '#lib/contexts/app/index.ts';
  import { keyOf } from '../settingsFields';
  import { questionOf } from '../settingsForm';
  import type { QuestionInCardContent, RegistrationMode, ServedEntityType } from '@openvaa/app-shared';
  import type { CheckboxGroupOption } from '#lib/admin/components/formField/index.ts';
  import type { CardContentsValue, RegistrationValue } from '../settingsForm';
  import type { SettingControlProps } from './SettingControl.type';

  let { field, value, onChange, id, error, choices }: SettingControlProps = $props();

  // `t` is a stable reference.
  const { t } = getAppContext();

  const testId = $derived(`admin-setting-${keyOf(field)}`);
  const shared = $derived({ id, label: t(field.label), hint: field.hint && t(field.hint), error });
  const group = $derived({ id, legend: shared.label, hint: shared.hint, error });

  const text = $derived(typeof value === 'string' ? value : '');
  const list = $derived(Array.isArray(value) ? (value as Array<string>) : []);

  const items = $derived((field.kind === 'cardContents' ? (value ?? []) : []) as CardContentsValue);
  const cardQuestions = $derived(items.filter((item): item is QuestionInCardContent => questionOf(item) !== undefined));
  const cardParts = $derived(items.filter((item) => typeof item === 'string'));

  const served = $derived((field.kind === 'registration' ? (value ?? {}) : {}) as RegistrationValue);

  /** The options of a list: the known ones, then a stored one that has no words. */
  function optionsOf(stored: ReadonlyArray<string>): Array<CheckboxGroupOption> {
    const known = Object.entries(field.options ?? {}).map(([value, label]) => ({ value, label: t(label) }));
    const others = stored
      .filter((value) => !Object.hasOwn(field.options ?? {}, value))
      .map((value) => ({ value, label: value }));
    return withFirstId([...known, ...others]);
  }

  /** Give the first option the id that focus is moved to. */
  function withFirstId(options: ReadonlyArray<CheckboxGroupOption>): Array<CheckboxGroupOption> {
    return options.map((option, i) => ({
      ...option,
      id: i === 0 ? `${id}-first` : undefined,
      testId: `${testId}-${option.value}`
    }));
  }

  function questionName(question: string): string {
    return choices.questions.find(({ value }) => value === question)?.label ?? question;
  }

  /** Set the questions of a card, keeping how the ones that stay are shown. */
  function setQuestions(ids: ReadonlyArray<string>): void {
    onChange([
      ...cardParts,
      ...ids.map((question) => cardQuestions.find((item) => item.question === question) ?? { question })
    ]);
  }

  /** Change how one question of a card is shown. */
  function showQuestion(question: string, change: Partial<QuestionInCardContent>): void {
    onChange(items.map((item) => (questionOf(item) === question ? { ...(item as object), ...change } : item)));
  }

  /** Serve an entity type or not. */
  function serve(type: ServedEntityType, on: boolean): void {
    const { [type]: modes, ...others } = served;
    onChange(on ? { ...others, [type]: modes ?? { registrationModes: [] } } : others);
  }
</script>

{#if field.kind === 'boolean'}
  <FormField
    {...shared}
    type="checkbox"
    bind:checked={() => value === true, (checked) => onChange(checked === true)}
    data-testid={testId} />
{:else if field.kind === 'number'}
  <FormField
    {...shared}
    type="number"
    min={field.min}
    step="1"
    bind:value={() => value as number | null, (number) => onChange(number ?? null)}
    data-testid={testId} />
{:else if field.kind === 'choice'}
  <FormField
    {...shared}
    type="select"
    bind:value={() => text, (choice) => onChange(choice || null)}
    data-testid={testId}>
    {#if field.unset}
      <option value="">{t(field.unset)}</option>
    {/if}
    {#each Object.entries(field.options ?? {}) as [option, label] (option)}
      <option value={option}>{t(label)}</option>
    {/each}
    {#if text && !Object.hasOwn(field.options ?? {}, text)}
      <option value={text}>{text}</option>
    {:else if value !== null && typeof value === 'object'}
      <option value="">{t('adminApp.settings.options.own')}</option>
    {/if}
  </FormField>
{:else if field.kind === 'autoBoolean'}
  <FormField
    {...shared}
    type="select"
    bind:value={
      () => (typeof value === 'boolean' ? String(value) : ''), (choice) => onChange(choice ? choice === 'true' : null)
    }
    data-testid={testId}>
    {#if field.unset}
      <option value="">{t(field.unset)}</option>
    {/if}
    {#each Object.entries(field.options ?? {}) as [option, label] (option)}
      <option value={option}>{t(label)}</option>
    {/each}
  </FormField>
{:else if field.kind === 'defaultLocale'}
  <FormField
    {...shared}
    type="select"
    required
    bind:value={() => (choices.offered.includes(text) ? text : ''), (code) => onChange(code || null)}
    data-testid={testId}>
    {#if !choices.offered.includes(text)}
      <option value="">{t('adminApp.collections.editor.notSet')}</option>
    {/if}
    {#each choices.pool.filter(({ code }) => choices.offered.includes(code)) as { code, name } (code)}
      <option value={code}>{name}</option>
    {/each}
  </FormField>
{:else if field.kind === 'constituencyGroup' || field.kind === 'election'}
  <Picker
    {...shared}
    options={field.kind === 'election' ? choices.elections : choices.constituencyGroups}
    value={text}
    onChange={(chosen: string) => onChange(chosen || null)}
    inputTestId={testId} />
{:else if field.kind === 'locales'}
  <CheckboxGroup
    {...group}
    options={withFirstId(choices.pool.map(({ code, name }) => ({ value: code, label: name })))}
    bind:selected={() => list, onChange}
    data-testid={testId} />
{:else if field.kind === 'list'}
  <CheckboxGroup {...group} options={optionsOf(list)} bind:selected={() => list, onChange} data-testid={testId} />
{:else if field.kind === 'localized'}
  <LocalizedField
    {...shared}
    name={keyOf(field)}
    locales={choices.locales}
    values={(value ?? {}) as Record<string, string>}
    multiline={field.multiline}
    maxlength={field.maxLength}
    oninput={({ target }) => {
      const { lang, value: written } = target as HTMLInputElement;
      onChange({ ...((value ?? {}) as Record<string, string>), [lang]: written });
    }}
    testIdPrefix={testId} />
{:else if field.kind === 'cardContents'}
  <div class="gap-md flex flex-col" data-testid={testId}>
    <CheckboxGroup
      {...group}
      options={optionsOf(cardParts)}
      bind:selected={() => cardParts, (parts) => onChange([...parts, ...cardQuestions])} />
    <Picker
      type="multiple"
      label={t(`adminApp.settings.card.questions.${field.path[2] as 'candidate' | 'organization' | 'alliance'}`)}
      hint={t('adminApp.settings.card.questionsHint')}
      options={choices.questions}
      value={cardQuestions.map(({ question }) => question)}
      onChange={setQuestions}
      inputTestId="{testId}-questions" />
    {#each cardQuestions as { question, hideLabel, format } (question)}
      <fieldset class="ms-lg gap-sm flex flex-col">
        <legend class="font-bold">{questionName(question)}</legend>
        <FormField
          type="checkbox"
          label={t('adminApp.settings.card.showLabel')}
          bind:checked={() => !hideLabel, (shown) => showQuestion(question, { hideLabel: shown ? undefined : true })} />
        <FormField
          type="checkbox"
          label={t('adminApp.settings.card.asTag')}
          bind:checked={() => format === 'tag', (tag) => showQuestion(question, { format: tag ? 'tag' : undefined })} />
      </fieldset>
    {/each}
  </div>
{:else if field.kind === 'registration'}
  <fieldset class="gap-sm flex flex-col" aria-describedby="{id}-hint{error ? ` ${id}-error` : ''}" data-testid={testId}>
    <legend class="font-bold">{shared.label}</legend>
    <p id="{id}-hint" class="small-info">{shared.hint}</p>
    {#if error}
      <p id="{id}-error" class="text-error text-sm">{error}</p>
    {/if}
    {#each SERVED_ENTITY_TYPES as type, i (type)}
      <FormField
        type="checkbox"
        id={i === 0 ? `${id}-first` : undefined}
        label={t(`adminApp.settings.registration.${type}`)}
        bind:checked={() => !!served[type], (on) => serve(type, on === true)}
        data-testid="{testId}-{type}" />
      {#if served[type]}
        <CheckboxGroup
          class="ms-lg"
          legend={t(`adminApp.settings.registration.${type}Modes`)}
          options={REGISTRATION_MODES.map((mode) => ({
            value: mode,
            label: t(`adminApp.settings.options.registration.${mode}`),
            testId: `${testId}-${type}-${mode}`
          }))}
          bind:selected={
            () => served[type]?.registrationModes ?? [],
            (modes) => onChange({ ...served, [type]: { registrationModes: modes as Array<RegistrationMode> } })
          } />
      {/if}
    {/each}
  </fieldset>
{:else}
  <FormField
    {...shared}
    type={field.kind === 'email' ? 'email' : 'text'}
    required={field.required}
    maxlength={field.maxLength}
    bind:value={() => text, (written) => onChange(written || null)}
    data-testid={testId} />
{/if}
