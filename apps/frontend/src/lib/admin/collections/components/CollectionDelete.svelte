<!--@component

# Collection delete

Deletes a row of a described collection in two steps. `ask()` reads what the delete does: a row that something else depends on alone is not offered for deletion, and `refusal` says why. Otherwise a dialog lists what goes with the row, and asks for the row's name when nominations, answers or accounts do.

Render it outside the row's form, so that the dialog's text field is not one of the form's. The page has the actions `previewDelete` and `delete` of `collectionRowRoute`.

### Properties

- `collection`: the description.
- `rowName`: the row's name.
- `refusal`: why the row is not offered for deletion. Bindable.
- `onDeleted`: called when the dialog closes after the row was deleted.

### Usage

```tsx
<Button text={t('adminApp.collections.editor.delete')} onclick={() => deletion?.ask()} />
<CollectionDelete bind:this={deletion} collection={ELECTIONS} rowName={name} bind:refusal onDeleted={leave} />
```
-->

<script lang="ts">
  import { tick } from 'svelte';
  import { ConfirmDialog } from '#lib/admin/components/dialog/index.ts';
  import { postAction } from '#lib/admin/utils/postAction.ts';
  import { getAppContext } from '#lib/contexts/app/index.ts';
  import type { DeletionCount, RowDeletion } from '#lib/api/adminWriter.ts';
  import type { ActionResult } from '$app/forms';
  import type { CollectionDeleteProps } from './CollectionDelete.type';

  let { collection, rowName, refusal = $bindable(''), onDeleted }: CollectionDeleteProps = $props();

  // `t` is a stable reference.
  const { t } = getAppContext();

  /** What each count of a delete means, in the order the dialog lists them: a change of something else, or what stands in the delete's way. A grave one makes the dialog ask for the row's name. */
  const COUNTS: Readonly<Record<DeletionCount, { effect: 'changes' | 'blocks'; grave?: true }>> = {
    nominations: { effect: 'changes', grave: true },
    links: { effect: 'changes' },
    constituencies: { effect: 'changes' },
    scopes: { effect: 'changes' },
    answers: { effect: 'changes', grave: true },
    factions: { effect: 'changes' },
    accounts: { effect: 'changes', grave: true },
    invitations: { effect: 'changes' },
    stranded_nominations: { effect: 'blocks' },
    sole_scopes: { effect: 'blocks' },
    listed_nominations: { effect: 'blocks' }
  };
  const COUNT_KEYS = Object.keys(COUNTS) as Array<DeletionCount>;
  const CHANGING_COUNTS = COUNT_KEYS.filter((key) => COUNTS[key].effect === 'changes');
  const BLOCKING_COUNTS = COUNT_KEYS.filter((key) => COUNTS[key].effect === 'blocks');
  const GRAVE_COUNTS = COUNT_KEYS.filter((key) => COUNTS[key].grave);

  let dialog = $state<ConfirmDialog | undefined>();
  let deleted = false;
  let previewing = false;
  /** What the delete does, as last shown. */
  let deletion = $state<RowDeletion | undefined>();

  /** Ask what the delete does, and open the dialog when the row may be deleted. */
  export async function ask(): Promise<void> {
    if (previewing) return;
    previewing = true;
    const offered = await preview();
    previewing = false;
    if (!offered) return;
    await tick();
    dialog?.openModal();
  }

  /** Read what the delete does. Answers whether the row may be deleted; `refusal` says why not. */
  async function preview(): Promise<boolean> {
    refusal = '';
    const result = await postAction('previewDelete', {});
    if (result?.type !== 'success' || !result.data) {
      refusal = refusalOf(result);
      return false;
    }
    const counts = result.data.deletion as RowDeletion;
    deletion = counts;
    refusal = textsOf(counts, BLOCKING_COUNTS).join(' ');
    return !refusal;
  }

  async function remove(): Promise<string | void> {
    const result = await postAction('delete', { expected: JSON.stringify(deletion) });
    if (result?.type === 'success') {
      deleted = true;
      return;
    }
    if (result?.type === 'failure' && result.data?.reason === 'changed')
      return (await preview()) ? t('adminApp.collections.editor.deleteChanged') : refusal;
    return refusalOf(result);
  }

  /** Why a delete or its preview was refused. */
  function refusalOf(result: ActionResult | null): string {
    const reason = result?.type === 'failure' ? result.data?.reason : undefined;
    if (reason === 'inUse') return t('adminApp.collections.editor.inUse');
    if (reason === 'not-found') return t('adminApp.collections.editor.notFound');
    return t('adminApp.collections.editor.writeFailed');
  }

  /** The words of the given counts, for those that are not zero. */
  function textsOf(deletion: RowDeletion, keys: ReadonlyArray<DeletionCount>): Array<string> {
    return keys.flatMap((key) => {
      const text = collection.texts.deletion[key];
      const count = countOf(deletion, key);
      return text && count > 0 ? [t(text, { count })] : [];
    });
  }

  /** A count of a delete; zero for one that its collection does not have. */
  function countOf(deletion: RowDeletion, key: DeletionCount): number {
    return (deletion as Partial<Record<DeletionCount, number>>)[key] ?? 0;
  }
</script>

<!-- bind: keep — dialog is a $state single ref; opened once the preview is read -->
<ConfirmDialog
  bind:this={dialog}
  destructive
  title={t('adminApp.collections.editor.deleteTitle', { name: rowName })}
  confirmLabel={t('adminApp.collections.editor.delete')}
  typeToConfirm={deletion && GRAVE_COUNTS.some((key) => countOf(deletion!, key) > 0) ? rowName : undefined}
  onConfirm={remove}
  onClose={() => {
    if (deleted) onDeleted();
  }}
  confirmTestId="{collection.testId}-delete-confirm">
  <p>{t(collection.texts.deleteBody)}</p>
  {#if deletion}
    <ul class="ps-lg list-disc" data-testid="{collection.testId}-deletion">
      {#each textsOf(deletion, CHANGING_COUNTS) as text (text)}
        <li>{text}</li>
      {:else}
        <li>{t('adminApp.collections.editor.deleteAlone')}</li>
      {/each}
    </ul>
  {/if}
</ConfirmDialog>
