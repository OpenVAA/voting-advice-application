<!--@component

# Collection form

The form of `CollectionEditor`: an `EditorForm` with a `CollectionField` for every field the collection's description names, then the fields it can only show, for a stored entity its image and its answers to the info questions, the external id, and Delete for a stored row.

- A new row's external id may be given, and is made when it is left empty; a stored one is shown read-only.
- A save that stored nominations contradict lists them.
- Delete opens `CollectionDelete`, and a banner below it says why a row is not offered for deletion.
- Beside an entity's Confirmed box stands whether voters see it, or will once the change is saved, and if not why.

### Properties

- `collection`: the description.
- `row`: the stored row, or null for a new one.
- `references`: the names of the rows the fields can refer to.
- `form`: what the last save answered.
- `entity`: for a collection of entities, what its editor is given besides the row.
- `listHref`: where a delete goes.
- `createdHref`: the address of the page that opens after the row was created, by its id; the list when absent.
- `cancelHref`: where Cancel goes.
- `referenceHref`: the address of the page of a row that a derived field names.
- `extra`: fields of the page's own, above the external id.
-->

<script lang="ts">
  import { untrack } from 'svelte';
  import { EditorForm } from '#lib/admin/components/editorForm/index.ts';
  import { FormField } from '#lib/admin/components/formField/index.ts';
  import { ImageField } from '#lib/admin/components/imageField/index.ts';
  import { sortedOptions } from '#lib/admin/components/picker/index.ts';
  import { StatusBanner } from '#lib/admin/components/statusBanner/index.ts';
  import { VisibilityNote } from '#lib/admin/components/visibilityNote/index.ts';
  import { projectLocaleNames, projectLocales } from '#lib/admin/utils/localeNames.ts';
  import { redirectOnSuccess } from '#lib/commands/index.ts';
  import { Button } from '#lib/components/button/index.ts';
  import { getAdminContext } from '#lib/contexts/admin/index.ts';
  import { translate } from '#lib/i18n/index.ts';
  import CollectionDelete from './CollectionDelete.svelte';
  import CollectionField from './CollectionField.svelte';
  import EntityAnswers from './EntityAnswers.svelte';
  import { rowName } from '../cellText';
  import { columnOf } from '../collectionDescription';
  import { readCollectionForm } from '../collectionForm';
  import { readEntityForm } from '../entityForm';
  import { withOutcome } from '../withOutcome';
  import type { StoredAnswers } from '@openvaa/app-shared';
  import type { EditorSave } from '#lib/admin/components/editorForm/index.ts';
  import type { ErrorSummaryItem } from '#lib/admin/components/errorSummary/index.ts';
  import type { PickerOption } from '#lib/admin/components/picker/index.ts';
  import type { CollectionName, NominationName } from '#lib/api/adminWriter.ts';
  import type { AdminCommands } from '#lib/commands/admin/adminCommands.type.ts';
  import type { TranslationKey } from '#types/index.ts';
  import type { CollectionFormError } from '../collectionForm';
  import type { CollectionFormProps } from './CollectionEditor.type';

  let {
    collection,
    row,
    references,
    entity,
    form,
    listHref,
    createdHref = () => listHref,
    cancelHref,
    referenceHref,
    extra
  }: CollectionFormProps = $props();

  // `t`, `track` and `commands` are stable references; `locale` is a reactive accessor and is read as `ctx.locale`.
  const ctx = getAdminContext();
  const { t, track, commands } = ctx;

  /** The collections a row is added to from this form alone. */
  type CreatedCollection = Parameters<AdminCommands['createRow']>[0]['collection'];

  const uid = $props.id();

  /** The message of each way a save is refused with no field to name. */
  const REFUSAL_KEYS = {
    invalid: 'adminApp.collections.editor.refusedValue',
    'not-found': 'adminApp.collections.editor.notFound',
    'storage-full': 'adminApp.common.storageFull',
    'parent-required': 'adminApp.nominations.errors.parent',
    'parent-unconfirmed': 'adminApp.nominations.refusals.parentUnconfirmed',
    shape: 'adminApp.nominations.refusals.shape',
    mode: 'adminApp.invitations.modeRefused',
    'contestant-limit': 'adminApp.common.contestantLimit'
  } as const satisfies Record<string, TranslationKey>;

  const LOCALE_CODES = projectLocales();
  const localeNames = $derived(projectLocaleNames(ctx.locale));
  const locales = $derived(LOCALE_CODES.map((code) => ({ code, name: localeNames[code] ?? code })));

  /** What each field is filled with when the form is mounted: the entered value after a refused save, else the stored one. The page mounts the form again for every new version, so later props never overwrite what the admin is writing. */
  const initial = untrack(() => {
    const entered = form?.type === 'invalid' ? form.values : undefined;
    return Object.fromEntries(
      [...collection.editor, 'external_id'].map((key) => [
        key,
        entered ? entered[key] : row ? row[columnOf(collection.interchange, key)] : collection.fields[key]?.initial
      ])
    );
  });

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
  let deletion = $state<CollectionDelete | undefined>();
  /** Why the row is not offered for deletion. */
  let deleteRefusal = $state('');

  function idOf(key: string): string {
    return `${uid}-${key}`;
  }

  /** The id of the image input of a name. */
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
    const options = Object.entries(references[to] ?? {})
      .filter(([value]) => to !== collection.name || value !== row?.id)
      .map(([value, text]) => ({ value, label: translate(text, ctx.locale) || value }));
    return sortedOptions(options, ctx.locale);
  }

  /** A nomination that contradicts the save, by who is nominated and where. */
  function nominationText({ id, name, constituency }: NominationName): string {
    const nominee = (typeof name === 'string' ? name : translate(name, ctx.locale)) || id;
    const place = translate(constituency, ctx.locale);
    return place ? t('adminApp.collections.editor.nominationIn', { nominee, constituency: place }) : nominee;
  }

  /** Keep a save from leaving out an entry that a control refused, and from being sent with the page's own fields wrong. */
  function checkEntries(): 'invalid' | undefined {
    refusedEntries = [...(extra?.check?.() ?? []), ...(answers?.refusedEntries() ?? [])];
    return refusedEntries.length > 0 ? 'invalid' : undefined;
  }

  /** Save the row, or create it and open the page that follows. */
  async function save(fields: FormData, { version }: Parameters<EditorSave>[1]): ReturnType<EditorSave> {
    const values = readCollectionForm(collection, fields, LOCALE_CODES);
    if (row)
      return commands.saveRow({
        collection: collection.name,
        id: row.id,
        expectedVersion: version,
        values,
        ...(collection.entity && readEntityForm(fields))
      });
    if (extra) return extra.create(values);
    return redirectOnSuccess(
      // reason: a contestant is created with its page's own fields, never here
      await commands.createRow({ collection: collection.name as CreatedCollection, values }),
      ({ id }) => withOutcome(createdHref(id), 'created')
    );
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
  {@const ids = (row![columnOf(collection.interchange, key)] ?? []) as Array<string>}
  {#if ids.length > 0}
    <ul class="ps-lg list-disc" aria-labelledby={idOf(key)}>
      {#each ids as id (id)}
        {@const text = translate(references[to]?.[id], ctx.locale) || id}
        <li>
          {#if referenceHref}
            <a class="link" href={referenceHref(to as CollectionName, id)}>{text}</a>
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
  {save}
  testIdPrefix={collection.testId}
  submitLabel={t(conflict ? 'adminApp.collections.editor.saveAgain' : 'adminApp.collections.editor.save')}
  {cancelHref}
  check={checkEntries}
  onchange={({ target }) => {
    if (target instanceof HTMLInputElement && target.name === 'confirmed') confirmed = target.checked;
  }}
  version={row ? (conflict ?? row).updated_at : undefined}
  conflict={!!conflict}
  edits={extra?.edits}
  resubmittable={form?.type === 'invalid'}
  saved={form?.type === 'saved'}
  errors={summaryItems}
  {refusal}
  refusalAction={contradicting ? nominationList : undefined}
  reply={form}
  status={form?.type === 'saved' ? { message: t('adminApp.collections.editor.saved') } : undefined}>
  <div class="gap-lg flex flex-col">
    {#each collection.editor as key (key)}
      {@const field = collection.interchange.fields[key]}
      <CollectionField
        id={idOf(key)}
        name={key}
        {field}
        words={collection.fields[key]}
        initial={initial[key]}
        options={field.reference && referenceOptions(field.reference.to)}
        {locales}
        error={errorOn(key)}
        errorInDark={codeOn(key) === 'invalidDark'}
        data-testid="{collection.testId}-field-{key}" />
      {#if key === 'confirmed' && entity}
        <VisibilityNote
          name={name || t(collection.entity!.newName)}
          visibility={entity.visibility}
          {confirmed}
          prospective={!row || confirmed !== row.confirmed}
          data-testid="{collection.testId}-visibility" />
        {#if row?.confirmed && !confirmed && entity.confirmedUnder > 0}
          <p role="status" data-testid="{collection.testId}-also-unconfirms">
            {t('adminApp.nominations.alsoUnconfirms', { count: entity.confirmedUnder })}
          </p>
        {/if}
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
        tools={collection.entity.type === 'candidate' ? undefined : ['rotate', 'crop', 'background']}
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

    {@render extra?.fields()}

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
      value={(initial.external_id ?? '') as string}
      readonly={!!row?.external_id}
      data-testid="{collection.testId}-field-external_id" />

    {#if row}
      <Button
        type="button"
        icon="trash"
        color="warning"
        class="self-start"
        text={t('adminApp.collections.editor.delete')}
        onclick={() => deletion?.ask()}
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
  <!-- bind: keep — deletion is a $state single ref; the form's Delete asks it, and the banner above it shows why a row is not offered -->
  <CollectionDelete
    bind:this={deletion}
    {collection}
    id={row.id}
    rowName={name}
    bind:refusal={deleteRefusal}
    onDeleted={() => {
      track('adminRow_saved', { collection: collection.name, action: 'delete' });
      editor?.leave(withOutcome(listHref, 'deleted'));
    }} />
{/if}
