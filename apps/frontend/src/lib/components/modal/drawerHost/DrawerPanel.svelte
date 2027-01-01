<!--@component

# A panel of the app's drawer

One payload of `DrawerHost` with its close button, over the page or in a column. Used by `DrawerHost` only.

### Properties

- `level`: The payload the panel shows.
- `index`: The place of the payload among those open, `0` for the lowest.
- `isColumn`: Whether the panel stands in a column beside the page, rather than over the page.
- `isTop`: Whether the panel is on top. One that is not is `inert`.
- `isInView`: Whether a panel over the page is in view, rather than on its way in or out.
- `shape`: The payload's shape, which has no effect in a column.
- `attach`: An attachment put on the panel itself, without the shade it has over a lower one.

### Callbacks

- `onDismiss`: Called when the user presses the close button.
- `onError`: Called when the payload fails to render. It must not throw.

### Usage

```tsx
<DrawerPanel {level} {index} {isColumn} {isTop} {isInView} {shape} {onDismiss} {onError} />
```
-->

<script lang="ts">
  import { Button } from '#lib/components/button/index.ts';
  import { getComponentContext } from '#lib/contexts/component/index.ts';
  import type { DrawerPanelProps } from './DrawerPanel.type';

  let { level, index, isColumn, isTop, isInView, shape, onDismiss, onError, attach }: DrawerPanelProps = $props();

  const { t } = getComponentContext();

  /** How far down, in pixels, the content's own heading is out of view. */
  const SCROLLED_FROM = 40;

  const isUpper = $derived(index > 0);
  const { size = 'full', offset = 0 } = $derived(isColumn ? {} : shape);

  /** Whether the content is scrolled away from its start. */
  let isScrolled = $state(false);
  $effect(() => {
    void level;
    isScrolled = false;
  });
</script>

<div
  class={[
    'pointer-events-none absolute z-1 grid',
    isColumn ? 'inset-x-0 inset-y-16' : 'inset-0 items-end justify-items-center',
    isColumn && !isTop && 'invisible'
  ]}
  inert={!isTop}>
  {#if isUpper && !isColumn}
    <div
      class={[
        'bg-neutral absolute inset-0 transition-opacity duration-(--drawer-ms) ease-out motion-reduce:transition-none',
        isInView ? 'opacity-60' : 'opacity-0'
      ]}>
    </div>
  {/if}
  <div
    {@attach attach}
    class={[
      'bg-base-100 pointer-events-auto relative z-1 w-full',
      isColumn
        ? 'border-base-300 group-focus-visible:outline-base-content flex min-h-0 flex-col overflow-hidden rounded-lg border group-focus-visible:outline-2'
        : [
            'max-w-xl rounded-t-lg ease-out motion-reduce:transition-none',
            // A panel being dragged follows the pointer at once.
            !offset && 'transition-transform duration-(--drawer-ms)',
            // Shorter over another, whose top edge shows behind it.
            size === 'full' ? 'h-[calc(100dvh-3rem-var(--level)*2rem)]' : 'border-base-300 border-t shadow-xl',
            !isInView ? 'translate-y-full' : offset ? 'translate-y-(--offset)' : 'translate-y-0'
          ]
    ]}
    style:--level={index}
    style:--offset={offset ? `${offset}px` : undefined}
    data-testid={isUpper ? level.testId : undefined}>
    {#if isColumn}
      <div
        class={[
          'min-h-touch flex items-center',
          level.hasHeader
            ? 'absolute end-4 top-2 z-20'
            : ['shrink-0 justify-end border-b ps-16 pe-4', isScrolled ? 'border-base-300' : 'border-transparent']
        ]}>
        {#if isScrolled && !level.hasHeader}
          <!-- The dialog has the same name. -->
          <span class="grow truncate font-bold" aria-hidden="true">{level.title()}</span>
        {/if}
        <Button
          type="button"
          variant="icon"
          text={isUpper ? t('common.back') : t('common.closeDialog')}
          icon={isUpper ? 'previous' : 'close'}
          onclick={onDismiss} />
      </div>
    {/if}
    <div
      class={[
        'overflow-y-auto',
        isColumn ? 'min-h-0 grow overscroll-contain pb-32' : ['pb-[4rem]', size === 'full' ? 'h-full' : 'max-h-[60dvh]']
      ]}
      onscroll={({ currentTarget }) => {
        if (isTop) isScrolled = currentTarget.scrollTop > SCROLLED_FROM;
      }}>
      {#key level.key}
        <svelte:boundary onerror={onError}>
          <level.component {...level.props()} />

          {#snippet failed()}
            <!-- Deliberately empty and deliberately non-throwing: `onerror` has already force-closed the dialog, and anything rendered here would render into a dialog on its way out. -->
          {/snippet}
        </svelte:boundary>
      {/key}
    </div>
    {#if !isColumn}
      <Button
        type="button"
        variant="floating-icon"
        text={t('common.closeDialog')}
        icon="close"
        onclick={onDismiss}
        class="!absolute right-0 bottom-0 z-10" />
    {/if}
  </div>
</div>
