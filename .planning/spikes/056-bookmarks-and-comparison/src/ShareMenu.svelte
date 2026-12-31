<!-- The ways to share the list behind one button, for a phone. -->
<script lang="ts">
  import { Button } from '#lib/components/button/index.ts';
  import { Icon } from '#lib/components/icon/index.ts';
  import { getAppContext } from '#lib/contexts/app/index.ts';
  import { rovingIndex } from '#lib/utils/aria/rovingIndex.ts';

  const { t } = getAppContext();
  const items = [['share', 'Share the list'], ['copy', t('bookmarks.export.copy')], ['mail', t('bookmarks.export.email')]] as const;

  let open = $state(false);
  let root: HTMLElement;
  const buttons = () => [...root.querySelectorAll<HTMLButtonElement>('[role=menuitem]')];
  $effect(() => {
    if (open) buttons()[0]?.focus();
  });
  function close(): void {
    open = false;
    root.querySelector<HTMLElement>('[aria-haspopup]')?.focus();
  }
  function keydown(event: KeyboardEvent): void {
    if (event.key === 'Escape') return close();
    if (event.key === 'Tab') return void (open = false);
    const next = rovingIndex(event, buttons().indexOf(document.activeElement as HTMLButtonElement), items.length, 'vertical');
    if (next === undefined) return;
    event.preventDefault();
    buttons()[next].focus();
  }
</script>

<div bind:this={root} class="relative z-5">
  <Button icon="share" text="Share list" aria-haspopup="menu" aria-expanded={open} data-testid="share-menu" onclick={() => (open = !open)} />
  {#if open}
    <div class="fixed inset-0" role="presentation" onclick={() => (open = false)}></div>
    <div role="menu" tabindex="-1" aria-label="Share list" class="bg-base-100 border-base-300 absolute start-1/2 top-full w-max -translate-x-1/2 overflow-hidden rounded-lg border py-4 shadow-xl" onkeydown={keydown}>
      {#each items as [icon, text] (icon)}
        <button type="button" role="menuitem" tabindex="-1" class="hover:bg-base-300 focus-visible:bg-base-300 min-h-touch text-primary flex w-full cursor-pointer items-center gap-8 px-16 text-start outline-none" onclick={close}><Icon name={icon} />{text}</button>
      {/each}
    </div>
  {/if}
</div>
