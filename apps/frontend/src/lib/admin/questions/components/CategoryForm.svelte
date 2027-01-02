<!--@component

# Category form

A question category as an admin creates or edits it, saved by the Commands `createQuestionCategory` and `saveQuestionCategory`.

- **Names:** the name, short name and description, one input per project locale, the default locale first. The name is required in the default locale. Saving keeps every stored locale the form does not show: the Command merges what was submitted over what is stored.
- **Type and scope:** the category type, Opinion or Information, Opinion for a new category; the elections it applies to, shown only when the project has more than one; the constituencies, shown only when the project has any; and who answers its questions. Nothing checked in a group means all of them. On a stored category, its external id is shown read-only.
- **Parts:** the two are tabs; one is shown at a time, both are sent, and a tab whose part has something to fix is marked.
- It is an `EditorForm`, which gives it the save row, the error summary, the conflict and the question asked before unsaved changes are left. The form is checked on the server.
- A save of a published category that would leave it, or a published question in it, lacking what its publish required is refused, naming what is missing.
- Editing a category whose questions have answers, or whose answers could not be counted, a save that changes its type first asks in a dialog that names the answer total. The server checks the total again: when answers arrived after the page loaded, it asks for the confirmation itself and the dialog opens with the total it read.

### Properties

- `mode`: `new` or `edit`.
- `category`: the category as the page loaded it, when editing.
- `answerTotal`: how many candidate and party answers the category's questions have, or null when unknown. Default: `null`
- `elections`: the project's elections.
- `constituencies`: the project's constituencies.
- `form`: what the last save answered.
- `status`: the page's outcome, shown above Save category, as `FormActions` takes it.
- Any valid attributes of a `<form>` element.

### Usage

```tsx
<CategoryForm mode="edit" category={data.category} answerTotal={data.answerTotal} elections={data.elections} constituencies={data.constituencies} {form} status={saved ? { message: saved } : undefined} />
```
-->

<script lang="ts">
  import { QUESTION_CATEGORY_TYPE } from '@openvaa/data';
  import { untrack } from 'svelte';
  import { ConfirmDialog } from '#lib/admin/components/dialog/index.ts';
  import { EditorForm } from '#lib/admin/components/editorForm/index.ts';
  import { FormField } from '#lib/admin/components/formField/index.ts';
  import { LocalizedField } from '#lib/admin/components/localizedField/index.ts';
  import { SectionTabs } from '#lib/admin/components/sectionTabs/index.ts';
  import { readCategoryForm } from '#lib/admin/questions/categoryForm.ts';
  import { MAX_INFO_LENGTH, MAX_NAME_LENGTH } from '#lib/admin/questions/formInputs.ts';
  import { categoryTitle, questionTitle } from '#lib/admin/questions/labels.ts';
  import { readinessReasonList } from '#lib/admin/questions/readinessMessages.ts';
  import { FORM_ENTITY_TYPES, scopeErrorGroup, scopeGroupIds } from '#lib/admin/questions/scopeFields.ts';
  import { projectLocaleNames, projectLocales } from '#lib/admin/utils/localeNames.ts';
  import { redirectOnSuccess } from '#lib/commands/index.ts';
  import { RadioGroup } from '#lib/components/input/index.ts';
  import { getAdminContext } from '#lib/contexts/admin/index.ts';
  import ScopeFields from './ScopeFields.svelte';
  import type { LocalizedString } from '@openvaa/app-shared';
  import type { QuestionCategoryType } from '@openvaa/data';
  import type { EditorSave } from '#lib/admin/components/editorForm/index.ts';
  import type { ErrorSummaryItem } from '#lib/admin/components/errorSummary/index.ts';
  import type { CategoryFormError, CategoryFormField } from '#lib/admin/questions/categoryForm.ts';
  import type { TranslationKey } from '#types/index.ts';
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

  // `t`, `getRoute`, `commands` and `track` are stable references; `locale` is a reactive accessor and is read as `ctx.locale`.
  const ctx = getAdminContext();
  const { t, getRoute, commands, track } = ctx;

  const uid = $props.id();

  const LOCALE_CODES = projectLocales();
  const localeNames = $derived(projectLocaleNames(ctx.locale));
  const locales = $derived(LOCALE_CODES.map((code) => ({ code, name: localeNames[code] ?? code })));
  const DEFAULT_LOCALE = LOCALE_CODES[0];

  /** The ids every field's control and error are derived from. */
  const IDS = {
    name: `${uid}-name`,
    shortName: `${uid}-short-name`,
    info: `${uid}-info`,
    type: `${uid}-type`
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
        (FORM_ENTITY_TYPES as ReadonlyArray<string>).includes(type)
      )
    };
  });

  let categoryType = $state<QuestionCategoryType>(initial.type as QuestionCategoryType);
  let selectedElections = $state<Array<string>>([...initial.elections]);
  let selectedConstituencies = $state<Array<string>>([...initial.constituencies]);
  let selectedEntityTypes = $state<Array<string>>([...initial.entityTypes]);

  /** Whether the last save was refused over a version newer than the one the page shows. */
  const conflict = $derived(
    form?.type === 'changed' && !!category && form.current.updated_at !== category.updated_at ? form.current : null
  );
  const expectedVersion = $derived(conflict?.updated_at ?? category?.updated_at ?? '');

  const errors = $derived<Array<CategoryFormError>>(form?.type === 'invalid' ? form.errors : []);

  const typeOptions = $derived([
    { value: QUESTION_CATEGORY_TYPE.Opinion, label: t('adminApp.questions.categoryTypes.opinion') },
    { value: QUESTION_CATEGORY_TYPE.Info, label: t('adminApp.questions.categoryTypes.info') }
  ]);
  const TYPE_HINT_KEYS: Readonly<Record<QuestionCategoryType, TranslationKey>> = {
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
        return `${scopeGroupIds(uid)[scopeErrorGroup({ elections, constituencies })]}-first`;
    }
  }

  const FIELD_ORDER: ReadonlyArray<CategoryFormField> = ['name', 'short_name', 'info', 'category_type', 'scope'];

  const summaryItems = $derived<Array<ErrorSummaryItem>>(
    FIELD_ORDER.flatMap((field) => {
      const error = errors.find((candidate) => candidate.field === field);
      return error ? [{ fieldId: controlOf(field), message: messageOf(error) }] : [];
    })
  );

  let editor = $state<EditorForm | undefined>();
  let typeChangeDialog = $state<ConfirmDialog | undefined>();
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

  /** Why the save was refused, when it was not over the fields. */
  const refusal = $derived.by(() => {
    if (form?.type === 'error' || form?.type === 'refused') return t('adminApp.questions.errors.writeFailed');
    if (form?.type !== 'notReady') return undefined;
    const { questionNames } = form;
    const reasons = readinessReasonList(form.reasons, {
      t,
      locale: ctx.locale,
      localeNames,
      questionName: (id) => questionTitle({ name: questionNames[id] }, ctx.locale, t)
    });
    return t('adminApp.questions.category.notReady', { reasons });
  });

  /** Whether a save changes the type of a category whose questions have, or may have, answers. */
  const asksTypeChange = $derived(
    mode === 'edit' && !!category && categoryType !== category.category_type && answerTotal !== 0
  );

  const categoryName = $derived(
    category ? categoryTitle(category, ctx.locale, t) : t('adminApp.questions.category.untitled')
  );

  /** Ask before a save that changes the type of a category with answers. */
  function check({ confirmed }: { confirmed: boolean }): 'ask' | undefined {
    if (!asksTypeChange || confirmed) return undefined;
    typeChangeDialog?.openModal();
    return 'ask';
  }

  /** Save the category, or create it and return to the list, which names it. */
  async function save(fields: FormData, { confirmed, version }: Parameters<EditorSave>[1]): ReturnType<EditorSave> {
    const contents = readCategoryForm(fields, LOCALE_CODES);
    if (category) {
      const result = await commands.saveQuestionCategory({
        id: category.id,
        expectedVersion: version,
        confirmed,
        category: contents
      });
      if (result.type === 'success') track('adminQuestions_changed', { kind: 'category', action: 'save', count: 1 });
      return result;
    }
    return redirectOnSuccess(
      await commands.createQuestionCategory({ category: contents }),
      ({ id }) => `${getRoute.current('AdminAppQuestions')}?created=${encodeURIComponent(id)}`
    );
  }

  /** The mark of a part's tab: something to fix in the type and scope part, or in the names. */
  function markOf(scopePart: boolean): 'problem' | undefined {
    return errors.some(({ field }) => (field === 'category_type' || field === 'scope') === scopePart)
      ? 'problem'
      : undefined;
  }

  function textsOf(value: LocalizedString | null | undefined): Record<string, string> {
    return value ? { ...value } : {};
  }
