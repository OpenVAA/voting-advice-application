<!--@component

# Pagination

The pager below an admin list: Previous, the sentence "Page X of Y" and Next, in a labelled `<nav>`.

- Nothing is rendered on a single first page. It is rendered on any page past the first, even past the last, so an out-of-range page keeps its way back.
- Previous is absent on the first page and Next on the last.
- With `href`, Previous and Next are links; otherwise they are buttons that call `onPage`.

### Properties

- `page`: the current page, counted from 1.
- `pageCount`: the number of pages.
- `href`: the URL of a page.
- `onPage`: called with the page to go to, when `href` is not given.
- `navTestId`, `previousTestId`, `nextTestId`: the `data-testid`s of the `<nav>`, Previous and Next.
- Any valid attributes of a `<nav>` element.

### Usage

```tsx
<Pagination
  page={data.query.page}
  {pageCount}
  href={(page) => listHref({ ...data.query, page })}
  navTestId="admin-contestants-pager"
  previousTestId="admin-contestants-previous"
  nextTestId="admin-contestants-next" />
```
-->

<script lang="ts">
  import { Button } from '#lib/components/button/index.ts';
  import { getAppContext } from '#lib/contexts/app/index.ts';
  import { concatClass } from '#lib/utils/components.ts';
  import type { PaginationProps } from './Pagination.type';

  let { page, pageCount, href, onPage, navTestId, previousTestId, nextTestId, ...restProps }: PaginationProps =
    $props();

  const { t } = getAppContext();
</script>

{#if pageCount > 1 || page > 1}
  <nav
    {...concatClass(restProps, 'flex flex-wrap items-center justify-center gap-sm')}
    aria-label={t('adminApp.kit.pagination.label')}
    data-testid={navTestId}>
    {#if page > 1}
      {#if href}
        <Button href={href(page - 1)} text={t('adminApp.kit.pagination.previous')} data-testid={previousTestId} />
      {:else}
        <Button
          type="button"
          onclick={() => onPage?.(page - 1)}
          text={t('adminApp.kit.pagination.previous')}
          data-testid={previousTestId} />
      {/if}
    {/if}
    <span>{t('adminApp.kit.pagination.pageOf', { page, pages: pageCount })}</span>
    {#if page < pageCount}
      {#if href}
        <Button href={href(page + 1)} text={t('adminApp.kit.pagination.next')} data-testid={nextTestId} />
      {:else}
        <Button
          type="button"
          onclick={() => onPage?.(page + 1)}
          text={t('adminApp.kit.pagination.next')}
          data-testid={nextTestId} />
      {/if}
    {/if}
  </nav>
{/if}
