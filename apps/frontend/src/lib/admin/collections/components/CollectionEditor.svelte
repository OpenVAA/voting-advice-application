<!--@component

# Collection editor

The page on which a row of a described collection is created or edited: its title, Back to the list and the form with a control for every field the description names. A save of a stored row stays on the page and says so; the form is mounted again with every new version of the row, so it always shows the row as stored.

### Properties

- `collection`: the description.
- `data`: what `loadCollectionEditor` answered.
- `form`: what the page's `save` action last answered.
- `listHref`: the address of the list, where Back, Cancel and a delete go.
- The properties of `AdminPage`, apart from `title` and `children`.

### Usage

```tsx
<CollectionEditor collection={ELECTIONS} {data} {form} listHref={getRoute.current('AdminAppElections')} />
```
-->

<script lang="ts">
  import { AdminPage } from '#lib/admin/components/page/index.ts';
  import { Button } from '#lib/components/button/index.ts';
  import { getAppContext } from '#lib/contexts/app/index.ts';
  import CollectionForm from './CollectionForm.svelte';
  import { rowName } from '../cellText';
  import type { CollectionEditorProps } from './CollectionEditor.type';

  let { collection, data, form, listHref, ...restProps }: CollectionEditorProps = $props();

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
</script>

<AdminPage {...restProps} {title}>
  <div class="gap-lg flex w-full flex-col">
    <Button
      href={listHref}
      icon="previous"
      iconPos="left"
      class="w-auto self-start"
      text={t(collection.texts.title)}
      data-testid="{collection.testId}-back" />
    <div
      class="sr-only"
      role="status"
      aria-live="polite"
      aria-atomic="true"
      data-testid="{collection.testId}-announcer">
      {form?.type === 'saved' ? t('adminApp.collections.editor.saved') : ''}
    </div>
    {#if data.references}
      {#key data.row?.updated_at}
        <CollectionForm {collection} row={data.row} references={data.references} {form} {listHref} />
      {/key}
    {/if}
  </div>
</AdminPage>
