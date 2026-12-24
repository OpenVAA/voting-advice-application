<!--@component

# Collection editor

The page on which a row of a described collection is created or edited: its title, Back to the list and the form with a control for every field the description names. A save of a stored row stays on the page and says so; the form is mounted again with every new version of the row, so it always shows the row as stored. Opened with `?created`, as after a row was added, the page says so.

### Properties

- `collection`: the description.
- `data`: what `loadCollectionEditor` answered.
- `form`: what the page's `save` action last answered.
- `listHref`: the address of the list, where Back, Cancel and a delete go.
- `back`: the page Back and Cancel go to instead of the list, with the words of Back.
- `referenceHref`: the address of the page of a row that a derived field names.
- `extra`: fields of the page's own, saved with the row.
- `children`: what the page shows below the form.
- The other properties of `AdminPage`, apart from `title`.

### Usage

```tsx
<CollectionEditor collection={ELECTIONS} {data} {form} listHref={getRoute.current('AdminAppElections')} />
```
-->

<script lang="ts">
  import { onMount } from 'svelte';
  import { AdminPage } from '#lib/admin/components/page/index.ts';
  import { StatusBanner } from '#lib/admin/components/statusBanner/index.ts';
  import { Button } from '#lib/components/button/index.ts';
  import { getAppContext } from '#lib/contexts/app/index.ts';
  import CollectionForm from './CollectionForm.svelte';
  import { takeOutcome } from './outcomeParameter';
  import { rowName } from '../cellText';
  import type { CollectionEditorProps } from './CollectionEditor.type';

  let { collection, data, form, listHref, back, referenceHref, extra, children, ...restProps }: CollectionEditorProps =
    $props();

  // `t` is a stable reference; `locale` is a reactive accessor and is read as `ctx.locale`.
  const ctx = getAppContext();
  const { t } = ctx;

  const title = $derived(
    data.row
      ? t(collection.texts.editTitle, {
          name: rowName(collection, data.row, { t, locale: ctx.locale, names: data.references ?? {} })
        })
      : t(collection.texts.newTitle)
  );

  /** Whether the row was added just before the page was opened. */
  let created = $state(false);
  onMount(() => {
    created = takeOutcome() === 'created';
  });
</script>

<AdminPage {...restProps} {title}>
  <div class="gap-lg flex w-full flex-col">
    <Button
      href={back?.href ?? listHref}
      icon="previous"
      iconPos="left"
      class="w-auto self-start"
      text={back?.text ?? t(collection.texts.title)}
      data-testid="{collection.testId}-back" />
    <div
      class="sr-only"
      role="status"
      aria-live="polite"
      aria-atomic="true"
      data-testid="{collection.testId}-announcer">
      {form?.type === 'saved' ? t('adminApp.collections.editor.saved') : ''}
    </div>
    <StatusBanner
      tone="success"
      message={created && !form ? t(collection.texts.created ?? 'adminApp.collections.list.created') : ''}
      data-testid="{collection.testId}-created" />
    {#if data.references}
      {#key data.row?.updated_at}
        <CollectionForm
          {collection}
          row={data.row}
          references={data.references}
          entity={data.entity}
          {form}
          {listHref}
          cancelHref={back?.href ?? listHref}
          {referenceHref}
          {extra} />
      {/key}
    {/if}
    {@render children?.()}
  </div>
</AdminPage>
