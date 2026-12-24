<!--@component

# Pagination

The pager below an admin list: Previous, the sentence "Page X of Y" and Next, in a labelled `<nav>`.

- Nothing is rendered on a single first page. It is rendered on any page past the first, even past the last, so an out-of-range page keeps its way back.
- Previous is absent on the first page and Next on the last.
- Previous and Next are links to the pages `href` gives.

### Properties

- `page`: the current page, counted from 1.
- `pageCount`: the number of pages.
- `href`: the URL of a page.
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

  let { page, pageCount, href, navTestId, previousTestId, nextTestId, ...restProps }: PaginationProps = $props();

  const { t } = getAppContext();
</script>

{#if pageCount > 1 || page > 1}
  <nav
    {...concatClass(restProps, 'flex flex-wrap items-center justify-center gap-sm')}
    aria-label={t('adminApp.components.pagination.label')}
    data-testid={navTestId}>
    {#if page > 1}
      <Button href={href(page - 1)} text={t('adminApp.components.pagination.previous')} data-testid={previousTestId} />
    {/if}
    <span>{t('adminApp.components.pagination.pageOf', { page, pages: pageCount })}</span>
    {#if page < pageCount}
      <Button href={href(page + 1)} text={t('adminApp.components.pagination.next')} data-testid={nextTestId} />
    {/if}
  </nav>
{/if}
