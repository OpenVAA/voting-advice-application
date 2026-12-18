<!--@component

# Category form

A question category as an admin creates or edits it, posted to the page's `save` action.

- **Names:** the name, short name and description, one input per project locale, the default locale first. The name is required in the default locale. Saving keeps every stored locale the form does not show: the action merges what was submitted over what is stored.
- **Type and scope:** the category type, Opinion or Information, Opinion for a new category; the elections it applies to, shown only when the project has more than one; the constituencies, shown only when the project has any; and who answers its questions. Nothing checked in a group means all of them. On a stored category, its external id is shown read-only.
- **Save row:** the form ends in the kit's `FormActions`: Cancel, a link back to the questions list that saves nothing, left of Save category, and above them the messages about the save. It stays at the bottom of the window while the form is on screen. Save category is idle, with the reason No changes to save, while the form as rendered equals what it was mounted with, and enabled after any change and after a save over a newer version.
- The form is checked on the server. A refused save shows an error summary in the save row, which takes focus, and each field's own error. A failed write shows a dismissible alert there, and so does a save of a published category that would leave it, or a published question in it, lacking what its publish required, naming what is missing.
- Editing, the form carries the version the category was loaded with. A save over a newer version is refused: the form says so in an alert in the save row with Reload category, keeps what the admin wrote, carries the newer version, and its button reads Save category again.
- The page's outcome message, `status`, is shown above Save category as a dismissible copy; the page announces it itself. Mounted after a save, the form puts focus on Save category.
- Editing a category whose questions have answers, or whose answers could not be counted, a save that changes its type first asks in a dialog that names the answer total. The server checks the total again: when answers arrived after the page loaded, or the form was posted without JavaScript, it asks for the confirmation itself and the dialog opens with the total it read.

### Properties

- `mode`: `new` or `edit`.
- `category`: the category as the page loaded it, when editing.
- `answerTotal`: how many candidate and party answers the category's questions have, or null when unknown. Default: `null`
- `elections`: the project's elections.
- `constituencies`: the project's constituencies.
- `form`: what the page's `save` action last answered.
- `status`: the page's outcome, shown above Save category, as `FormActions` takes it.
- Any valid attributes of a `<form>` element.

### Usage

```tsx
<CategoryForm mode="edit" category={data.category} answerTotal={data.answerTotal} elections={data.elections} constituencies={data.constituencies} {form} status={saved ? { message: saved, key: form } : undefined} />
```
-->

