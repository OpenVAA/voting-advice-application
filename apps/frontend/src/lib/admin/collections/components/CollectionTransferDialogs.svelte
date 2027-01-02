<!--@component

# Collection transfer dialogs

The Import and Export dialogs of a page. A page that has Import and Export among the secondary actions of its `AdminPage` mounts this and gives its instance to `transferTools`; `CollectionTransferActions` has the buttons too.

### Properties

- `transfer`: the description of the export and import.
- `testId`: the start of the `data-testid`s.
- `onDone`: called with what was done, in words. A saved import has read the page's data again by then.

### Methods

- `openImport()`, `openExport()`: open the dialogs.

### Tracking events

- `adminRows_exported`: sent with the `transfer` and the file `format` once the download has started.
- `adminRows_imported`: sent with the `transfer` and the numbers of rows `created` and `updated` when the commit succeeds.

### Usage

```tsx
<CollectionTransferDialogs
  bind:this={transferDialogs}
  transfer={ENTITY_TRANSFER}
  testId="admin-contestants"
  onDone={(message) => (status = message)} />
```
-->

<script lang="ts">
  import { projectLocales } from '#lib/admin/utils/localeNames.ts';
  import { getAdminContext } from '#lib/contexts/admin/index.ts';
  import { refreshAll } from '$app/navigation';
  import { ExportDialog, ImportDialog } from '../import/components';
  import type { CollectionTransferDialogsProps } from './CollectionTransferDialogs.type';

  let { transfer, testId, onDone }: CollectionTransferDialogsProps = $props();

  // `t` and `track` are stable references.
  const { t, track } = getAdminContext();
  const locales = projectLocales();

  let importDialog = $state<ImportDialog | undefined>();
  let exportDialog = $state<ExportDialog | undefined>();

  export function openImport(): void {
    importDialog?.openModal();
  }

  export function openExport(): void {
    exportDialog?.openModal();
  }
</script>

<!-- bind: keep — importDialog is a $state single ref; Import opens it imperatively -->
<ImportDialog
  bind:this={importDialog}
  description={transfer}
  {locales}
  defaultLocale={locales[0]}
  onImported={async ({ created, updated }) => {
    track('adminRows_imported', { transfer: transfer.fileSlug, created, updated });
    await refreshAll();
    onDone(t('adminApp.collections.list.imported', { created, updated }));
  }}
  data-testid="{testId}-import-dialog" />

<!-- bind: keep — exportDialog is a $state single ref; Export opens it imperatively -->
<ExportDialog
  bind:this={exportDialog}
  description={transfer}
  {locales}
  counts={{}}
  onExported={({ fileName, fileFormat }) => {
    track('adminRows_exported', { transfer: transfer.fileSlug, format: fileFormat });
    onDone(t('adminApp.collections.list.exported', { fileName }));
  }}
  data-testid="{testId}-export-dialog" />
