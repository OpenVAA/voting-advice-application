<!--@component

# Export dialog

The dialog that exports every row of described collections as one file, built in the browser and saved through its download.

- The export is read from the server when the dialog opens, so the number of images the file leaves out shows before the download.
- Stored text in languages the project does not serve is left out of the file; those languages are named in an info notice before the download.
- The scope sentence states that the file holds the whole project, drafts included, whatever the list's filters show.
- Answers and nominations that the file leaves out are counted in info notices as well.
- A file with more rows than one import takes is warned of before the download, and one with more bytes after it, which keeps the dialog open.
- Where the description offers options of what the file holds, each is a checkbox, and a change reads the export again. Without any kind of rows chosen Download file is disabled, with the reason shown and linked.
- The file format is chosen with radios, Excel (XLSX) first and chosen, CSV left out where the description has a workbook; the Columns select shows for XLSX and CSV, and offers a workbook's common columns or all of them.
- Download file builds the file, starts the download, reports the outcome and closes the dialog unless the file is too large to import, focus returning to the opener. While the file is built (an XLSX export loads its writer then) the dialog holds open with Download loading.
- A failed read or a stored row the format cannot carry is shown in the dialog's error banner, and nothing is downloaded; Download file reads the export again.
- The dialog never navigates, so no View Transition runs while it is open.

### Properties

- `description`: the export.
- `postAction`: posts a form action of the page.
- `locales`: the project's locales, default first.
- `counts`: the numbers of rows that the scope sentence states, by its message parameter.
- Any valid attributes of the `AdminDialog`, `data-testid` included.

### Callbacks

- `onExported`: called with the file's name and file format and the action's reply once the download has started.

### Bindable functions

- `openModal`: reads the export and opens the dialog.

### Usage

```tsx
<ExportDialog
  bind:this={exportDialog}
  description={QUESTION_TRANSFER}
  {postAction}
  locales={projectLocales()}
  counts={{ categories: 3, questions: 24 }}
  onExported={showExported}
  data-testid="admin-export-dialog" />
```
-->