<script lang="ts">
  import { onMount, tick, untrack } from 'svelte';
  import { ConfirmDialog } from '#lib/admin/components/dialog/index.ts';
  import { ErrorSummary } from '#lib/admin/components/errorSummary/index.ts';
  import { FormActions } from '#lib/admin/components/formActions/index.ts';
  import { CheckboxGroup, FormField } from '#lib/admin/components/formField/index.ts';
  import { LocalizedField } from '#lib/admin/components/localizedField/index.ts';
  import { StatusBanner } from '#lib/admin/components/statusBanner/index.ts';
  import { MAX_INFO_LENGTH, MAX_NAME_LENGTH } from '#lib/admin/questions/formInputs.ts';
  import { displayName } from '#lib/admin/questions/labels.ts';
  import { projectLocaleNames, projectLocales, readinessReasonList } from '#lib/admin/questions/readinessMessages.ts';
  import { Button } from '#lib/components/button/index.ts';
  import { RadioGroup } from '#lib/components/input/index.ts';
  import { getAppContext } from '#lib/contexts/app/index.ts';
  import { concatClass } from '#lib/utils/components.ts';
  import { enhance } from '$app/forms';
  import { invalidateAll } from '$app/navigation';
  import type { LocalizedString } from '@openvaa/app-shared';
  import type { ErrorSummaryItem } from '#lib/admin/components/errorSummary/index.ts';
  import type { CategoryFormError, CategoryFormField } from '#lib/admin/questions/categoryForm.ts';
  import type { TranslationKey } from '#types/index.ts';
  import type { SubmitFunction } from '$app/forms';
  import type { CategoryFormProps } from './CategoryForm.type';

  let {
    mode,
    category = null,
    answerTotal = null,
    elections,
    constituencies,
    form = null,
    status,
    ...restProps
  }: CategoryFormProps = $props();

  // `t` and `getRoute` are stable references; `locale` is a reactive accessor and is read as `ctx.locale`.
  const ctx = getAppContext();
  const { t, getRoute } = ctx;

  const uid = $props.id();

  const LOCALE_CODES = projectLocales();
  const localeNames = $derived(projectLocaleNames(ctx.locale));
  const locales = $derived(LOCALE_CODES.map((code) => ({ code, name: localeNames[code] ?? code })));
  const DEFAULT_LOCALE = LOCALE_CODES[0];

  const ENTITY_TYPES = ['candidate', 'organization'] as const;

  type CategoryType = 'opinion' | 'info';

  /** The ids every field's control and error are derived from. */
  const IDS = {
    name: `${uid}-name`,
    shortName: `${uid}-short-name`,
    info: `${uid}-info`,
    type: `${uid}-type`,
    elections: `${uid}-elections`,
    constituencies: `${uid}-constituencies`,
    entityTypes: `${uid}-entity-types`,
    save: `${uid}-save`
  } as const;

  /** What the form is filled with when it is mounted: the posted values after a refused save, else the stored category, else nothing. The page remounts the form on every new version, so later changes of these props never overwrite what the admin is writing. */
  const initial = untrack(() => {
    const posted = form?.type === 'invalid' ? form.values : null;
    return {
      name: posted?.name ?? textsOf(category?.name),
      shortName: posted?.short_name ?? textsOf(category?.short_name),
      info: posted?.info ?? textsOf(category?.info),
      type: (posted?.category_type ?? category?.category_type) === 'info' ? 'info' : 'opinion',
      elections: posted?.election_ids ?? category?.election_ids ?? [],
      constituencies: posted?.constituency_ids ?? category?.constituency_ids ?? [],
      entityTypes: (posted?.entity_type ?? category?.entity_type ?? []).filter((type) =>
        (ENTITY_TYPES as ReadonlyArray<string>).includes(type)
      )
    };
  });

  let categoryType = $state<CategoryType>(initial.type as CategoryType);
  let selectedElections = $state<Array<string>>([...initial.elections]);
  let selectedConstituencies = $state<Array<string>>([...initial.constituencies]);
  let selectedEntityTypes = $state<Array<string>>([...initial.entityTypes]);

  /** Whether the last save was refused over a version newer than the one the page shows. */
  const conflict = $derived(
    form?.type === 'changed' && !!category && form.current.updated_at !== category.updated_at ? form.current : null
  );
  const expectedVersion = $derived(conflict?.updated_at ?? category?.updated_at ?? '');

  const errors = $derived<Array<CategoryFormError>>(form?.type === 'invalid' ? form.errors : []);
  const writeFailed = $derived(form?.type === 'error' || form?.type === 'refused');

  /** The scope group an `unknownScope` error is shown on: the first one shown. */
  const scopeErrorGroup = $derived(
    elections.length > 1 ? 'elections' : constituencies.length > 0 ? 'constituencies' : 'entityTypes'
  );

  const electionOptions = $derived(
    elections.map(({ id, name }, index) => ({
      value: id,
      label: name,
      id: index === 0 ? `${IDS.elections}-first` : undefined
    }))
  );
  const constituencyOptions = $derived(
    constituencies.map(({ id, name }, index) => ({
      value: id,
      label: name,
      id: index === 0 ? `${IDS.constituencies}-first` : undefined
    }))
  );
  const entityTypeOptions = $derived(
    ENTITY_TYPES.map((type, index) => ({
      value: type,
      label: t(`adminApp.questions.entityTypes.${type}`),
      id: index === 0 ? `${IDS.entityTypes}-first` : undefined
    }))
  );
  /** The stored elections, posted unchanged while the project has too few elections to show the group. */
  const hiddenElections = $derived(
    elections.length > 1 ? [] : selectedElections.filter((id) => elections.some((election) => election.id === id))
  );

  const typeOptions = $derived([
    { value: 'opinion' as CategoryType, label: t('adminApp.questions.categoryTypes.opinion') },
    { value: 'info' as CategoryType, label: t('adminApp.questions.categoryTypes.info') }
  ]);
  const TYPE_HINT_KEYS: Readonly<Record<CategoryType, TranslationKey>> = {
    opinion: 'adminApp.questions.categoryTypes.opinionHint',
    info: 'adminApp.questions.categoryTypes.infoHint'
  };

  /** The text of each field's error. */
  function messageOf(error: CategoryFormError): string {
    switch (error.code) {
      case 'nameMissing':
        return t('adminApp.questions.category.errors.nameMissing', {
          language: localeNames[DEFAULT_LOCALE] ?? DEFAULT_LOCALE
        });
      case 'tooLong':
        return t('adminApp.questions.category.errors.tooLong', {
          max: error.field === 'info' ? MAX_INFO_LENGTH : MAX_NAME_LENGTH
        });
      case 'invalidType':
        return t('adminApp.questions.category.errors.invalidType');
      case 'unknownScope':
        return t('adminApp.questions.category.errors.unknownScope');
    }
  }

  function errorOn(field: CategoryFormField): string | undefined {
    const error = errors.find((candidate) => candidate.field === field);
    return error ? messageOf(error) : undefined;
  }

  /** The control an error summary item moves focus to. */
  function controlOf(field: CategoryFormField): string {
    switch (field) {
      case 'name':
        return `${IDS.name}-${DEFAULT_LOCALE}`;
      case 'short_name':
        return `${IDS.shortName}-${DEFAULT_LOCALE}`;
      case 'info':
        return `${IDS.info}-${DEFAULT_LOCALE}`;
      case 'category_type':
        return `${IDS.type}-${categoryType}`;
      case 'scope':
        return `${IDS[scopeErrorGroup]}-first`;
    }
  }

  const FIELD_ORDER: ReadonlyArray<CategoryFormField> = ['name', 'short_name', 'info', 'category_type', 'scope'];

  const summaryItems = $derived<Array<ErrorSummaryItem>>(
    FIELD_ORDER.flatMap((field) => {
      const error = errors.find((candidate) => candidate.field === field);
      return error ? [{ fieldId: controlOf(field), message: messageOf(error) }] : [];
    })
  );

  /** The form's fields as rendered when it was mounted, and as rendered now, serialized; null until mounted. */
  let baseline = $state<string | null>(null);
  let current = $state<string | null>(null);
  const dirty = $derived(baseline !== null && current !== baseline);
  /** Whether the form was mounted with the values of a refused post, which are not the stored category and so may be sent again unchanged. */
  const mountedWithPostedValues = untrack(() => form?.type === 'invalid');
  /** Save category waits for a change, except after a conflict, whose save carries the newer version. */
  const saveIdle = $derived(!dirty && !conflict && !mountedWithPostedValues);

  /** How many saves have been answered, so the error summary is mounted, and takes focus, once per refused save. */
  let answered = $state(0);
  let saving = $state(false);

  let typeChangeDialog = $state<ConfirmDialog | undefined>();
  /** Set once the type change has been confirmed, for the one submission that follows, which then posts `confirmed`. */
  let typeChangeConfirmed = $state(false);
  /** The answer total the dialog names: the server's, once it has asked, else the page's. */
  let typeChangeTotal = $state<number | null>(untrack(() => answerTotal));
  /** The server's last `confirm` reply the dialog was opened for, so each reply opens it once. */
  let confirmReplyShown: typeof form = null;

  $effect(() => {
    const reply = form;
    if (reply?.type !== 'confirm' || reply === confirmReplyShown) return;
    confirmReplyShown = reply;
    typeChangeTotal = reply.total;
    untrack(() => typeChangeDialog?.openModal());
  });

  /** What a `notReady` reply says is missing. */
  const notReadyText = $derived.by(() => {
    if (form?.type !== 'notReady') return '';
    const { questionNames } = form;
    const reasons = readinessReasonList(form.reasons, {
      t,
      locale: ctx.locale,
      localeNames,
      questionName: (id) =>
        displayName(questionNames[id], ctx.locale, DEFAULT_LOCALE) || t('adminApp.questions.question.untitled')
    });
    return t('adminApp.questions.category.notReady', { reasons });
  });
  let formElement = $state<HTMLFormElement | undefined>();

  /** Whether a save changes the type of a category whose questions have, or may have, answers. */
  const asksTypeChange = $derived(
    mode === 'edit' && !!category && categoryType !== category.category_type && answerTotal !== 0
  );

  const categoryName = $derived(
    (category && displayName(category.name, ctx.locale, DEFAULT_LOCALE)) || t('adminApp.questions.category.untitled')
  );

  onMount(async () => {
    await tick();
    baseline = current = serialized();
    if (form?.type === 'saved') saveElement()?.focus();
  });

  /** The form's fields as posted. Read after a render, because some inputs follow the state their controls set. */
  function serialized(): string | null {
    if (!formElement) return null;
    const entries = [...new FormData(formElement).entries()].map(([key, value]) => [key, String(value)]);
    return new URLSearchParams(entries).toString();
  }

  async function handleChange(): Promise<void> {
    await tick();
    current = serialized();
  }

  function saveElement(): HTMLElement | null {
    return document.getElementById(IDS.save);
  }

  function submit({ cancel }: Parameters<SubmitFunction>[0]): ReturnType<SubmitFunction> {
    if (asksTypeChange && !typeChangeConfirmed) {
      cancel();
      typeChangeDialog?.openModal();
      return;
    }
    typeChangeConfirmed = false;
    saving = true;
    return async ({ update }) => {
      try {
        await update({ reset: false });
      } finally {
        saving = false;
        answered += 1;
      }
    };
  }

  async function confirmTypeChange(): Promise<void> {
    typeChangeConfirmed = true;
    await tick();
    formElement?.requestSubmit();
  }

  function textsOf(value: LocalizedString | null | undefined): Record<string, string> {
    return value ? { ...value } : {};
  }
