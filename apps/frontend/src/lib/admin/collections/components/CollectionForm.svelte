<!--@component

# Collection form

The form of `CollectionEditor`: an `EditorForm` with one control for every field the collection's description names, chosen by the field's type, then the external id, and Delete for a stored row of a collection whose description says what a delete does.

- A new row's external id may be given, and is made when it is left empty; a stored one is shown read-only.
- A row that others refer to is not deleted, and the dialog says so.

### Properties

- `collection`: the description.
- `row`: the stored row, or null for a new one.
- `references`: the names of the rows the fields can refer to.
- `form`: what the page's `save` action last answered.
- `listHref`: where Cancel and a delete go.
-->

<script lang="ts">
  import { untrack } from 'svelte';
  import { DateField } from '#lib/admin/components/dateField/index.ts';
  import { ConfirmDialog } from '#lib/admin/components/dialog/index.ts';
  import { EditorForm } from '#lib/admin/components/editorForm/index.ts';
  import { CheckboxGroup, FormField } from '#lib/admin/components/formField/index.ts';
  import { LocalizedField } from '#lib/admin/components/localizedField/index.ts';
  import { Picker } from '#lib/admin/components/picker/index.ts';
  import { projectLocaleNames, projectLocales } from '#lib/admin/utils/localeNames.ts';
  import { postAction } from '#lib/admin/utils/postAction.ts';
  import { Button } from '#lib/components/button/index.ts';
  import { getAppContext } from '#lib/contexts/app/index.ts';
  import { translate } from '#lib/i18n/index.ts';
  import { rowName } from '../cellText';
  import { choiceValuesOf, columnOf, isRequired } from '../collectionDescription';
  import type { ErrorSummaryItem } from '#lib/admin/components/errorSummary/index.ts';
  import type { PickerOption } from '#lib/admin/components/picker/index.ts';
  import type { CollectionFormError } from '../collectionForm';
  import type { CollectionFormProps } from './CollectionEditor.type';

  let { collection, row, references, form, listHref }: CollectionFormProps = $props();

  // `t` is a stable reference; `locale` is a reactive accessor and is read as `ctx.locale`.
  const ctx = getAppContext();
  const { t } = ctx;

  const uid = $props.id();

  const LOCALE_CODES = projectLocales();
  const localeNames = $derived(projectLocaleNames(ctx.locale));
  const locales = $derived(LOCALE_CODES.map((code) => ({ code, name: localeNames[code] ?? code })));

  /** What each field is filled with when the form is mounted: the posted value after a refused save, else the stored one. The page mounts the form again for every new version, so later props never overwrite what the admin is writing. */
  const initial = untrack(() => {
    const posted = form?.type === 'invalid' ? form.values : undefined;
    return Object.fromEntries(
      [...collection.editor, 'external_id'].map((key) => [
        key,
        posted ? posted[key] : row?.[columnOf(collection.interchange, key)]
      ])
    );
  });

  /** The values of the controls that hold a list or a picked value. */
  let lists = $state<Record<string, Array<string>>>(
    untrack(() => Object.fromEntries(collection.editor.map((key) => [key, listOf(initial[key])])))
  );

  /** Whether the last save was refused over a version newer than the one the page shows. */
  const conflict = $derived(
    form?.type === 'changed' && row && form.current.updated_at !== row.updated_at ? form.current : null
  );
  const errors = $derived<Array<CollectionFormError>>(form?.type === 'invalid' ? form.errors : []);
  const summaryItems = $derived(
    [...collection.editor, 'external_id'].flatMap((key): Array<ErrorSummaryItem> => {
      const message = errorOn(key);
      return message ? [{ fieldId: controlOf(key), message }] : [];
    })
  );

  const refusal = $derived.by(() => {
    if (form?.type === 'error') return t('adminApp.collections.editor.writeFailed');
    if (form?.type !== 'refused') return undefined;
    return t(
      form.reason === 'invalid' ? 'adminApp.collections.editor.refusedValue' : 'adminApp.collections.editor.notFound'
    );
  });

  const name = $derived(row ? rowName(collection, row, { t, locale: ctx.locale, names: references }) : '');

  let editor = $state<EditorForm | undefined>();
  let deleteDialog = $state<ConfirmDialog | undefined>();
  let deleted = false;

  function listOf(value: unknown): Array<string> {
    return Array.isArray(value) ? value.map(String) : typeof value === 'string' && value ? [value] : [];
  }

  function textOf(value: unknown): string {
    return typeof value === 'string' || typeof value === 'number' ? String(value) : '';
  }

  function idOf(key: string): string {
    return `${uid}-${key}`;
  }

  /** The control an error summary item moves focus to. */
  function controlOf(key: string): string {
    const field = collection.interchange.fields[key];
    if (field.type === 'localized') return `${idOf(key)}-${LOCALE_CODES[0]}`;
    return field.type === 'choiceList' ? `${idOf(key)}-first` : idOf(key);
  }

  function errorOn(key: string): string | undefined {
    const code = errors.find(({ field }) => field === key)?.code;
    if (!code) return undefined;
    switch (code) {
      case 'missingLanguage':
        return t('adminApp.collections.errors.missingLanguage', {
          language: localeNames[LOCALE_CODES[0]] ?? LOCALE_CODES[0]
        });
      case 'tooLong':
        return t('adminApp.collections.errors.tooLong', { max: collection.fields[key].maxLength ?? 0 });
      default:
        return t(`adminApp.collections.errors.${code}`);
    }
  }

  /** The rows a reference can name, by name. */
  function referenceOptions(to: string): Array<PickerOption> {
    const collator = new Intl.Collator(ctx.locale, { numeric: true });
    return Object.entries(references[to] ?? {})
      .map(([value, text]) => ({ value, label: translate(text, ctx.locale) || value }))
      .sort((a, b) => collator.compare(a.label, b.label));
  }

  async function remove(): Promise<string | void> {
    const result = await postAction('delete', {});
    if (result?.type === 'success') {
      deleted = true;
      return;
    }
    const reason = result?.type === 'failure' ? result.data?.reason : undefined;
    if (reason === 'inUse') return t('adminApp.collections.editor.inUse');
    if (reason === 'not-found') return t('adminApp.collections.editor.notFound');
    return t('adminApp.collections.editor.writeFailed');
  }