<script lang="ts">
  import { collectionsOf } from '@openvaa/app-shared';
  import { AdminDialog } from '#lib/admin/components/dialog/index.ts';
  import { FormField } from '#lib/admin/components/formField/index.ts';
  import { StatusBanner } from '#lib/admin/components/statusBanner/index.ts';
  import { projectLocaleNames } from '#lib/admin/utils/localeNames.ts';
  import { RadioGroup } from '#lib/components/input/index.ts';
  import { getAppContext } from '#lib/contexts/app/index.ts';
  import { languageList, refusedRowsMessage } from '../importMessages';
  import { IMPORT_LIMITS } from '../readImportFile';
  import { downloadBlob, exportBlob, exportFileName } from '../writeExportFile';
  import type { TableExpansion } from '@openvaa/app-shared';
  import type { RadioGroupOption } from '#lib/components/input/index.ts';
  import type { TranslationKey } from '#types/index.ts';
  import type { ActionResult } from '$app/forms';
  import type { TransferFileFormat } from '../importDescription.type';
  import type { ImportMessageContext } from '../importMessages';
  import type { ExportedReply, RefusedRow } from '../importPlan.type';
  import type { ExportDialogProps } from './ExportDialog.type';

  let { description, postAction, locales, counts, onExported, ...restProps }: ExportDialogProps = $props();

  // `t` is a stable reference; `locale` is a reactive accessor and is read as `ctx.locale`.
  const ctx = getAppContext();
  const { t } = ctx;
  const uid = $props.id();

  const FORMAT_ID = `${uid}-format`;
  const REASON_ID = `${uid}-reason`;
  const FORMATS: ReadonlyArray<TransferFileFormat> = ['xlsx', 'csv', 'json'];
  const FORMAT_HINTS: Readonly<Record<TransferFileFormat, TranslationKey>> = {
    xlsx: 'adminApp.import.export.format.xlsxHint',
    csv: 'adminApp.import.export.format.csvHint',
    json: 'adminApp.import.export.format.jsonHint'
  };
  const EXPANSIONS = ['default', 'all', 'none'] as const satisfies ReadonlyArray<TableExpansion>;

  /** An export read from the server: the exported data, the rows the format cannot carry, or a failure. */
  type ExportRead = ExportedReply | { type: 'refusedRows'; items: Array<RefusedRow> } | { type: 'failed' };

  let dialog: AdminDialog | undefined = $state();
  let fileFormat = $state<TransferFileFormat>('xlsx');
  let expansion = $state<TableExpansion>('default');
  let chosen = $state<Array<string>>([]);
  let exported = $state.raw<ExportedReply | null>(null);
  let reading: Promise<ExportRead> | null = null;
  let readCount = 0;
  /** The file format and columns of the downloaded file that is too large to import. */
  let tooLarge = $state<{ fileFormat: TransferFileFormat; expansion: TableExpansion } | null>(null);

  const workbook = $derived(description.workbook);
  const formats = $derived(FORMATS.filter((value) => !workbook || value !== 'csv'));
  const messageContext: ImportMessageContext = $derived({
    t,
    locale: ctx.locale,
    localeNames: projectLocaleNames(ctx.locale),
    description
  });
  const limits = $derived(description.limits ?? IMPORT_LIMITS);
  const rowCount = $derived(exported ? rowsIn(exported.document) : 0);
  const showTooLarge = $derived(tooLarge?.fileFormat === fileFormat && tooLarge.expansion === expansion);
  const options = $derived(description.exportOptions ?? []);
  const nothingChosen = $derived(
    options.some(({ rows }) => rows) && !options.some(({ key, rows }) => rows && chosen.includes(key))
  );

  const formatOptions: Array<RadioGroupOption<TransferFileFormat>> = $derived(
    formats.map((value) => ({ value, label: t(`adminApp.import.export.format.${value}`) }))
  );

  /** Read the export and open the dialog with the first format and the initial options chosen. */
  export function openModal(): void {
    fileFormat = formats[0];
    expansion = 'default';
    chosen = options.filter(({ initial }) => initial).map(({ key }) => key);
    readAgain();
    dialog?.openModal();
  }

  function readAgain(): void {
    exported = null;
    tooLarge = null;
    reading = readExport();
  }

  function toggle(key: string, on: boolean): void {
    chosen = on ? [...chosen, key] : chosen.filter((each) => each !== key);
    if (!nothingChosen) readAgain();
  }

  /** The number of rows of a document's collections. */
  function rowsIn(document: object): number {
    const rows = document as Readonly<Record<string, ReadonlyArray<unknown> | undefined>>;
    return collectionsOf(description.format).reduce((sum, [name]) => sum + (rows[name]?.length ?? 0), 0);
  }

  /** Post the export, keeping its data when it is the newest read. */
  async function readExport(): Promise<ExportRead> {
    const count = ++readCount;
    const read = exportReadOf(
      await postAction(description.actions.export, {
        ...(options.length ? { options: JSON.stringify(chosen) } : {})
      })
    );
    if (count === readCount && read.type === 'exported') exported = read;
    return read;
  }

  function exportReadOf(reply: ActionResult | null): ExportRead {
    if (reply?.type === 'success' && reply.data?.type === 'exported') return reply.data as ExportedReply;
    if (reply?.type === 'failure' && reply.data?.type === 'refusedRows' && Array.isArray(reply.data.items))
      return { type: 'refusedRows', items: reply.data.items };
    return { type: 'failed' };
  }

  /** Build and download the file. A refusal is returned, which the dialog shows, and `false` for a file too large to import, whose warning keeps the dialog open. */
  async function download(): Promise<string | false | void> {
    let read = await (reading ?? readExport());
    if (read.type !== 'exported') {
      reading = readExport();
      read = await reading;
    }
    if (read.type === 'refusedRows') return refusedRowsMessage(read.items, messageContext);
    if (read.type !== 'exported') return t('adminApp.import.export.failed');
    const built = { fileFormat, expansion };
    let fileName: string;
    let size: number;
    try {
      const blob =
        workbook && fileFormat === 'xlsx'
          ? await workbook.write(read.document, messageContext, { locales, extended: expansion === 'all' })
          : await exportBlob(
              description.format,
              read.document,
              fileFormat,
              fileFormat === 'json' ? undefined : { locales, expansion }
            );
      size = blob.size;
      fileName = exportFileName(read.projectName, description.fileSlug, built.fileFormat, new Date());
      downloadBlob(blob, fileName);
    } catch {
      return t('adminApp.import.export.failed');
    }
    onExported?.({ fileName, fileFormat: built.fileFormat, reply: read });
    if (size <= limits.maxBytes) return;
    tooLarge = built;
    return false;
  }
</script>

