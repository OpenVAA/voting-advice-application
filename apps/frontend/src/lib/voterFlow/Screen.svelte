<!--@component

# Screen

Shows a view from the list of its parts: each part goes into a place of the page frame. A part takes what it shows from the view controller and the voter context, so the same part can stand in any screen.

### Properties

- `spec`: The parts of the screen and its title.
-->

<script lang="ts">
  import { MainContent } from '#layouts/main/index.ts';
  import { getLayoutContext } from '#lib/contexts/layout/index.ts';
  import { getVoterContext } from '#lib/contexts/voter/index.ts';
  import { getVoterFlow } from './voterFlow.svelte';
  import type { Part, PartsScreen } from './screens';

  let { spec }: { spec: PartsScreen } = $props();

  const voterCtx = getVoterContext();
  const flow = getVoterFlow();
  const { pageStyles } = getLayoutContext();

  /** Whether any part of a place is shown, so that an empty place is left out of the frame. */
  function shows(list: Array<Part> | undefined): boolean {
    return !!list?.some((part) => !Array.isArray(part) || !part[1].when || part[1].when(voterCtx, flow));
  }

  // svelte-warning: accepted — a screen's background is set once; the host mounts a screen anew for another view.
  if (spec.tinted) pageStyles.use({ drawer: { background: 'bg-base-300' } });
</script>

{#snippet parts(list: Array<Part> | undefined)}
  {#each list ?? [] as part, i (i)}
    {@const [Component, { props = {}, when }] = Array.isArray(part) ? part : [part, {}]}
    {#if !when || when(voterCtx, flow)}
      <Component {...props} />
    {/if}
  {/each}
{/snippet}

{#snippet note()}{@render parts(spec.note)}{/snippet}
{#snippet hero()}{@render parts(spec.hero)}{/snippet}
{#snippet heading()}{@render parts(spec.heading)}{/snippet}
{#snippet primaryActions()}{@render parts(spec.actions)}{/snippet}

{@render parts(spec.setup)}

<MainContent
  title={spec.title(voterCtx, flow)}
  note={shows(spec.note) ? note : undefined}
  hero={spec.hero ? hero : undefined}
  heading={spec.heading ? heading : undefined}
  primaryActions={spec.actions ? primaryActions : undefined}
  {...spec.frame}>
  {@render parts(spec.body)}
</MainContent>
