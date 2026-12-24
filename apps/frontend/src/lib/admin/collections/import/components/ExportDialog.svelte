<!--@component

# Export dialog

The dialog that exports every row of described collections as one file, built in the browser and saved through its download.

- The export is read from the server when the dialog opens, so the number of images the file leaves out shows before the download.
- Stored text in languages the project does not serve is left out of the file; those languages are named in an info notice before the download.
- The scope sentence states that the file holds the whole project, drafts included, whatever the list's filters show.
- Where the description offers options of what the file holds, each is a checkbox, and a change reads the export again. Without any kind of rows chosen there is nothing to download.
- The format is chosen with radios, Excel (XLSX) first and chosen, unless the description has one format only; the Columns select shows for XLSX and CSV.
- Download file builds the file, starts the download, reports the outcome and closes the dialog, focus returning to the opener. While the file is built (an XLSX export loads its writer then) the dialog holds open with Download loading.
- A failed read or a stored row the format cannot carry is shown in the dialog's error banner, and nothing is downloaded; Download file reads the export again.
- The dialog never navigates, so no View Transition runs while it is open.

### Properties

- `description`: the export.
- `postAction`: posts a form action of the page.
- `locales`: the project's locales, default first.
- `counts`: the number of rows of each collection, by the collection's key.
- Any valid attributes of the `AdminDialog`, `data-testid` included.

### Callbacks

- `onExported`: called with the file's name and format and the action's reply once the download has started.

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
  import { AdminDialog } from '#lib/admin/components/dialog/index.ts';
  import { FormField } from '#lib/admin/components/formField/index.ts';
  import { StatusBanner } from '#lib/admin/components/statusBanner/index.ts';
  import { projectLocaleNames } from '#lib/admin/utils/localeNames.ts';
  import { RadioGroup } from '#lib/components/input/index.ts';
  import { getAppContext } from '#lib/contexts/app/index.ts';
  import { languageList, refusedRowsMessage } from '../importMessages';
  import { downloadBlob, exportBlob, exportFileName } from '../writeExportFile';
  import type { TableExpansion } from '@openvaa/app-shared';
  import type { RadioGroupOption } from '#lib/components/input/index.ts';
  import type { TranslationKey } from '#types/index.ts';
  import type { ActionResult } from '$app/forms';
  import type { TransferFileFormat } from '../importDescription.type';
  import type { ExportedReply, RefusedRow } from '../importPlan.type';
  import type { ExportDialogProps } from './ExportDialog.type';

  let { description, postAction, locales, counts, onExported, ...restProps }: ExportDialogProps = $props();

  // `t` is a stable reference; `locale` is a reactive accessor and is read as `ctx.locale`.
  const ctx = getAppContext();
  const { t } = ctx;
  const uid = $props.id();

  const FORMAT_ID = `${uid}-format`;
  const FORMATS: ReadonlyArray<TransferFileFormat> = ['xlsx', 'csv', 'json'];
  const FORMAT_HINTS: Readonly<Record<TransferFileFormat, TranslationKey>> = {
    xlsx: 'adminApp.import.export.format.xlsxHint',
    csv: 'adminApp.import.export.format.csvHint',
    json: 'adminApp.import.export.format.jsonHint'
  };
  const EXPANSIONS: ReadonlyArray<TableExpansion> = ['default', 'all', 'none'];

  /** An export read from the server: the exported data, the rows the format cannot carry, or a failure. */
  type ExportRead = ExportedReply | { type: 'refusedRows'; items: Array<RefusedRow> } | { type: 'failed' };

  let dialog: AdminDialog | undefined = $state();
  let format = $state<TransferFileFormat>('xlsx');
  let expansion = $state<TableExpansion>('default');
  let chosen = $state<Array<string>>([]);
  let exported = $state.raw<ExportedReply | null>(null);
  let reading: Promise<ExportRead> | null = null;
  let readCount = 0;

  const formats = $derived(description.fileFormats ?? FORMATS);
  const options = $derived(description.exportOptions ?? []);
  const nothingChosen = $derived(
    options.some(({ rows }) => rows) && !options.some(({ key, rows }) => rows && chosen.includes(key))
  );

  const formatOptions: Array<RadioGroupOption<TransferFileFormat>> = $derived(
    formats.map((value) => ({ value, label: t(`adminApp.import.export.format.${value}`) }))
  );

  /** Read the export and open the dialog with the first format and the initial options chosen. */
  export function openModal(): void {
    format = formats[0];
    expansion = 'default';
    chosen = options.filter(({ initial }) => initial).map(({ key }) => key);
    readAgain();
    dialog?.openModal();
  }

  function readAgain(): void {
    exported = null;
    reading = readExport();
  }

  function toggle(key: string, on: boolean): void {
    chosen = on ? [...chosen, key] : chosen.filter((each) => each !== key);
    if (!nothingChosen) readAgain();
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

  /** Build and download the file; a refusal is returned, which keeps the dialog open and shows it. */
  async function download(): Promise<string | void> {
    let read = await (reading ?? readExport());
    if (read.type !== 'exported') {
      reading = readExport();
      read = await reading;
    }
    if (read.type === 'refusedRows')
      return refusedRowsMessage(read.items, {
        t,
        locale: ctx.locale,
        localeNames: projectLocaleNames(ctx.locale),
        description
      });
    if (read.type !== 'exported') return t('adminApp.import.export.failed');
    let fileName: string;
    try {
      const blob = await exportBlob(
        description.format,
        read.document,
        format,
        format === 'json' ? undefined : { locales, expansion }
      );
      fileName = exportFileName(read.projectName, description.fileSlug, format, new Date());
      downloadBlob(blob, fileName);
    } catch {
      return t('adminApp.import.export.failed');
    }
    onExported?.({ fileName, format, reply: read });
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
  {/if}
  {#if formats.length > 1}
    <RadioGroup
      id={FORMAT_ID}
      legend={t('adminApp.import.export.format.legend')}
      name="{uid}-format"
      options={formatOptions}
      bind:selected={format}
      aria-describedby="{FORMAT_ID}-hint"
      radioProps={(value) => ({ id: `${FORMAT_ID}-${value}` })}
      data-testid="admin-export-format">
      {#snippet option(value)}
        <p id="{FORMAT_ID}-hint" class="small-info">{t(FORMAT_HINTS[value])}</p>
      {/snippet}
    </RadioGroup>
  {/if}
  {#if format !== 'json'}
    <FormField
      type="select"
      id="{uid}-expansion"
      label={t('adminApp.import.export.expansion.label')}
      hint={t('adminApp.import.export.expansion.hint')}
      bind:value={expansion}
      data-testid="admin-export-expansion">
      {#each EXPANSIONS as value (value)}
        <option {value}>{t(`adminApp.import.export.expansion.${value}`)}</option>
      {/each}
    </FormField>
  {/if}
  {#if exported && exported.imageCount > 0}
    <StatusBanner
      mode="static"
      tone="info"
      message={t('adminApp.import.export.imagesOmitted', { count: exported.imageCount })}
      data-testid="admin-export-images-omitted" />
  {/if}
  {#if exported?.pendingParents}
    <StatusBanner
      mode="static"
      tone="info"
      message={t('adminApp.entities.transfer.pendingParents', { count: exported.pendingParents })}
      data-testid="admin-export-pending-parents" />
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
</AdminDialog>
