<!--@component

# Move questions dialog

Asks which category to move one or more questions to: one of the project's, or a new one named here, which is added as a draft.

Open it with `open(ids, fromCategoryId)`. The category the questions are all in, when they are in one, is left out of the list.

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
  import { OptionList } from '#lib/admin/components/optionList/index.ts';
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
  /** The category all the questions are in, if they are in one. */
  let fromId = $state<string | undefined>();
  /** The name of the category being added, while the dialog asks for it. */
  let newName = $state<string | undefined>();
  let creating = $state(false);
  let error = $state('');

  /**
   * Open the dialog.
   * @param questionIds - The questions to move.
   * @param fromCategoryId - The category all of them are in, which is not offered. Left out when they are in several.
   */
  export function open(questionIds: ReadonlyArray<string>, fromCategoryId?: string): void {
    ids = questionIds;
    fromId = fromCategoryId;
    newName = undefined;
    error = '';
    dialog?.openModal();
  }

  const options = $derived(
    categories
      .filter(({ id }) => id !== fromId)
      .map((category) => ({
        id: category.id,
        label: categoryTitle(category, ctx.locale, t),
        description: t(CATEGORY_TYPE_KEYS[category.category_type])
      }))
  );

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
  {#if options.length > 0}
    <OptionList {options} disabled={creating} onChoose={choose} itemTestId="admin-questions-move-category" />
  {/if}
  {#if newName === undefined}
    <Button
      type="button"
      icon="add"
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
        disabledReason={!newName.trim() ? t('adminApp.questions.move.nameMissing') : undefined}
        onDisabledPress={() => document.getElementById(nameId)?.focus()}
        data-testid="admin-questions-move-create" />
    </form>
  {/if}
  {#snippet actions()}
    <Button type="button" text={t('common.cancel')} disabled={creating} onclick={() => dialog?.closeModal()} />
  {/snippet}
</AdminDialog>
