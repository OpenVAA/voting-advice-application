<!--@component

# Category form

A question category as an admin creates or edits it, posted to the page's `save` action.

- **Names:** the name, short name and description, one input per project locale, the default locale first. The name is required in the default locale. Saving keeps every stored locale the form does not show: the action merges what was submitted over what is stored.
- **Type and scope:** the category type, Opinion or Information, Opinion for a new category; the elections it applies to, shown only when the project has more than one; the constituencies, shown only when the project has any; and who answers its questions. Nothing checked in a group means all of them. On a stored category, its external id is shown read-only.
- **Save row:** the form ends in the kit's `FormActions`: Cancel, which returns to the questions list without asking and saves nothing, left of Save category, and above them the messages about the save. It stays at the bottom of the window while the form is on screen. Save category is idle, with the reason No changes to save, while the form as rendered equals what it was mounted with, and enabled after any change and after a save over a newer version.
- The form is checked on the server. A refused save shows an error summary in the save row, which takes focus, and each field's own error. A failed write shows a dismissible alert there, and so does a save of a published category that would leave it, or a published question in it, lacking what its publish required, naming what is missing.
- Editing, the form carries the version the category was loaded with. A save over a newer version is refused: the form says so in an alert in the save row with Reload category, keeps what the admin wrote, carries the newer version, and its button reads Save category again.
- The page's outcome message, `status`, is shown above Save category as a dismissible copy; the page announces it itself. Mounted after a save, the form puts focus on Save category.
- **Leaving:** while the form differs from what it was mounted with, a navigation away is held by a danger dialog. Cancel keeps everything and focuses Save category; Leave without saving goes on. A navigation while a save is pending is not held. Closing or reloading the tab uses the browser's own prompt, and Log out asks about the unsaved changes first.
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
  import { QUESTION_CATEGORY_TYPE } from '@openvaa/data';
  import { onMount, tick, untrack } from 'svelte';
  import { ConfirmDialog } from '#lib/admin/components/dialog/index.ts';
  import { ErrorSummary } from '#lib/admin/components/errorSummary/index.ts';
  import { FormActions } from '#lib/admin/components/formActions/index.ts';
  import { FormField } from '#lib/admin/components/formField/index.ts';
  import { LocalizedField } from '#lib/admin/components/localizedField/index.ts';
  import { StatusBanner } from '#lib/admin/components/statusBanner/index.ts';
  import { MAX_INFO_LENGTH, MAX_NAME_LENGTH } from '#lib/admin/questions/formInputs.ts';
  import { categoryTitle, questionTitle } from '#lib/admin/questions/labels.ts';
  import { readinessReasonList } from '#lib/admin/questions/readinessMessages.ts';
  import { FORM_ENTITY_TYPES, scopeErrorGroup, scopeGroupIds } from '#lib/admin/questions/scopeFields.ts';
  import { projectLocaleNames, projectLocales } from '#lib/admin/utils/localeNames.ts';
  import { Button } from '#lib/components/button/index.ts';
  import { RadioGroup } from '#lib/components/input/index.ts';
  import { holdUnsavedNavigation } from '#lib/components/preventNavigation/index.ts';
  import { getAppContext } from '#lib/contexts/app/index.ts';
  import { concatClass } from '#lib/utils/components.ts';
  import { enhance } from '$app/forms';
  import { refreshAll } from '$app/navigation';
  import ScopeFields from './ScopeFields.svelte';
  import type { LocalizedString } from '@openvaa/app-shared';
  import type { QuestionCategoryType } from '@openvaa/data';
  import type { ErrorSummaryItem } from '#lib/admin/components/errorSummary/index.ts';
  import type { CategoryFormError, CategoryFormField } from '#lib/admin/questions/categoryForm.ts';
  import type { HeldLeave } from '#lib/components/preventNavigation/index.ts';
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

  /** The ids every field's control and error are derived from. */
  const IDS = {
    name: `${uid}-name`,
    shortName: `${uid}-short-name`,
    info: `${uid}-info`,
    type: `${uid}-type`,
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
  const writeFailed = $derived(form?.type === 'error' || form?.type === 'refused');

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
      questionName: (id) => questionTitle({ name: questionNames[id] }, ctx.locale, t)
    });
    return t('adminApp.questions.category.notReady', { reasons });
  });
  let formElement = $state<HTMLFormElement | undefined>();

  /** Whether a save changes the type of a category whose questions have, or may have, answers. */
  const asksTypeChange = $derived(
    mode === 'edit' && !!category && categoryType !== category.category_type && answerTotal !== 0
  );

  const categoryName = $derived(
    category ? categoryTitle(category, ctx.locale, t) : t('adminApp.questions.category.untitled')
  );

  /** Where a navigation held by the leave guard was going. */
  let pendingLeave = $state<HeldLeave | null>(null);
  /** Whether the admin chose to leave without saving. */
  let leaving = false;
  let leaveDialog = $state<ConfirmDialog | undefined>();

  const leaveGuard = holdUnsavedNavigation({
    isActive: () => dirty && !saving,
    ask: (leave) => {
      pendingLeave = leave;
      leaveDialog?.openModal();
    },
    keep: () => saveElement()?.focus(),
    discard: () => {
      leaving = true;
    }
  });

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

  /** Once the leave dialog has closed: go on to where the navigation was going, or, after Cancel, focus Save category. */
  function handleLeaveClose(): void {
    const target = pendingLeave;
    pendingLeave = null;
    if (leaving && target) {
      leaveGuard.follow(target);
      return;
    }
    leaving = false;
    saveElement()?.focus();
  }

  /** Leave for the questions list, discarding the changes, without the leave dialog. */
  function cancel(): void {
    leaveGuard.follow({ url: new URL(getRoute.current('AdminAppQuestions'), window.location.href) });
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
  </section>

  <FormActions
    submitLabel={t(conflict ? 'adminApp.questions.category.saveAgain' : 'adminApp.questions.category.save')}
    submitId={IDS.save}
    pending={saving}
    submitDisabled={saveIdle}
    submitDisabledReason={t('adminApp.components.formActions.unchanged')}
    onCancel={cancel}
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
            onclick={() => refreshAll()}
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

<!-- bind: keep — leaveDialog is a $state single ref; opened by the leave guard while the form has unsaved changes -->
<ConfirmDialog
  bind:this={leaveDialog}
  destructive
  title={t('adminApp.questions.category.leave.title')}
  confirmLabel={t('adminApp.questions.category.leave.confirm')}
  onConfirm={() => {
    leaving = true;
  }}
  onClose={handleLeaveClose}
  confirmTestId="admin-question-category-leave-confirm">
  <p>{t('adminApp.questions.category.leave.body')}</p>
</ConfirmDialog>
