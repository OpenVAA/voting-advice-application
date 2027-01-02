<!--@component

# Pagination

The pages of an admin list in one low row that stays at the bottom of the window: Previous, the pages by number and Next, in a labelled `<nav>`.

- Nothing is rendered on a single first page. It is rendered on any page past the first, even past the last, so an out-of-range page keeps its way back.
- The current page, its neighbours, the first and the last are linked by number; up to seven pages are all shown.
- Previous is no link on the first page and Next none on the last.
- Following a link keeps the scroll position and the focus. Where the followed link is no longer one, the current page takes the focus.

### Properties

- `page`: the current page, counted from 1.
- `pageCount`: the number of pages.
- `href`: the URL of a page.
- `navTestId`, `previousTestId`, `nextTestId`: the `data-testid`s of the `<nav>`, Previous and Next. A page's number has `<navTestId>-page-<number>`.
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
  import { Icon } from '#lib/components/icon/index.ts';
  import { getAppContext } from '#lib/contexts/app/index.ts';
  import { concatClass } from '#lib/utils/components.ts';
  import { afterNavigate, onNavigate } from '$app/navigation';
  import type { PaginationProps } from './Pagination.type';

  let { page, pageCount, href, navTestId, previousTestId, nextTestId, ...restProps }: PaginationProps = $props();

  const { t } = getAppContext();

  /** The pages linked by number, with `undefined` where pages are left out. */
  const numbers = $derived.by(() => {
    const near = Array.from({ length: pageCount }, (_, index) => index + 1).filter(
      (number) => pageCount <= 7 || number === 1 || number === pageCount || Math.abs(number - page) <= 1
    );
    return near.flatMap((number, index) => (index && number - near[index - 1] > 1 ? [undefined, number] : [number]));
  });

  const STEP_CLASS = 'min-h-touch min-w-touch flex items-center justify-center rounded-sm';
  const LINK_CLASS = 'text-primary hover:bg-base-200 focus-visible:outline-primary focus-visible:outline-2';

  let nav = $state<HTMLElement>();
  let hadFocus = false;
  onNavigate(() => {
    hadFocus = !!nav?.contains(document.activeElement);
  });
  // The followed link leaves the page when it becomes the current page's number, or a step with nowhere to go, and its focus falls to the body.
  afterNavigate(() => {
    if (hadFocus && document.activeElement === document.body)
      nav?.querySelector<HTMLElement>('[aria-current="page"]')?.focus({ preventScroll: true });
    hadFocus = false;
  });
</script>

{#snippet step(to: number, name: 'previous' | 'next', testId: string | undefined)}
  {#if name === 'previous' ? to >= 1 : to <= pageCount}
    <Button
      variant="icon"
      tight
      icon={name}
      text={t(`adminApp.components.pagination.${name}`)}
      href={href(to)}
      data-sveltekit-reset={false}
      data-testid={testId} />
  {:else}
    <span class="{STEP_CLASS} text-neutral/20" aria-hidden="true"><Icon {name} size="sm" /></span>
  {/if}
{/snippet}

{#if pageCount > 1 || page > 1}
  <nav
    {...concatClass(
      restProps,
      'page-wide bg-base-100 border-base-300 sticky bottom-0 z-10 mt-auto flex flex-wrap items-center justify-center gap-2 border-t py-4 text-sm'
    )}
    aria-label={t('adminApp.components.pagination.label')}
    data-keep-focus-on-nav
    data-testid={navTestId}
    bind:this={nav}>
    <span class="sr-only">{t('adminApp.components.pagination.pageOf', { page, pages: pageCount })}</span>
    {@render step(page - 1, 'previous', previousTestId)}
    {#each numbers as number, index (number ?? `gap-${index}`)}
      {#if number === undefined}
        <span class="px-4" aria-hidden="true">…</span>
      {:else if number === page}
        <span class="{STEP_CLASS} bg-base-300 font-bold" aria-current="page" tabindex="-1">{number}</span>
      {:else}
        <a
          href={href(number)}
          class="{STEP_CLASS} {LINK_CLASS} tabular-nums"
          aria-label={t('adminApp.components.pagination.page', { page: number })}
          data-sveltekit-reset="false"
          data-testid={navTestId && `${navTestId}-page-${number}`}>{number}</a>
      {/if}
    {/each}
    {@render step(page + 1, 'next', nextTestId)}
  </nav>
{/if}
