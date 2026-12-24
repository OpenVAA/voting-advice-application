<!--
@component The support dialog, mounted once in the root layout. While mounted it registers its opener on the app context as `openSupportModal`, and withdraws it when unmounted; an opener passes the failure the user asks about, the entity and an address to prefill. Each opening shows a new `SupportForm`, which restores the draft a closed one left.

### Properties

- `title`: The title of the dialog. Default: `t('support.title')`
- Any valid properties of a `<Modal>` component.

### Usage

```tsx
<SupportModal />
<Button onclick={() => ctx.openSupportModal.current?.({ failure: 'read-failure' })} text="Contact support" />
```
-->

<script lang="ts">
  import { onDestroy, onMount } from 'svelte';
  import { Modal } from '#lib/components/modal/index.ts';
  import { getAppContext } from '#lib/contexts/app/index.ts';
  import SupportForm from './SupportForm.svelte';
  import type { SupportOpenInput } from '#lib/support/supportOpenInput.ts';
  import type { SupportModalProps } from './SupportModal.type';

  let { title, ...restProps }: SupportModalProps = $props();

  const ctx = getAppContext();
  const { openSupportModal, t } = ctx;

  let modalRef: Modal | undefined = $state();
  let input = $state<SupportOpenInput>({});
  /** Counts the openings, so that each shows a new form. */
  let openings = $state(0);

  /**
   * Open the dialog with what the opener passed.
   * @param opened - The failure, the entity and the address to prefill.
   */
  function open(opened?: SupportOpenInput): void {
    input = opened ?? {};
    openings++;
    modalRef?.openModal();
  }

  /**
   * Close the dialog; the form's draft stays.
   */
  function close(): void {
    modalRef?.closeModal();
  }

  onMount(() => openSupportModal.set(open));
  onDestroy(() => {
    if (openSupportModal.current === open) openSupportModal.set(undefined);
  });
</script>

<Modal
  title={title ?? t('support.title')}
  boxClass="sm:max-w-[calc(40rem_+_2_*_24px)]"
  bind:this={modalRef}
  {...restProps}>
  {#if openings > 0}
    {#key openings}
      <SupportForm {...input} onClose={close} variant="dialog" />
    {/key}
  {/if}
</Modal>