</script>

<!-- bind: keep — formElement is a $state single ref; submitted again once a type change is confirmed -->
<form
  method="POST"
  action="?/save"
  novalidate
  use:enhance={submit}
  bind:this={formElement}
  oninput={handleChange}
  onchange={handleChange}
  {...concatClass(restProps, 'gap-lg flex flex-col')}
  data-testid="admin-question-category-form">
  {#if mode === 'edit'}
    <input type="hidden" name="expectedVersion" value={expectedVersion} />
  {/if}
  {#if typeChangeConfirmed}
    <input type="hidden" name="confirmed" value="true" />
  {/if}

  <section class="gap-md flex flex-col" aria-labelledby="{uid}-names">
    <h2 id="{uid}-names">{t('adminApp.questions.category.sections.names')}</h2>
    <LocalizedField
      id={IDS.name}
      label={t('adminApp.questions.fields.name')}
      name="name"
      {locales}
      values={initial.name}
      required
      hint={t('adminApp.questions.fields.nameHint')}
      error={errorOn('name')}
      testIdPrefix="admin-question-category-name" />
    <LocalizedField
      id={IDS.shortName}
      label={t('adminApp.questions.fields.shortName')}
      name="short_name"
      {locales}
      values={initial.shortName}
      hint={t('adminApp.questions.fields.shortNameHint')}
      error={errorOn('short_name')}
      testIdPrefix="admin-question-category-short-name" />
    <LocalizedField
      id={IDS.info}
      label={t('adminApp.questions.fields.info')}
      name="info"
      {locales}
      values={initial.info}
      multiline
      hint={t('adminApp.questions.fields.infoHint')}
      error={errorOn('info')}
      testIdPrefix="admin-question-category-info" />
  </section>

  <section class="gap-md flex flex-col" aria-labelledby="{uid}-scope">
    <h2 id="{uid}-scope">{t('adminApp.questions.category.sections.scope')}</h2>
    <RadioGroup
      id={IDS.type}
      legend={t('adminApp.questions.fields.categoryType')}
      name="category_type"
      options={typeOptions}
      bind:selected={categoryType}
      error={errorOn('category_type')}
      aria-describedby="{IDS.type}-hint"
      radioProps={(value) => ({ id: `${IDS.type}-${value}` })}
      data-testid="admin-question-category-type">
      {#snippet option(value)}
        <p id="{IDS.type}-hint" class="small-info">{t(TYPE_HINT_KEYS[value])}</p>
      {/snippet}
    </RadioGroup>

    {#if elections.length > 1}
      <CheckboxGroup
        id={IDS.elections}
        legend={t('adminApp.questions.fields.elections')}
        name="election_ids"
        options={electionOptions}
        bind:selected={selectedElections}
        hint={t('adminApp.questions.fields.scopeHint')}
        error={scopeErrorGroup === 'elections' ? errorOn('scope') : undefined}
        data-testid="admin-question-category-elections" />
    {:else}
      {#each hiddenElections as id (id)}
        <input type="hidden" name="election_ids" value={id} />
      {/each}
    {/if}

    {#if constituencies.length > 0}
      <CheckboxGroup
        id={IDS.constituencies}
        legend={t('adminApp.questions.fields.constituencies')}
        name="constituency_ids"
        options={constituencyOptions}
        bind:selected={selectedConstituencies}
        scrollable
        hint={t('adminApp.questions.fields.scopeHint')}
        error={scopeErrorGroup === 'constituencies' ? errorOn('scope') : undefined}
        data-testid="admin-question-category-constituencies" />
    {/if}

    <CheckboxGroup
      id={IDS.entityTypes}
      legend={t('adminApp.questions.fields.entityTypes')}
      name="entity_type"
      options={entityTypeOptions}
      bind:selected={selectedEntityTypes}
      hint={t('adminApp.questions.fields.scopeHint')}
      error={scopeErrorGroup === 'entityTypes' ? errorOn('scope') : undefined}
      data-testid="admin-question-category-entity-types" />

    {#if mode === 'edit' && category}
      <FormField
        type="text"
        label={t('adminApp.questions.fields.externalId')}
        hint={t('adminApp.questions.fields.externalIdHint')}
        value={category.external_id ?? ''}
        readonly
        data-testid="admin-question-category-external-id" />
    {/if}
  </section>

  <FormActions
    submitLabel={t(conflict ? 'adminApp.questions.category.saveAgain' : 'adminApp.questions.category.save')}
    submitId={IDS.save}
    pending={saving}
    submitDisabled={saveIdle}
    submitDisabledReason={t('adminApp.components.formActions.unchanged')}
    cancelHref={getRoute.current('AdminAppQuestions')}
    {status}
    statusLive={false}
    submitTestId="admin-question-category-save"
    cancelTestId="admin-question-category-cancel"
    statusTestId="admin-question-category-status">
    {#snippet messages()}
      {#key answered}
        <ErrorSummary errors={summaryItems} data-testid="admin-question-category-errors" />
      {/key}
      {#if conflict}
        <StatusBanner
          mode="alert"
          tone="warning"
          dismissible={false}
          message={t('adminApp.questions.category.conflict')}
          data-testid="admin-question-category-conflict">
          <Button
            type="button"
            class="w-auto"
            text={t('adminApp.questions.category.reload')}
            onclick={() => invalidateAll()}
            data-testid="admin-question-category-reload" />
        </StatusBanner>
      {/if}
      {#if notReadyText}
        <StatusBanner
          mode="alert"
          tone="error"
          message={notReadyText}
          dismissKey={form}
          focusAfterDismiss={saveElement}
          data-testid="admin-question-category-not-ready" />
      {/if}
      {#if writeFailed}
        <StatusBanner
          mode="alert"
          tone="error"
          message={t('adminApp.questions.errors.writeFailed')}
          dismissKey={form}
          focusAfterDismiss={saveElement}
          data-testid="admin-question-category-refused" />
      {/if}
    {/snippet}
  </FormActions>
</form>

<!-- bind: keep — typeChangeDialog is a $state single ref; opened from the form's submit -->
<ConfirmDialog
  bind:this={typeChangeDialog}
  destructive
  title={t('adminApp.questions.category.typeChangeTitle', { category: categoryName })}
  confirmLabel={t('adminApp.questions.category.typeChangeConfirm')}
  onConfirm={confirmTypeChange}
  confirmTestId="admin-question-category-type-change-confirm">
  <p>
    {typeChangeTotal === null
      ? t('adminApp.questions.category.typeChangeBodyUnknown')
      : t('adminApp.questions.category.typeChangeBody', { total: typeChangeTotal })}
  </p>
</ConfirmDialog>
