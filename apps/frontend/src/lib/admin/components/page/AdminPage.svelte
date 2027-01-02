<!--@component

# Admin page

The frame of every protected Admin page: a link back at the start, then the title, an optional ingress and the page's actions, centred below each other, and the content below them.

- **Width:** the page spans the window. Texts and forms stand in a centred column of the reading width; an element with the class `page-wide`, such as `AdminTable`, takes the whole width wherever it is in the content.
- **Title:** the page's `h1`, its document title and its route announcement, which takes focus after a navigation. It carries the icon of the page's section.
- **Actions:** the main ones are given as `actions`, the others as `tools`, which fold into a “…” menu where the page is narrow. Tools without a main action beside them stand in the page's corner, unless one of them shows its label.

### Properties

- `title`: the page's title.
- `icon`: the icon before the title. By default that of the section the page's route belongs to (`pageIcon`); `null` for none.
- `back`: the page above this one, `{ href, label, testId }`, linked above the title. By default Home for a section's own page and the section for a page below it; `null` for no link.
- `ingress`: optional prose below the title.
- `actions`: optional main actions, below the title.
- `tools`: further actions, as `PageTool`: an `ActionItem` with an `icon`, and `worded` when the button shows its label.
- `children`: the page's content.
- Any valid attributes of a `<div>` element.

### Usage

```tsx
<AdminPage
  title={t('adminApp.questions.title')}
  tools={[{ label: t('adminApp.import.actions.export'), icon: 'download', onSelect: openExport }]}
  data-testid="admin-questions">
  {#snippet ingress()}
    <p>{t('adminApp.questions.intro')}</p>
  {/snippet}
  {#snippet actions()}
    <Button variant="main" class="w-auto" icon="add" href={newHref} text={t('…')} />
  {/snippet}
  <QuestionsTable />
</AdminPage>
```
-->

<script lang="ts">
  import { pageAbove, pageIcon } from '#lib/admin/features.ts';
  import { Button } from '#lib/components/button/index.ts';
  import { PageTitle } from '#lib/components/pageTitle/index.ts';
  import { getAppContext } from '#lib/contexts/app/index.ts';
  import { getLayoutContext } from '#lib/contexts/layout/index.ts';
  import { concatClass } from '#lib/utils/components.ts';
  import { page } from '$app/state';
  import { ActionMenu } from '../actionMenu';
  import type { AdminPageProps } from './AdminPage.type';

  let { title, icon, back, ingress, actions, tools, children, ...restProps }: AdminPageProps = $props();

  const { t, getRoute } = getAppContext();
  const { setRouteTitle } = getLayoutContext();

  const titleIcon = $derived(icon === undefined ? pageIcon(page.route?.id, page.params) : icon);
  const above = $derived.by(() => {
    if (back !== undefined) return back;
    const found = pageAbove(page.route?.id, page.params);
    return found && { href: getRoute.current(found.route), label: t(found.titleKey), testId: 'admin-page-back' };
  });
  const hasWordedTool = $derived(!!tools?.some(({ worded }) => worded));

  // The registrar runs again when the title changes; its own cleanup resets the announcer on unmount.
  $effect(() => {
    setRouteTitle(title);
  });
</script>

<svelte:head>
  <title>{title} – {t('dynamic.appName')}</title>
</svelte:head>

<div
  style:view-transition-name="main-content"
  {...concatClass(restProps, '@container/page gap-lg flex grow flex-col pt-lg pb-safelgb pl-safelgl pr-safelgr')}>
  <header class="gap-md relative flex flex-col items-center text-center" data-testid="admin-page-header">
    {#if above}
      <Button
        href={above.href}
        icon="previous"
        class="-mb-sm -ms-10 self-start"
        text={above.label}
        data-testid={above.testId} />
    {/if}
    <PageTitle {title} icon={titleIcon} class="my-0 max-w-xl" data-testid="admin-page-title" />
    {#if ingress}
      <div class="text-secondary max-w-xl text-balance" data-testid="admin-page-ingress">
        {@render ingress()}
      </div>
    {/if}
    {#if actions || tools?.length}
      <div
        class={[
          'gap-sm flex max-w-full flex-wrap items-center justify-center',
          !actions && 'absolute end-0 top-0',
          !actions && hasWordedTool && '@min-[34rem]/page:static'
        ]}
        data-testid="admin-page-actions">
        {@render actions?.()}
        {#if tools?.length}
          <div class="flex items-center @max-[34rem]/page:hidden">
            {#each tools as { label, icon, worded, danger, href, onSelect, disabled, disabledReason, testId } (label)}
              <Button
                type={href ? undefined : 'button'}
                variant={worded ? 'normal' : 'icon'}
                tight={!worded}
                {icon}
                color={danger ? 'warning' : 'primary'}
                text={label}
                {href}
                onclick={onSelect}
                {disabled}
                {disabledReason}
                tooltipAlign="end"
                data-testid={testId} />
            {/each}
          </div>
          <div class="@min-[34rem]/page:hidden">
            <ActionMenu
              label={t('adminApp.components.actionMenu.more')}
              items={tools.map((tool) => ({ ...tool, testId: tool.testId && `${tool.testId}-menu-item` }))}
              data-testid="admin-page-tools" />
          </div>
        {/if}
      </div>
    {/if}
  </header>
  <div class="page-columns gap-lg flex w-full grow flex-col" data-testid="admin-page-content">
    {@render children?.()}
  </div>
</div>
