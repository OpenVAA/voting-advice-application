<!--@component

# Collection transfer actions

The Import and Export buttons of a page, with the `CollectionTransferDialogs` they open.

### Properties

- `transfer`: the description of the export and import.
- `testId`: the start of the `data-testid`s.
- `onDone`: called with what was done, in words. A saved import has read the page's data again by then.

### Usage

```tsx
<CollectionTransferActions
  transfer={PROJECT_TRANSFER}
  testId="admin-project-file"
  onDone={(message) => (status = message)} />
```
-->

<script lang="ts">
  import { Button } from '#lib/components/button/index.ts';
  import { getAdminContext } from '#lib/contexts/admin/index.ts';
  import CollectionTransferDialogs from './CollectionTransferDialogs.svelte';
  import type { CollectionTransferActionsProps } from './CollectionTransferActions.type';

  let { transfer, testId, onDone }: CollectionTransferActionsProps = $props();

  // `t` is a stable reference.
  const { t } = getAdminContext();

  let dialogs = $state<CollectionTransferDialogs | undefined>();
</script>

<Button
  type="button"
  icon="upload"
  text={t('adminApp.collections.list.import')}
  onclick={() => dialogs?.openImport()}
  data-testid="{testId}-import" />
<Button
  type="button"
  icon="download"
  text={t('adminApp.collections.list.export')}
  onclick={() => dialogs?.openExport()}
  data-testid="{testId}-export" />

<!-- bind: keep — dialogs is a $state single ref; the buttons open its dialogs imperatively -->
<CollectionTransferDialogs bind:this={dialogs} {transfer} {testId} {onDone} />