</script>

<!-- bind: keep — editor is a $state single ref; compared again when a control changes without an event, and left once the row is deleted -->
<EditorForm
  bind:this={editor}
  testIdPrefix={collection.testId}
  submitLabel={t(conflict ? 'adminApp.collections.editor.saveAgain' : 'adminApp.collections.editor.save')}
  cancelHref={listHref}
  version={row ? (conflict ?? row).updated_at : undefined}
  conflict={!!conflict}
  resubmittable={form?.type === 'invalid'}
  saved={form?.type === 'saved'}
  errors={summaryItems}
  {refusal}
  reply={form}
  status={form?.type === 'saved' ? { message: t('adminApp.collections.editor.saved'), key: form } : undefined}>
  <div class="gap-lg flex flex-col">
    {#each collection.editor as key (key)}
      {@const field = collection.interchange.fields[key]}
      {@const words = collection.fields[key]}
      {@const shared = {
        id: idOf(key),
        label: t(words.label),
        hint: words.hint && t(words.hint),
        error: errorOn(key)
      }}
      {@const required = isRequired(field)}
      {@const testId = `${collection.testId}-field-${key}`}
      {#if field.type === 'localized'}
        <LocalizedField
          {...shared}
          name={key}
          {locales}
          values={(initial[key] ?? {}) as Record<string, string>}
          multiline={words.multiline}
          {required}
          maxlength={words.maxLength}
          testIdPrefix={testId} />
      {:else if field.type === 'choiceList'}
        <CheckboxGroup
          id={shared.id}
          legend={shared.label}
          hint={shared.hint}
          error={shared.error}
          name={key}
          options={choiceValuesOf(field).map((value, index) => ({
            value,
            label: t(words.options![value]),
            id: index === 0 ? `${shared.id}-first` : undefined
          }))}
          bind:selected={lists[key]}
          data-testid={testId} />
      {:else if field.type === 'referenceList'}
        <Picker
          {...shared}
          type="multiple"
          name={key}
          options={referenceOptions(field.reference!.to)}
          {required}
          bind:value={lists[key]}
          onChange={() => editor?.refresh()}
          inputTestId={testId} />
      {:else if field.type === 'reference'}
        <Picker
          {...shared}
          name={key}
          options={referenceOptions(field.reference!.to)}
          {required}
          value={lists[key][0] ?? ''}
          onChange={() => editor?.refresh()}
          inputTestId={testId} />
      {:else if field.type === 'date'}
        <DateField
          {...shared}
          name={key}
          {required}
          value={textOf(initial[key])}
          onChange={() => editor?.refresh()}
          data-testid={testId} />
      {:else if field.type === 'boolean'}
        <FormField {...shared} type="checkbox" name={key} checked={initial[key] === true} data-testid={testId} />
      {:else if field.type === 'choice'}
        <FormField {...shared} type="select" name={key} {required} value={textOf(initial[key])} data-testid={testId}>
          {#if !required || !initial[key]}
            <option value="">{t('adminApp.collections.editor.notSet')}</option>
          {/if}
          {#each choiceValuesOf(field) as value (value)}
            <option {value}>{t(words.options![value])}</option>
          {/each}
        </FormField>
      {:else}
        <FormField
          {...shared}
          type={field.type === 'number' ? 'number' : words.multiline ? 'textarea' : 'text'}
          name={key}
          {required}
          step={field.type === 'number' ? 'any' : undefined}
          maxlength={words.maxLength}
          value={textOf(initial[key])}
          data-testid={testId} />
      {/if}
    {/each}

    <FormField
      id={idOf('external_id')}
      type="text"
      name="external_id"
      label={t('adminApp.collections.editor.externalId')}
      hint={t(
        row?.external_id
          ? 'adminApp.collections.editor.externalIdHint'
          : 'adminApp.collections.editor.externalIdNewHint'
      )}
      error={errorOn('external_id')}
      value={textOf(initial.external_id)}
      readonly={!!row?.external_id}
      data-testid="{collection.testId}-field-external_id" />

    {#if row && collection.texts.deleteBody}
      <Button
        type="button"
        icon="trash"
        iconPos="left"
        color="warning"
        class="w-auto self-start"
        text={t('adminApp.collections.editor.delete')}
        onclick={() => deleteDialog?.openModal()}
        data-testid="{collection.testId}-delete" />
    {/if}
  </div>
</EditorForm>

{#if row && collection.texts.deleteBody}
  <!-- bind: keep — deleteDialog is a $state single ref; opened from the form's Delete -->
  <ConfirmDialog
    bind:this={deleteDialog}
    destructive
    title={t('adminApp.collections.editor.deleteTitle', { name })}
    confirmLabel={t('adminApp.collections.editor.delete')}
    onConfirm={remove}
    onClose={() => {
      if (deleted) editor?.leave(`${listHref}?deleted`);
    }}
    confirmTestId="{collection.testId}-delete-confirm">
    <p>{t(collection.texts.deleteBody)}</p>
  </ConfirmDialog>
{/if}
