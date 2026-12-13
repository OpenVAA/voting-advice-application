<!--@component

# Admin pager

The pager under a paginated list of the Admin App: a Previous link, the current page out of the page count, and a Next link, in a labelled `<nav>`. It renders nothing while the list fits on its first page.

- Previous is shown from the second page on, Next up to the last but one.
- A page past the last, as an outdated address can name, still shows the pager, so its Previous link leads back.

### Properties

- `page`: the current page, counted from 1.
- `pageCount`: the number of pages.
- `href`: the address of a page of the list.
- `testIdPrefix`: the prefix of the test ids: `-pager` on the `<nav>`, `-previous` and `-next` on the links.
- Any valid attributes of a `<nav>` element

### Usage

```tsx
<AdminPager page={data.query.page} {pageCount} href={(page) => listHref({ ...data.query, page })} testIdPrefix="admin-contestants" />
```
-->

<script lang="ts">
  import { Button } from '#lib/components/button/index.ts';
  import { getAppContext } from '#lib/contexts/app/index.ts';
  import { concatClass } from '#lib/utils/components.ts';
  import type { AdminPagerProps } from './AdminPager.type';

  let { page, pageCount, href, testIdPrefix, ...restProps }: AdminPagerProps = $props();

  const { t } = getAppContext();
</script>

{#if pageCount > 1 || page > 1}
  <nav
    aria-label={t('adminApp.common.pager.label')}
    {...concatClass(restProps, 'gap-sm flex flex-wrap items-center justify-center')}
    data-testid="{testIdPrefix}-pager">
    {#if page > 1}
      <Button href={href(page - 1)} text={t('adminApp.common.pager.previous')} data-testid="{testIdPrefix}-previous" />
    {/if}
    <span>{t('adminApp.common.pager.pageOf', { page, pages: pageCount })}</span>
    {#if page < pageCount}
      <Button href={href(page + 1)} text={t('adminApp.common.pager.next')} data-testid="{testIdPrefix}-next" />
    {/if}
  </nav>
{/if}
