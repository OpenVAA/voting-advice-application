<!--@component

# Admin page

The frame of every protected Admin page: the title with the page's actions on its row, an optional ingress and the content below them.

- **Width:** the page spans the window. Texts and forms keep the reading width, at the page's start; an element with the class `wide`, such as `AdminTable`, takes the whole width wherever it is in the content, and what is beside it keeps the reading width.
- **Actions:** the main ones are given as `actions`, the others as `tools`, which fold into a “…” menu where the title's row is narrow.
- The title is the page's `h1`, its document title and its route announcement, and takes focus after a navigation.

### Properties

- `title`: the page's title.
- `back`: the page above this one, `{ href, label, testId }`, linked above the title.
- `ingress`: optional prose below the title.
- `actions`: optional main actions, on the row of the title.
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
    <Button variant="main" class="w-auto" icon="add" iconPos="left" href={newHref} text={t('…')} />
  {/snippet}
  <QuestionsTable />
</AdminPage>
```
-->

<script lang="ts">
  import { Button } from '#lib/components/button/index.ts';
  import { getComponentContext } from '#lib/contexts/component/index.ts';
  import { getLayoutContext } from '#lib/contexts/layout/index.ts';
  import { concatClass } from '#lib/utils/components.ts';
  import { ActionMenu } from '../actionMenu';
  import type { AdminPageProps } from './AdminPage.type';

  let { title, back, ingress, actions, tools, children, ...restProps }: AdminPageProps = $props();

  const { t } = getComponentContext();
  const { setRouteTitle } = getLayoutContext();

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
  {...concatClass(restProps, 'gap-lg flex grow flex-col pt-lg pb-safelgb pl-safelgl pr-safelgr')}>
  <header class="@container" data-testid="admin-page-header">
    {#if back}
      <Button
        href={back.href}
        icon="previous"
        iconPos="left"
        class="mb-xs -ms-10 w-auto"
        text={back.label}
        data-testid={back.testId} />
    {/if}
    <div class="gap-x-lg gap-y-sm flex flex-wrap items-start">
      <div class="gap-xs flex min-w-0 grow basis-[16rem] flex-col">
        <h1 tabindex="-1" class="my-0 max-w-xl text-start" data-testid="admin-page-title">{title}</h1>
        {#if ingress}
          <div class="text-secondary max-w-xl" data-testid="admin-page-ingress">
            {@render ingress()}
          </div>
        {/if}
      </div>
      {#if actions || tools?.length}
        <div class="gap-sm flex max-w-full flex-wrap items-center" data-testid="admin-page-actions">
          {@render actions?.()}
          {#if tools?.length}
            <div class="flex items-center @max-[34rem]:hidden">
              {#each tools as { label, icon, worded, danger, href, onSelect, disabled, disabledReason, testId } (label)}
                <Button
                  type={href ? undefined : 'button'}
                  variant={worded ? 'normal' : 'icon'}
                  tight={!worded}
                  class="w-auto"
                  {icon}
                  color={danger ? 'warning' : 'primary'}
                  iconPos="left"
                  text={label}
                  {href}
                  onclick={onSelect}
                  {disabled}
                  {disabledReason}
                  tooltipAlign="end"
                  data-testid={testId} />
              {/each}
            </div>
            <div class="@min-[34rem]:hidden">
              <ActionMenu
                label={t('adminApp.components.actionMenu.more')}
                items={tools.map((tool) => ({ ...tool, testId: tool.testId && `${tool.testId}-menu-item` }))}
                data-testid="admin-page-tools" />
            </div>
          {/if}
        </div>
      {/if}
    </div>
  </header>
  <div class="page-columns gap-lg flex w-full grow flex-col" data-testid="admin-page-content">
    {@render children?.()}
  </div>
</div>
