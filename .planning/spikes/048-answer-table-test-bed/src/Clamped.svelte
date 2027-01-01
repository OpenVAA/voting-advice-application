<!-- A text cut to a few lines. When some of it is left out, a tap opens all of it in a popover. -->
<script lang="ts">
  import type { Snippet } from 'svelte';

  let { title, text, children }: { title: string; text: string; children: Snippet } = $props();
  const id = $props.id();
  let width = $state(0);
  let cut = $state(false);
  let box = $state<HTMLElement>();
  let button = $state<HTMLElement>();

  $effect(() => {
    void [width, text];
    if (box) cut = box.scrollHeight > box.clientHeight + 1;
  });

  /** Puts the popover below the text, or above it when there is more room there. */
  function place(event: ToggleEvent) {
    if (event.newState !== 'open' || !button) return;
    const popover = event.currentTarget as HTMLElement;
    const at = button.getBoundingClientRect();
    const below = innerHeight - at.bottom > at.top;
    popover.style.left = `${Math.max(8, Math.min(at.left, innerWidth - popover.offsetWidth - 8))}px`;
    popover.style.top = below ? `${at.bottom + 4}px` : 'auto';
    popover.style.bottom = below ? 'auto' : `${innerHeight - at.top + 4}px`;
    popover.style.maxHeight = `${(below ? innerHeight - at.bottom : at.top) - 12}px`;
  }
</script>

{#snippet short()}<span class="short" bind:this={box} bind:clientWidth={width}>{@render children()}</span>{/snippet}

{#if cut}
  <button class="more" bind:this={button} popovertarget={id} title="Show all">{@render short()}<span class="hint">Show all</span></button>
  <div {id} class="popover" popover="auto" ontoggle={place}>
    <div class="top"><b>{title}</b><button class="close" popovertarget={id} popovertargetaction="hide" aria-label="Close">×</button></div>
    <p>{text}</p>
  </div>
{:else}
  {@render short()}
{/if}

<style>
  .short { display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 3; line-clamp: 3; overflow: hidden; }
  /* The app's answer is an inline block, whose lines would not be counted */
  .short > :global(.uc-first) { display: block; }
  .more { font: inherit; text-align: inherit; cursor: pointer; width: 100%; min-height: 44px; }
  .hint { display: block; color: var(--color-primary); font-weight: 700; }
  .popover { position: fixed; inset: auto; margin: 0; width: min(360px, 100vw - 16px); overflow-y: auto; padding: 8px 8px 16px 16px; border: 1px solid var(--color-base-300); border-radius: 12px; background: var(--color-base-100); color: var(--color-base-content); box-shadow: 0 8px 32px rgb(0 0 0 / 0.25); font-size: 15px; line-height: 1.45; text-align: start; }
  .top { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
  .close { width: 44px; height: 44px; font-size: 22px; cursor: pointer; }
  p { margin: 0; padding-inline-end: 8px; }
</style>
