<!--
@component A modal dialog that looks like a drawer.

### Properties

- `title`: The title of the modal
- `isOpen`: A bindable property which is `true` when the drawer is open. The drawer opens on mount when it is `true`. @default false
- `showFloatingCloseButton`: Whether to show the floating close button. @default true
- Any valid properties of a `<ModalContainer>` component.

### Callbacks

- `onClose`: Callback for when the modal closes. Note that the modal may still be transitioning to `hidden`.
- `onOpen`: Callback for when the modal opens. Note that the modal may still be transitioning from `hidden`.

### Bindable functions

- `openModal`: Opens the modal
- `closeModal`: Closes the modal

### Accessibility

See the `<ModalContainer>` component documentation for more information.

### Usage

```tsx
<Drawer title="Drawer" isOpen>
  <p>Drawer content</p>
</Drawer>
```
-->

<script lang="ts">
  import { onMount } from 'svelte';
  import { fly } from 'svelte/transition';
  import { Button } from '#lib/components/button/index.ts';
  import { getComponentContext } from '#lib/contexts/component/index.ts';
  import { concatClass } from '#lib/utils/components.ts';
  import { DELAY } from '#lib/utils/timing.ts';
  import { ModalContainer } from '..';
  import type { DrawerProps } from './Drawer.type';

  let {
    title,
    isOpen = $bindable(false),
    showFloatingCloseButton = true,
    children,
    ...restProps
  }: DrawerProps = $props();

  let containerRef: ModalContainer | undefined = $state(undefined);

  /** Bind to open the modal dialog */
  export function openModal(noCallbacks?: boolean) {
    containerRef?.openModal(noCallbacks);
  }

  /** Bind to close the modal dialog */
  export function closeModal(noCallbacks?: boolean) {
    containerRef?.closeModal(noCallbacks);
  }

  const { t } = getComponentContext();

  onMount(() => {
    if (isOpen) containerRef?.openModal();
  });
</script>

<!-- bind: keep — containerRef is $state() single ref; bind:isOpen against ModalContainer.isOpen = $bindable(false) -->
<ModalContainer
  bind:this={containerRef}
  {title}
  closeOnBackdropClick
  {...concatClass(restProps, 'modal-bottom justify-items-center')}
  bind:isOpen>
  <div
    class="bg-base-100 relative col-span-1 col-start-1 row-span-1 row-start-1 grid h-[calc(100dvh-3rem)] w-full max-w-xl
      place-items-stretch rounded-t-lg"
    transition:fly={{ y: '100%', duration: DELAY.xs }}>
    <!-- Enable scrolling for the actual content but keep the close buttons fixed. The content clears the corner close button with top padding, or the floating one with bottom padding so that content behind it can be seen -->
    <div class="overflow-y-auto" class:pt-48={!showFloatingCloseButton} class:pb-[4rem]={showFloatingCloseButton}>
      {@render children?.()}
    </div>

    {#if !showFloatingCloseButton}
      <Button
        type="button"
        variant="icon"
        icon="close"
        text={t('common.closeDialog')}
        onclick={() => closeModal()}
        class="!absolute end-2 top-2" />
    {:else}
      <Button
        type="button"
        variant="floating-icon"
        text={t('common.closeDialog')}
        icon="close"
        onclick={() => closeModal()}
        class="!absolute right-0 bottom-0 z-10" />
    {/if}
  </div>
</ModalContainer>
