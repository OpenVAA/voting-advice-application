<!--@component

# Collection form

The form of `CollectionEditor`: an `EditorForm` with one control for every field the collection's description names, chosen by the field's type, then the fields it can only show, for a stored entity its image and its answers to the info questions, the external id, and Delete for a stored row.

- A new row's external id may be given, and is made when it is left empty; a stored one is shown read-only.
- A row that others refer to is not deleted, and the dialog says so.
- A save that stored nominations contradict lists them.
- Delete first asks what it does. The dialog lists what goes with the row, and asks for the row's name when nominations, answers or accounts do. A row that something else depends on alone is not offered for deletion.
- Beside an entity's Confirmed box stands whether voters see it, or will once the change is saved, and if not why.

### Properties

- `collection`: the description.
- `row`: the stored row, or null for a new one.
- `references`: the names of the rows the fields can refer to.
- `form`: what the page's `save` action last answered.
- `entity`: for a collection of entities, what its editor is given besides the row.
- `listHref`: where a delete goes.
- `cancelHref`: where Cancel goes.
- `referenceHref`: the address of the page of a row that a derived field names.
- `extra`: fields of the page's own, above the external id.
-->

<script lang="ts">
  import { tick, untrack } from 'svelte';
  import { ColorField } from '#lib/admin/components/colorField/index.ts';
  import { DateField } from '#lib/admin/components/dateField/index.ts';
  import { ConfirmDialog } from '#lib/admin/components/dialog/index.ts';
  import { EditorForm } from '#lib/admin/components/editorForm/index.ts';
  import { CheckboxGroup, FormField } from '#lib/admin/components/formField/index.ts';
  import { ImageField } from '#lib/admin/components/imageField/index.ts';
  import { LocalizedField } from '#lib/admin/components/localizedField/index.ts';
  import { Picker } from '#lib/admin/components/picker/index.ts';
  import { StatusBanner } from '#lib/admin/components/statusBanner/index.ts';
  import { VisibilityNote } from '#lib/admin/components/visibilityNote/index.ts';
  import { projectLocaleNames, projectLocales } from '#lib/admin/utils/localeNames.ts';
  import { postAction } from '#lib/admin/utils/postAction.ts';
  import { Button } from '#lib/components/button/index.ts';
  import { getAppContext } from '#lib/contexts/app/index.ts';
  import { translate } from '#lib/i18n/index.ts';
  import EntityAnswers from './EntityAnswers.svelte';
  import { withOutcome } from './outcomeParameter';
  import { rowName } from '../cellText';
  import { choiceValuesOf, columnOf, isRequired } from '../collectionDescription';
  import type { StoredAnswers } from '@openvaa/app-shared';
  import type { ErrorSummaryItem } from '#lib/admin/components/errorSummary/index.ts';
  import type { PickerOption } from '#lib/admin/components/picker/index.ts';
  import type { CollectionTable, DeletionCount, NominationName, RowDeletion } from '#lib/api/adminWriter.ts';
  import type { TranslationKey } from '#types/index.ts';
  import type { ActionResult } from '$app/forms';
  import type { CollectionFormError } from '../collectionForm';
  import type { CollectionFormProps } from './CollectionEditor.type';

  let { collection, row, references, entity, form, listHref, cancelHref, referenceHref, extra }: CollectionFormProps =
    $props();

  // `t` is a stable reference; `locale` is a reactive accessor and is read as `ctx.locale`.
  const ctx = getAppContext();
  const { t } = ctx;

  const uid = $props.id();

  /** The counts of a delete that change something else, and those that stand in its way. */
  const CHANGING_COUNTS: ReadonlyArray<DeletionCount> = [
    'nominations',
    'links',
    'constituencies',
    'scopes',
    'answers',
    'factions',
    'accounts',
    'invitations'
  ];
  const BLOCKING_COUNTS: ReadonlyArray<DeletionCount> = ['strandedNominations', 'soleScopes', 'listedNominations'];
  /** The counts that make a delete ask for the row's name. */
  const GRAVE_COUNTS: ReadonlyArray<DeletionCount> = ['nominations', 'answers', 'accounts'];

  /** The message of each way a save is refused with no field to name. A save never answers `inUse` or `changed` of a delete. */
  const REFUSAL_KEYS = {
    invalid: 'adminApp.collections.editor.refusedValue',
    'not-found': 'adminApp.collections.editor.notFound',
    inUse: 'adminApp.collections.editor.inUse',
    changed: 'adminApp.collections.editor.notFound',
    'parent-required': 'adminApp.nominations.errors.parent',
    shape: 'adminApp.nominations.refusals.shape',
    mode: 'adminApp.invitations.modeRefused'
  } as const satisfies Record<string, TranslationKey>;

  const LOCALE_CODES = projectLocales();
  const localeNames = $derived(projectLocaleNames(ctx.locale));
  const locales = $derived(LOCALE_CODES.map((code) => ({ code, name: localeNames[code] ?? code })));

  /** What each field is filled with when the form is mounted: the posted value after a refused save, else the stored one. The page mounts the form again for every new version, so later props never overwrite what the admin is writing. */
  const initial = untrack(() => {
    const posted = form?.type === 'invalid' ? form.values : undefined;
    return Object.fromEntries(
      [...collection.editor, 'external_id'].map((key) => [
        key,
        posted ? posted[key] : row ? row[columnOf(collection.interchange, key)] : collection.fields[key]?.initial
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
  /** The entries that the answers' controls and the page's own fields refused at the last save. */
  let refusedEntries = $state<Array<ErrorSummaryItem>>([]);
  const summaryItems = $derived([
    ...[...collection.editor, 'external_id'].flatMap((key): Array<ErrorSummaryItem> => {
      const message = errorOn(key);
      return message ? [{ fieldId: controlOf(key), message }] : [];
    }),
    ...errors
      .filter(({ code }) => code === 'invalidImage')
      .map(({ field }) => ({ fieldId: `${imageIdOf(field)}-image-label`, message: errorOn(field)! })),
    ...refusedEntries
  ]);

  const refusal = $derived.by(() => {
    if (form?.type === 'error') return t('adminApp.collections.editor.writeFailed');
    if (form?.type !== 'refused') return undefined;
    if (form.reason === 'nominations')
      return t('adminApp.collections.editor.nominations', { count: form.nominations.total });
    return t(REFUSAL_KEYS[form.reason]);
  });
  const contradicting = $derived(
    form?.type === 'refused' && form.reason === 'nominations' && form.nominations.items.length > 0
      ? form.nominations
      : null
  );

  const name = $derived(row ? rowName(collection, row, { t, locale: ctx.locale, names: references }) : '');

  /** Whether the Confirmed box is ticked. */
  let confirmed = $state(untrack(() => initial.confirmed === true));

  let editor = $state<EditorForm | undefined>();
  let answers = $state<EntityAnswers | undefined>();
  let deleteDialog = $state<ConfirmDialog | undefined>();
  let deleted = false;
  /** What the delete does, as last shown. */
  let deletion = $state<RowDeletion | undefined>();
  /** Why the row is not offered for deletion. */
  let deleteRefusal = $state('');
  let previewing = $state(false);

  function listOf(value: unknown): Array<string> {
    return Array.isArray(value) ? value.map(String) : typeof value === 'string' && value ? [value] : [];
  }

  function textOf(value: unknown): string {
    return typeof value === 'string' || typeof value === 'number' ? String(value) : '';
  }

  function idOf(key: string): string {
    return `${uid}-${key}`;
  }

  /** The id of the image input posted under a name. */
  function imageIdOf(name: string): string {
    return idOf(name.replace('.', '-'));
  }

  /** The control an error summary item moves focus to. */
  function controlOf(key: string): string {
    const field = collection.interchange.fields[key];
    if (field.type === 'localized') return `${idOf(key)}-${LOCALE_CODES[0]}`;
    if (field.type === 'color' && codeOn(key) === 'invalidDark') return `${idOf(key)}-dark`;
    return field.type === 'choiceList' ? `${idOf(key)}-first` : idOf(key);
  }

  function codeOn(key: string): CollectionFormError['code'] | undefined {
    return errors.find(({ field }) => field === key)?.code;
  }

  function errorOn(key: string): string | undefined {
    const code = codeOn(key);
    if (!code) return undefined;
    switch (code) {
      case 'invalidDark':
        return t('adminApp.collections.errors.invalid');
      case 'missingLanguage':
        return t('adminApp.collections.errors.missingLanguage', {
          language: localeNames[LOCALE_CODES[0]] ?? LOCALE_CODES[0]
        });
      case 'misfit':
        return t(collection.fields[key].misfit ?? 'adminApp.collections.errors.invalid');
      case 'tooLong':
        return t('adminApp.collections.errors.tooLong', { max: collection.fields[key].maxLength ?? 0 });
      default:
        return t(`adminApp.collections.errors.${code}`);
    }
  }

  /** The rows a reference can name, by name, without the row itself. */
  function referenceOptions(to: string): Array<PickerOption> {
    const collator = new Intl.Collator(ctx.locale, { numeric: true });
    return Object.entries(references[to] ?? {})
      .filter(([value]) => to !== collection.name || value !== row?.id)
      .map(([value, text]) => ({ value, label: translate(text, ctx.locale) || value }))
      .sort((a, b) => collator.compare(a.label, b.label));
  }

  /** A nomination that contradicts the save, by who is nominated and where. */
  function nominationText({ id, name, constituency }: NominationName): string {
    const nominee = (typeof name === 'string' ? name : translate(name, ctx.locale)) || id;
    const place = translate(constituency, ctx.locale);
    return place ? t('adminApp.collections.editor.nominationIn', { nominee, constituency: place }) : nominee;
  }

  /** A count of a delete; zero for one that its collection does not have. */
  function countOf(deletion: RowDeletion, key: DeletionCount): number {
    return (deletion as Partial<Record<DeletionCount, number>>)[key] ?? 0;
  }

  /** The words of the given counts of a delete, for those that are not zero. */
  function deletionTexts(deletion: RowDeletion, keys: ReadonlyArray<DeletionCount>): Array<string> {
    return keys.flatMap((key) => {
      const text = collection.texts.deletion[key];
      const count = countOf(deletion, key);
      return text && count > 0 ? [t(text, { count })] : [];
    });
  }

  /** Ask what the delete does. Answers whether the row may be deleted; `deleteRefusal` says why not. */
  async function preview(): Promise<boolean> {
    deleteRefusal = '';
    const result = await postAction('previewDelete', {});
    if (result?.type !== 'success' || !result.data) {
      deleteRefusal = refusalOf(result);
      return false;
    }
    const counts = result.data.deletion as RowDeletion;
    deletion = counts;
    deleteRefusal = deletionTexts(counts, BLOCKING_COUNTS).join(' ');
    return !deleteRefusal;
  }

  async function askToDelete(): Promise<void> {
    if (previewing) return;
    previewing = true;
    const offered = await preview();
    previewing = false;
    if (!offered) return;
    await tick();
    deleteDialog?.openModal();
  }

  async function remove(): Promise<string | void> {
    const result = await postAction('delete', { expected: JSON.stringify(deletion) });
    if (result?.type === 'success') {
      deleted = true;
      return;
    }
    if (result?.type === 'failure' && result.data?.reason === 'changed')
      return (await preview()) ? t('adminApp.collections.editor.deleteChanged') : deleteRefusal;
    return refusalOf(result);
  }

  /** Keep a save from leaving out an entry that a control refused, and from being sent with the page's own fields wrong. */
  function checkEntries(): 'invalid' | undefined {
    refusedEntries = [...(extra?.check?.() ?? []), ...(answers?.refusedEntries() ?? [])];
    return refusedEntries.length > 0 ? 'invalid' : undefined;
  }

  /** Why a delete or its preview was refused. */
  function refusalOf(result: ActionResult | null): string {
    const reason = result?.type === 'failure' ? result.data?.reason : undefined;
    if (reason === 'inUse') return t('adminApp.collections.editor.inUse');
    if (reason === 'not-found') return t('adminApp.collections.editor.notFound');
    return t('adminApp.collections.editor.writeFailed');
  }
</script>

{#snippet nominationList()}
  <ul class="ps-lg list-disc" data-testid="{collection.testId}-nominations">
    {#each contradicting!.items as nomination (nomination.id)}
      <li>{nominationText(nomination)}</li>
    {/each}
    {#if contradicting!.total > contradicting!.items.length}
      <li>
        {t('adminApp.collections.editor.moreNominations', {
          count: contradicting!.total - contradicting!.items.length
        })}
      </li>
    {/if}
  </ul>
{/snippet}

<!-- The rows a derived field names, each linked to its page. -->
{#snippet referenceList(key: string)}
  {@const to = collection.interchange.fields[key].reference!.to}
  {@const ids = listOf(row![columnOf(collection.interchange, key)])}
  {#if ids.length > 0}
    <ul class="ps-lg list-disc" aria-labelledby={idOf(key)}>
      {#each ids as id (id)}
        {@const text = translate(references[to]?.[id], ctx.locale) || id}
        <li>
          {#if referenceHref}
            <a class="link" href={referenceHref(to as CollectionTable, id)}>{text}</a>
          {:else}
            {text}
          {/if}
        </li>
      {/each}
    </ul>
  {:else}
    <p>{t('adminApp.collections.editor.none')}</p>
  {/if}
{/snippet}

<!-- bind: keep — editor is a $state single ref; compared again when a control changes without an event, and left once the row is deleted -->
<EditorForm
  bind:this={editor}
  testIdPrefix={collection.testId}
  submitLabel={t(conflict ? 'adminApp.collections.editor.saveAgain' : 'adminApp.collections.editor.save')}
  {cancelHref}
  enctype={collection.entity ? 'multipart/form-data' : undefined}
  check={checkEntries}
  onchange={({ target }) => {
    if (target instanceof HTMLInputElement && target.name === 'confirmed') confirmed = target.checked;
  }}
  version={row ? (conflict ?? row).updated_at : undefined}
  conflict={!!conflict}
  resubmittable={form?.type === 'invalid'}
  saved={form?.type === 'saved'}
  errors={summaryItems}
  {refusal}
  refusalAction={contradicting ? nominationList : undefined}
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
        {#if key === 'confirmed' && entity}
          <VisibilityNote
            name={name || t(collection.entity!.newName)}
            visibility={entity.visibility}
            {confirmed}
            pending={!row || confirmed !== row.confirmed}
            data-testid="{collection.testId}-visibility" />
        {/if}
      {:else if field.type === 'color'}
        <ColorField
          id={shared.id}
          name={key}
          label={shared.label}
          hint={shared.hint}
          value={initial[key] as { normal?: string; dark?: string } | null | undefined}
          error={codeOn(key) === 'invalidDark' ? undefined : shared.error}
          darkError={codeOn(key) === 'invalidDark' ? shared.error : undefined}
          data-testid={testId} />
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

    {#if row}
      {#each collection.derived as key (key)}
        {@const words = collection.fields[key]}
        <div data-testid="{collection.testId}-derived-{key}">
          <h2 class="text-md font-bold" id={idOf(key)}>{t(words.label)}</h2>
          {#if words.hint}<p class="small-info">{t(words.hint)}</p>{/if}
          {@render referenceList(key)}
        </div>
      {/each}
    {/if}

    {#if row && collection.entity && entity}
      <ImageField
        id={imageIdOf('image')}
        name="image"
        label={t(collection.entity.imageLabel)}
        url={entity.imageUrls.image}
        error={errorOn('image')}
        onChange={() => editor?.refresh()}
        data-testid="{collection.testId}-field-image" />
      {#if entity.questions}
        <!-- bind: keep — answers is a $state single ref; asked for the refused entries when the form is saved -->
        <EntityAnswers
          bind:this={answers}
          questions={entity.questions}
          entityType={collection.entity.type}
          answers={(row.answers ?? {}) as StoredAnswers}
          imageUrls={entity.imageUrls}
          id={idOf('answer')}
          errorOf={errorOn}
          onChange={() => editor?.refresh()}
          testId="{collection.testId}-answers" />
      {/if}
    {/if}

    {@render extra?.fields(() => editor?.refresh())}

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

    {#if row}
      <Button
        type="button"
        icon="trash"
        iconPos="left"
        color="warning"
        class="w-auto self-start"
        text={t('adminApp.collections.editor.delete')}
        onclick={askToDelete}
        data-testid="{collection.testId}-delete" />
      <StatusBanner
        mode="alert"
        tone="error"
        message={deleteRefusal}
        data-testid="{collection.testId}-delete-refusal" />
    {/if}
  </div>
</EditorForm>

{#if row}
  <!-- bind: keep — deleteDialog is a $state single ref; opened from the form's Delete -->
  <ConfirmDialog
    bind:this={deleteDialog}
    destructive
    title={t('adminApp.collections.editor.deleteTitle', { name })}
    confirmLabel={t('adminApp.collections.editor.delete')}
    typeToConfirm={deletion && GRAVE_COUNTS.some((key) => countOf(deletion!, key) > 0) ? name : undefined}
    onConfirm={remove}
    onClose={() => {
      if (deleted) editor?.leave(withOutcome(listHref, 'deleted'));
    }}
    confirmTestId="{collection.testId}-delete-confirm">
    <p>{t(collection.texts.deleteBody)}</p>
    {#if deletion}
      <ul class="ps-lg list-disc" data-testid="{collection.testId}-deletion">
        {#each deletionTexts(deletion, CHANGING_COUNTS) as text (text)}
          <li>{text}</li>
        {:else}
          <li>{t('adminApp.collections.editor.deleteAlone')}</li>
        {/each}
      </ul>
    {/if}
  </ConfirmDialog>
{/if}
