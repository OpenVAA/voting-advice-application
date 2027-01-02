<!--@component
Draws a screen that the table gives as a list of parts: each part goes into a place of the page. A part takes what it shows from the view controller and the voter context, so the same part can stand in any screen.

### Properties

- `parts`: The parts of the screen and its title.
-->

<script lang="ts">
  import { MainContent } from '#layouts/main/index.ts';
  import { getVoterContext } from '#lib/contexts/voter/index.ts';
  import type { Part, ScreenParts } from './screens';

  let { parts: spec }: { parts: ScreenParts } = $props();

  const voterCtx = getVoterContext();

  /** Whether any part of a place is shown, so that an empty place is left out of the page. */
  function shows(list: ReadonlyArray<Part> | undefined): boolean {
    return !!list?.some((part) => !('when' in part) || part.when(voterCtx));
  }
</script>

{#snippet place(list: ReadonlyArray<Part> | undefined)}
  {#each list ?? [] as part, i (i)}
    {#if 'part' in part}
      {#if part.when(voterCtx)}
        <part.part />
      {/if}
    {:else}
      {@const Shown = part}
      <Shown />
    {/if}
  {/each}
{/snippet}

{#snippet note()}{@render place(spec.note)}{/snippet}
{#snippet hero()}{@render place(spec.hero)}{/snippet}
{#snippet heading()}{@render place(spec.heading)}{/snippet}
{#snippet primaryActions()}{@render place(spec.actions)}{/snippet}

{@render place(spec.setup)}

<MainContent
  title={spec.title(voterCtx)}
  note={shows(spec.note) ? note : undefined}
  hero={spec.hero ? hero : undefined}
  heading={spec.heading ? heading : undefined}
  primaryActions={spec.actions ? primaryActions : undefined}
  {...spec.page}>
  {@render place(spec.body)}
</MainContent>
