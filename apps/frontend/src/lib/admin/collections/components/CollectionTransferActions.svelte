<!--@component

# Collection transfer actions

The Import and Export buttons of a page and the dialogs they open. The page's server file has the transfer's three actions, as `transferActions` makes them.

### Properties

- `transfer`: the description of the export and import.
- `testId`: the start of the `data-testid`s.
- `onDone`: called with what was done, in words. A saved import has read the page's data again by then.

### Tracking events

- `adminRows_exported`: sent with the `transfer` and the file `format` once the download has started.
- `adminRows_imported`: sent with the `transfer` and the numbers of rows `created` and `updated` when the commit succeeds.

### Usage

```tsx
<CollectionTransferActions
  transfer={ENTITY_TRANSFER}
  testId="admin-contestants"
  onDone={(message) => (status = message)} />
```
-->

<script lang="ts">
  import { projectLocales } from '#lib/admin/utils/localeNames.ts';
  import { postAction } from '#lib/admin/utils/postAction.ts';
  import { Button } from '#lib/components/button/index.ts';
  import { getAppContext } from '#lib/contexts/app/index.ts';
  import { refreshAll } from '$app/navigation';
  import { ExportDialog, ImportDialog } from '../import/components';
  import type { CollectionTransferActionsProps } from './CollectionTransferActions.type';

  let { transfer, testId, onDone }: CollectionTransferActionsProps = $props();

  const { t, track } = getAppContext();
  const locales = projectLocales();

  let importDialog = $state<ImportDialog | undefined>();
  let exportDialog = $state<ExportDialog | undefined>();
</script>

<Button
  type="button"
  icon="upload"
  iconPos="left"
  class="w-auto"
  text={t('adminApp.collections.list.import')}
  onclick={() => importDialog?.openModal()}
  data-testid="{testId}-import" />
<Button
  type="button"
  icon="download"
  iconPos="left"
  class="w-auto"
  text={t('adminApp.collections.list.export')}
  onclick={() => exportDialog?.openModal()}
  data-testid="{testId}-export" />

<!-- bind: keep — importDialog is a $state single ref; Import opens it imperatively -->
<ImportDialog
  bind:this={importDialog}
  description={transfer}
  {postAction}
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
  {postAction}
  {locales}
  counts={{}}
  onExported={({ fileName, fileFormat }) => {
    track('adminRows_exported', { transfer: transfer.fileSlug, format: fileFormat });
    onDone(t('adminApp.collections.list.exported', { fileName }));
  }}
  data-testid="{testId}-export-dialog" />
