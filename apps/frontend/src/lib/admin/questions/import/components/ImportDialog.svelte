<!--@component

# Question import dialog

The dialog that imports categories and questions from a file: the shared `ImportDialog` over the question description.

### Properties

- The properties of the shared `ImportDialog`, apart from `description`.

### Events

- `adminQuestions_imported`: sent with the numbers of rows `created` and `updated` when the commit succeeds.

### Bindable functions

- `openModal`: opens the dialog on its first step.

### Usage

```tsx
<ImportDialog
  bind:this={importDialog}
  {postAction}
  locales={projectLocales()}
  defaultLocale={getDefaultLocale()}
  onImported={refreshList}
  data-testid="admin-import-dialog" />
```
-->

<script lang="ts">
  import { ImportDialog } from '#lib/admin/collections/import/components/index.ts';
  import { getAppContext } from '#lib/contexts/app/index.ts';
  import { QUESTION_TRANSFER } from '../questionTransfer';
  import type { ImportResult } from '#lib/admin/collections/import/importSession.svelte.ts';
  import type { ImportDialogProps } from './ImportDialog.type';

  let { onImported, ...restProps }: ImportDialogProps = $props();

  // `track` is a stable reference.
  const { track } = getAppContext();

  let dialog: ImportDialog | undefined = $state();

  /** Open the dialog on its first step. */
  export function openModal(): void {
    dialog?.openModal();
  }

  function handleImported(result: ImportResult): void {
    track('adminQuestions_imported', { created: result.created, updated: result.updated });
    onImported?.(result);
  }
</script>

<!-- bind: keep — dialog is a $state single ref; openModal opens it imperatively -->
<ImportDialog {...restProps} bind:this={dialog} description={QUESTION_TRANSFER} onImported={handleImported} />
