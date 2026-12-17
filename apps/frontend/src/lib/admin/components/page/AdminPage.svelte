<!--@component

# Admin page

The frame of every protected Admin page. Its content column spans the page's width, so forms, tables and lists use it; only the title and the ingress keep the reading width of prose.

It composes `MainContent`, so the page's document title, its route announcement and the focus target of the default `h1` work as on every other page.

Put only prose, such as a description or an introduction, in `ingress`.

### Properties

- `title`: the page's title, shown as its `h1` and registered as the document and route title.
- `ingress`: optional prose below the title, at reading width.
- `heading`: optional content replacing the default `h1`; the title block then has no width cap.
- `primaryActions`: optional primary actions at the bottom of the page.
- `children`: the page's content, in a full-width column.
- Any valid attributes of the outer element, passed on to `MainContent`.

### Usage

```tsx
<AdminPage title={t('adminApp.questions.title')} data-testid="admin-questions">
  {#snippet ingress()}
    <p>{t('adminApp.questions.intro')}</p>
  {/snippet}
  <QuestionsTable />
</AdminPage>
```
-->

<script lang="ts">
  import { MainContent } from '#layouts/main/index.ts';
  import type { AdminPageProps } from './AdminPage.type';

  let { title, ingress, heading, primaryActions, children, ...restProps }: AdminPageProps = $props();
</script>

<MainContent
  {title}
  {heading}
  {primaryActions}
  titleClass={heading ? '!max-w-none' : ''}
  contentClass="!max-w-none !items-stretch gap-lg"
  {...restProps}>
  {#if ingress}
    <div class="mx-auto w-full max-w-xl text-center" data-testid="admin-page-ingress">
      {@render ingress()}
    </div>
  {/if}
  <div class="gap-lg flex w-full flex-col" data-testid="admin-page-content">
    {@render children?.()}
  </div>
</MainContent>