<!-- bind: keep — dialog is a $state single ref; openModal reads the export, then opens it -->
<AdminDialog
  bind:this={dialog}
  {...restProps}
  title={t(description.texts.sentences.exportTitle)}
  confirmLabel={t('adminApp.import.export.download')}
  confirmTestId="admin-export-download"
  autofocusId={options.length ? `${uid}-option-${options[0].key}` : `${FORMAT_ID}-${formats[0]}`}
  confirmDisabled={nothingChosen}
  confirmDisabledReasonId={REASON_ID}
  onConfirm={download}>
  <p>{t(description.texts.sentences.exportScope, counts)}</p>
  {#if options.length}
    <fieldset class="gap-sm flex flex-col" data-testid="admin-export-options">
      <legend class="mb-sm font-bold">{t('adminApp.import.export.options')}</legend>
      {#each options as { key, label, hint } (key)}
        <FormField
          type="checkbox"
          id="{uid}-option-{key}"
          label={t(label)}
          hint={hint ? t(hint) : undefined}
          checked={chosen.includes(key)}
          onchange={(event) => toggle(key, (event.currentTarget as HTMLInputElement).checked)}
          data-testid="admin-export-option-{key}" />
      {/each}
    </fieldset>
    {#if nothingChosen}
      <p id={REASON_ID} class="small-info">{t('adminApp.import.export.reasonNothingChosen')}</p>
    {/if}
  {/if}
  {#if formats.length > 1}
    <RadioGroup
      id={FORMAT_ID}
      legend={t('adminApp.import.export.format.legend')}
      name="{uid}-format"
      options={formatOptions}
      bind:selected={fileFormat}
      aria-describedby="{FORMAT_ID}-hint"
      radioProps={(value) => ({ id: `${FORMAT_ID}-${value}` })}
      data-testid="admin-export-format">
      {#snippet option(value)}
        <p id="{FORMAT_ID}-hint" class="small-info">
          {t(value === 'xlsx' && workbook ? workbook.formatHint : FORMAT_HINTS[value])}
        </p>
      {/snippet}
    </RadioGroup>
  {/if}
  {#if fileFormat !== 'json'}
    <FormField
      type="select"
      id="{uid}-expansion"
      label={t('adminApp.import.export.expansion.label')}
      hint={t(workbook?.columns.hint ?? 'adminApp.import.export.expansion.hint')}
      bind:value={expansion}
      data-testid="admin-export-expansion">
      {#if workbook}
        <option value="default">{t(workbook.columns.common)}</option>
        <option value="all">{t(workbook.columns.all)}</option>
      {:else}
        {#each EXPANSIONS as value (value)}
          <option {value}>{t(`adminApp.import.export.expansion.${value}`)}</option>
        {/each}
      {/if}
    </FormField>
  {/if}
  {#if exported && exported.imageCount > 0}
    <StatusBanner
      mode="static"
      tone="info"
      message={t('adminApp.import.export.imagesOmitted', { count: exported.imageCount })}
      data-testid="admin-export-images-omitted" />
  {/if}
  {#if exported?.pendingParents && description.texts.pendingParents}
    <StatusBanner
      mode="static"
      tone="info"
      message={t(description.texts.pendingParents, { count: exported.pendingParents })}
      data-testid="admin-export-pending-parents" />
  {/if}
  {#if exported?.answersOmitted}
    <StatusBanner
      mode="static"
      tone="info"
      message={t('adminApp.import.export.answersOmitted', { count: exported.answersOmitted })}
      data-testid="admin-export-answers-omitted" />
  {/if}
  {#if exported && exported.unservedLocales?.length}
    <StatusBanner
      mode="static"
      tone="info"
      message={t('adminApp.import.export.unservedLocales', {
        languages: languageList(exported.unservedLocales, {
          locale: ctx.locale,
          localeNames: projectLocaleNames(ctx.locale)
        })
      })}
      data-testid="admin-export-unserved-locales" />
  {/if}
  {#if rowCount > limits.maxRows}
    <StatusBanner
      mode="static"
      tone="warning"
      message={t('adminApp.import.export.tooManyRows', { count: rowCount, maxRows: limits.maxRows })}
      data-testid="admin-export-too-many-rows" />
  {/if}
  {#if showTooLarge}
    <StatusBanner
      mode="alert"
      tone="warning"
      message={t('adminApp.import.export.tooLarge', { maxMb: limits.maxBytes / 1024 / 1024 })}
      data-testid="admin-export-too-large" />
  {/if}
</AdminDialog>
