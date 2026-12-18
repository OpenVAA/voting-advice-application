<!--@component

# Export dialog

The dialog that exports every category and question of the project as one file, built in the browser and saved through its download.

- The export is read from the server when the dialog opens, so the number of images the file leaves out shows before the download.
- Stored text in languages the project does not serve is left out of the file; those languages are named in an info notice before the download.
- The scope sentence states that the file holds the whole project, drafts included, whatever the list's filters show.
- The format is chosen with radios, Excel (XLSX) first and chosen; the Columns select shows for XLSX and CSV.
- Download file builds the file, starts the download, reports the outcome and closes the dialog, focus returning to the opener. While the file is built (an XLSX export loads its writer then) the dialog holds open with Download loading.
- A failed read or a stored row the format cannot carry is shown in the dialog's error banner, and nothing is downloaded; Download file reads the export again.
- The dialog never navigates, so no View Transition runs while it is open.

### Properties

- `postAction`: posts a form action of the questions page.
- `locales`: the project's locales, default first.
- `counts`: the project's numbers of categories and questions.
- Any valid attributes of the `AdminDialog`, `data-testid` included.

### Callbacks

- `onExported`: called with the file's name, its counts and the images it leaves out once the download has started.

### Bindable functions

- `openModal`: reads the export and opens the dialog.

### Usage

```tsx
<ExportDialog
  bind:this={exportDialog}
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
  import { issueMessage, languageList } from '../importMessages';
  import { downloadBlob, exportBlob, exportFileName } from '../writeExportFile';
  import type { InterchangeErrorCode, QuestionTableExpansion } from '@openvaa/app-shared';
  import type { RadioGroupOption } from '#lib/components/input/index.ts';
  import type { TranslationKey } from '#types/index.ts';
  import type { ImportActionReply } from '../importSession.svelte';
  import type { ExportDialogProps, ExportedQuestions, ExportFormat } from './ExportDialog.type';

  let { postAction, locales, counts, onExported, ...restProps }: ExportDialogProps = $props();

  // `t` is a stable reference; `locale` is a reactive accessor and is read as `ctx.locale`.
  const ctx = getAppContext();
  const { t } = ctx;
  const uid = $props.id();

  const FORMAT_ID = `${uid}-format`;
  const FORMATS: ReadonlyArray<ExportFormat> = ['xlsx', 'csv', 'json'];
  const FORMAT_HINTS: Readonly<Record<ExportFormat, TranslationKey>> = {
    xlsx: 'adminApp.import.export.format.xlsxHint',
    csv: 'adminApp.import.export.format.csvHint',
    json: 'adminApp.import.export.format.jsonHint'
  };
  const EXPANSIONS: ReadonlyArray<QuestionTableExpansion> = ['default', 'all', 'none'];

  /** An export read from the server: the exported data, the rows the format cannot carry, or a failure. */
  type ExportRead =
    | ({ type: 'exported' } & ExportedQuestions)
    | { type: 'refusedRows'; items: Array<{ kind: string; code: string }> }
    | { type: 'failed' };

  let dialog: AdminDialog | undefined = $state();
  let format = $state<ExportFormat>('xlsx');
  let expansion = $state<QuestionTableExpansion>('default');
  let exported = $state.raw<ExportedQuestions | null>(null);
  let reading: Promise<ExportRead> | null = null;
  let readCount = 0;

  const formatOptions: Array<RadioGroupOption<ExportFormat>> = $derived(
    FORMATS.map((value) => ({ value, label: t(`adminApp.import.export.format.${value}`) }))
  );

  /** Read the export and open the dialog with XLSX chosen. */
  export function openModal(): void {
    format = 'xlsx';
    expansion = 'default';
    exported = null;
    reading = readExport();
    dialog?.openModal();
  }

  /** Post the export, keeping its data when it is the newest read. */
  async function readExport(): Promise<ExportRead> {
    const count = ++readCount;
    const read = exportReadOf(await postAction('exportQuestions', {}));
    if (count === readCount && read.type === 'exported') exported = read;
    return read;
  }

  function exportReadOf(reply: ImportActionReply | null): ExportRead {
    if (reply?.type === 'success' && reply.data?.type === 'exported')
      return { type: 'exported', ...(reply.data as unknown as ExportedQuestions) };
    if (reply?.type === 'failure' && reply.data?.type === 'refusedRows' && Array.isArray(reply.data.items))
      return { type: 'refusedRows', items: reply.data.items as Array<{ kind: string; code: string }> };
    return { type: 'failed' };
  }

  /** Build and download the file; a refusal is returned, which keeps the dialog open and shows it. */
  async function download(): Promise<string | void> {
    let read = await (reading ?? readExport());
    if (read.type !== 'exported') {
      reading = readExport();
      read = await reading;
    }
    if (read.type === 'refusedRows') return refusedRowsMessage(read.items);
    if (read.type !== 'exported') return t('adminApp.import.export.failed');
    let fileName: string;
    try {
      const blob = await exportBlob(read.document, format, format === 'json' ? undefined : { locales, expansion });
      fileName = exportFileName(read.projectName, format, new Date());
      downloadBlob(blob, fileName);
    } catch {
      return t('adminApp.import.export.failed');
    }
    onExported?.({ fileName, categories: read.categories, questions: read.questions, imageCount: read.imageCount });
  }

  /** The refusal of an export whose stored rows the format cannot carry: how many of each kind, and why. */
  function refusedRowsMessage(items: Array<{ kind: string; code: string }>): string {
    const numberFormat = new Intl.NumberFormat(ctx.locale);
    const groups = (['category', 'question'] as const)
      .map((kind) => ({ kind, count: items.filter((item) => item.kind === kind).length }))
      .filter(({ count }) => count > 0)
      .map(
        ({ kind, count }) =>
          `${numberFormat.format(count)} ${t(
            kind === 'category' ? 'adminApp.import.row.collectionCategories' : 'adminApp.import.row.collectionQuestions'
          )}`
      );
    const messageContext = { t, locale: ctx.locale, localeNames: projectLocaleNames(ctx.locale) };
    const reasons = [...new Set(items.map(({ code }) => code))].map((code) =>
      code === 'missing_external_id'
        ? t('adminApp.import.issues.empty_external_id')
        : code === 'unresolved_reference'
          ? t('adminApp.import.issues.unknown')
          : issueMessage({ code: code as InterchangeErrorCode, path: [] }, messageContext)
    );
    return t('adminApp.import.export.refusedRows', {
      items: new Intl.ListFormat(ctx.locale, { type: 'conjunction' }).format(groups),
      reason: reasons.join(' ')
    });
  }
</script>

<!-- bind: keep — dialog is a $state single ref; openModal reads the export, then opens it -->
<AdminDialog
  bind:this={dialog}
  {...restProps}
  title={t('adminApp.import.export.title')}
  confirmLabel={t('adminApp.import.export.download')}
  confirmTestId="admin-export-download"
  autofocusId="{FORMAT_ID}-xlsx"
  onConfirm={download}>
  <p>{t('adminApp.import.export.scope', { categories: counts.categories, questions: counts.questions })}</p>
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