</script>

{#snippet namesPart()}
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
{/snippet}

{#snippet scopePart()}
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

  <ScopeFields
    id={uid}
    {elections}
    {constituencies}
    bind:selectedElections
    bind:selectedConstituencies
    bind:selectedEntityTypes
    initialElections={initial.elections}
    hint={t('adminApp.questions.fields.scopeHint')}
    scopeError={errorOn('scope')}
    testIdPrefix="admin-question-category"
    entityTypeLabel={(type) => t(`adminApp.questions.entityTypes.${type}`)} />

  {#if mode === 'edit' && category}
    <FormField
      type="text"
      label={t('adminApp.questions.fields.externalId')}
      hint={t('adminApp.questions.fields.externalIdHint')}
      value={category.external_id ?? ''}
      readonly
      data-testid="admin-question-category-external-id" />
  {/if}
{/snippet}

<!-- bind: keep — editor is a $state single ref; submitted again once a type change is confirmed -->
<EditorForm
  {...restProps}
  {save}
  bind:this={editor}
  testIdPrefix="admin-question-category"
  submitLabel={t(conflict ? 'adminApp.questions.category.saveAgain' : 'adminApp.questions.category.save')}
  cancelHref={getRoute.current('AdminAppQuestions')}
  version={mode === 'edit' ? expectedVersion : undefined}
  conflict={!!conflict}
  resubmittable={form?.type === 'invalid'}
  saved={form?.type === 'saved'}
  errors={summaryItems}
  {refusal}
  reply={form}
  {status}
  {check}>
  <SectionTabs
    label={t('adminApp.questions.category.sections.label')}
    testIdPrefix="admin-question-category"
    tabs={[
      { id: 'names', label: t('adminApp.questions.category.sections.names'), content: namesPart, mark: markOf(false) },
      { id: 'scope', label: t('adminApp.questions.category.sections.scope'), content: scopePart, mark: markOf(true) }
    ]} />
</EditorForm>

<!-- bind: keep — typeChangeDialog is a $state single ref; opened from the form's submit -->
<ConfirmDialog
  bind:this={typeChangeDialog}
  destructive
  title={t('adminApp.questions.category.typeChangeTitle', { category: categoryName })}
  confirmLabel={t('adminApp.questions.category.typeChangeConfirm')}
  onConfirm={() => editor?.submitConfirmed()}
  confirmTestId="admin-question-category-type-change-confirm">
  <p>
    {typeChangeTotal === null
      ? t('adminApp.questions.category.typeChangeBodyUnknown')
      : t('adminApp.questions.category.typeChangeBody', { total: typeChangeTotal })}
  </p>
</ConfirmDialog>
