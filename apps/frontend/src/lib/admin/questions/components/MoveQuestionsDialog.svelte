<!--@component

# Move questions dialog

Asks which category to move one or more questions to: one of the project's, or a new one named here, which is added as a draft.

Open it with `open(ids)`.

### Properties

- `categories`: the categories to choose from, in order.

### Callbacks

- `onMove`: called with the questions and the category chosen for them, once the dialog has closed.
- `onCreateCategory`: adds a category by its name.

### Usage

```tsx
<MoveQuestionsDialog bind:this={dialog} {categories} onMove={move} onCreateCategory={createCategory} />
```
-->

<script lang="ts">
  import { tick } from 'svelte';
  import { AdminDialog } from '#lib/admin/components/dialog/index.ts';
  import { Button } from '#lib/components/button/index.ts';
  import { Input } from '#lib/components/input/index.ts';
  import { getAppContext } from '#lib/contexts/app/index.ts';
  import { CATEGORY_TYPE_KEYS, categoryTitle } from '../labels.ts';
  import type { MoveQuestionsDialogProps } from './MoveQuestionsDialog.type';

  let { categories, onMove, onCreateCategory }: MoveQuestionsDialogProps = $props();

  // `t` is a stable reference; `locale` is a reactive accessor and is read as `ctx.locale`.
  const ctx = getAppContext();
  const { t } = ctx;

  const uid = $props.id();
  const nameId = `${uid}-name`;

  let dialog = $state<AdminDialog | undefined>();
  let ids = $state.raw<ReadonlyArray<string>>([]);
  /** The name of the category being added, while the dialog asks for it. */
  let newName = $state<string | undefined>();
  let creating = $state(false);
  let error = $state('');

  /**
   * Open the dialog.
   * @param questionIds - The questions to move.
   */
  export function open(questionIds: ReadonlyArray<string>): void {
    ids = questionIds;
    newName = undefined;
    error = '';
    dialog?.openModal();
  }

  function choose(categoryId: string): void {
    dialog?.closeModal();
    onMove(ids, categoryId);
  }

  async function askName(): Promise<void> {
    newName = '';
    await tick();
    document.getElementById(nameId)?.focus();
  }

  async function create(event: SubmitEvent): Promise<void> {
    event.preventDefault();
    const name = newName?.trim();
    if (!name || creating) return;
    creating = true;
    error = '';
    const result = await onCreateCategory(name, ids);
    creating = false;
    if ('error' in result) error = result.error;
    else choose(result.id);
  }
</script>

<!-- bind: keep — dialog is a $state single ref; open() opens it -->
<AdminDialog
  bind:this={dialog}
  title={t('adminApp.questions.move.title', { count: ids.length })}
  pending={creating}
  {error}
  data-testid="admin-questions-move">
  <ul class="gap-xs flex flex-col">
    {#each categories as category (category.id)}
      <li>
        <button
          type="button"
          class="btn btn-ghost bg-base-200 min-h-touch px-md h-auto w-full justify-between text-start font-normal"
          disabled={creating}
          onclick={() => choose(category.id)}
          data-testid="admin-questions-move-category">
          {categoryTitle(category, ctx.locale, t)}
          <span class="text-secondary text-sm">{t(CATEGORY_TYPE_KEYS[category.category_type])}</span>
        </button>
      </li>
    {/each}
  </ul>
  {#if newName === undefined}
    <Button
      type="button"
      icon="add"
      iconPos="left"
      class="w-auto self-start"
      text={t('adminApp.questions.move.newCategory')}
      onclick={askName}
      data-testid="admin-questions-move-new" />
  {:else}
    <form class="gap-sm flex flex-col" onsubmit={create}>
      <Input
        type="text"
        id={nameId}
        label={t('adminApp.questions.move.newName')}
        info={t('adminApp.questions.move.newHint')}
        value={newName}
        oninput={(event) => (newName = (event.target as HTMLInputElement).value)}
        data-testid="admin-questions-move-new-name" />
      <Button
        type="submit"
        variant="main"
        class="w-auto self-start"
        text={t('adminApp.questions.move.create')}
        loading={creating}
        disabled={!newName.trim()}
        data-testid="admin-questions-move-create" />
    </form>
  {/if}
  {#snippet actions()}
    <Button type="button" text={t('common.cancel')} disabled={creating} onclick={() => dialog?.closeModal()} />
  {/snippet}
</AdminDialog>
