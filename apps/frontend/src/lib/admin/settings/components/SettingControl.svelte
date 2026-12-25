<!--@component

# Setting control

The control of one setting, chosen by the setting's type. It holds nothing of its own: it shows `value` and tells every new one.

### Properties

- `field`: the setting.
- `value`, `onChange`: the value shown, and what is called with every new one.
- `id`: the base of the ids. See `settingControlId` for the element that takes focus.
- `error`: the setting's error.
- `describedBy`: the ids of what else is said of the setting, such as its default.
- `choices`: the languages, constituency groups, elections and questions a control offers.
-->

<script lang="ts">
  import { REGISTRATION_MODES, SERVED_ENTITY_TYPES } from '@openvaa/app-shared';
  import { CheckboxGroup, FormField } from '#lib/admin/components/formField/index.ts';
  import { LocalizedField } from '#lib/admin/components/localizedField/index.ts';
  import { Picker } from '#lib/admin/components/picker/index.ts';
  import { getAppContext } from '#lib/contexts/app/index.ts';
  import { keyOf } from '../settingsFields';
  import { questionOf, servedTypesOf } from '../settingsForm';
  import type { QuestionInCardContent, RegistrationMode, ServedEntityType } from '@openvaa/app-shared';
  import type { CheckboxGroupOption } from '#lib/admin/components/formField/index.ts';
  import type { CardContentsValue, RegistrationValue } from '../settingsForm';
  import type { SettingControlProps } from './SettingControl.type';

  let { field, value, onChange, id, error, describedBy, choices }: SettingControlProps = $props();

  // `t` is a stable reference.
  const { t } = getAppContext();

  const testId = $derived(`admin-setting-${keyOf(field)}`);
  const shared = $derived({
    id,
    label: t(field.label),
    hint: field.hint && t(field.hint),
    error,
    'aria-describedby': describedBy
  });
  const group = $derived({ id, legend: shared.label, hint: shared.hint, error, 'aria-describedby': describedBy });

  const text = $derived(typeof value === 'string' ? value : '');
  const list = $derived(Array.isArray(value) ? (value as Array<string>) : []);

  const items = $derived((field.type === 'cardContents' ? (value ?? []) : []) as CardContentsValue);
  const cardQuestions = $derived(items.filter((item): item is QuestionInCardContent => questionOf(item) !== undefined));
  const cardParts = $derived(items.filter((item) => typeof item === 'string'));

  const served = $derived((field.type === 'registration' ? (value ?? {}) : {}) as RegistrationValue);
  const servedTypes = $derived(servedTypesOf(served));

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
</script>

{#if field.type === 'boolean'}
  <FormField
    {...shared}
    type="checkbox"
    bind:checked={() => value === true, (checked) => onChange(checked === true)}
    data-testid={testId} />
{:else if field.type === 'number'}
  <FormField
    {...shared}
    type="number"
    min={field.min}
    step="1"
    bind:value={() => value as number | null, (number) => onChange(number ?? null)}
    data-testid={testId} />
{:else if field.type === 'choice'}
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
{:else if field.type === 'autoBoolean'}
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
{:else if field.type === 'defaultLocale'}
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
{:else if field.type === 'constituencyGroup' || field.type === 'election'}
  <Picker
    {...shared}
    options={field.type === 'election' ? choices.elections : choices.constituencyGroups}
    value={text}
    onChange={(chosen: string) => onChange(chosen || null)}
    inputTestId={testId} />
{:else if field.type === 'locales'}
  <CheckboxGroup
    {...group}
    options={withFirstId(choices.pool.map(({ code, name }) => ({ value: code, label: name })))}
    bind:selected={() => list, onChange}
    data-testid={testId} />
{:else if field.type === 'choiceList'}
  <CheckboxGroup {...group} options={optionsOf(list)} bind:selected={() => list, onChange} data-testid={testId} />
{:else if field.type === 'localized'}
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
{:else if field.type === 'cardContents'}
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
{:else if field.type === 'registration'}
  <div class="gap-sm flex flex-col" data-testid={testId}>
    <CheckboxGroup
      {...group}
      options={withFirstId(
        SERVED_ENTITY_TYPES.map((type) => ({ value: type, label: t(`adminApp.settings.registration.${type}`) }))
      )}
      bind:selected={
        () => servedTypes,
        (types) =>
          onChange(
            Object.fromEntries(
              types.map((type) => [type, served[type as ServedEntityType] ?? { registrationModes: [] }])
            )
          )
      } />
    {#each servedTypes as type (type)}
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
    {/each}
  </div>
{:else}
  <FormField
    {...shared}
    type={field.type === 'email' ? 'email' : 'text'}
    required={field.required}
    maxlength={field.maxLength}
    bind:value={() => text, (written) => onChange(written || null)}
    data-testid={testId} />
{/if}
