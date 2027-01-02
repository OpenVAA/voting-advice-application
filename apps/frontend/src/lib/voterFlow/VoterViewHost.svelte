<!--@component
Draws the view that the view controller shows for the address, from the table of screens. The one place where a view of the Voter App is mounted.

While the address asks for a view that needs the voter's selection, the data of the selection is provided beside the view, and a loading screen is drawn until the controller says that nothing is pending.

Where the controller leads on from the address and only the browser can know it, past an introduction the project does not show or from a question outside the chosen categories to their selection, the host goes there and draws the loading screen meanwhile.

### Properties

- `children`: The page of the address's own route, drawn for an address that is no view of the Voter App.
-->

<script lang="ts">
  import { untrack } from 'svelte';
  import { Loading } from '#lib/components/loading/index.ts';
  import { getVoterContext } from '#lib/contexts/voter/index.ts';
  import { page } from '$app/state';
  import ScreenFrames from './ScreenFrames.svelte';
  import { SCREENS } from './screens';
  import LocatedData from './screens/LocatedData.svelte';
  import { isLocatedView } from './views';
  import type { Snippet } from 'svelte';
  import type { VoterView } from './views';

  let { children }: { children?: Snippet } = $props();

  /** The views shown in place of any located view. */
  const IN_PLACE_OF_LOCATED: ReadonlyArray<VoterView> = ['maintenance', 'full', 'loadError'];

  const voterCtx = getVoterContext();
  const flow = voterCtx.flow;

  const asked = $derived(flow.intent?.view);
  const located = $derived(!!asked && isLocatedView(asked));
  const spec = $derived(asked ? SCREENS[flow.resolution.view] : undefined);
  /** A located view is drawn once the controller shows it with nothing pending. Until then, and unless another view is shown in its place, the screen loads. */
  const loading = $derived(
    located &&
      !IN_PLACE_OF_LOCATED.includes(flow.located.view) &&
      (flow.located.view !== 'results' || !!flow.located.pending || !!flow.forward)
  );

  $effect(() => {
    const to = flow.forward;
    if (!to || !located || flow.located.view !== 'results' || flow.located.pending) return;
    // The address of a question outside the chosen categories stays in the history, so that Back returns to it.
    const replace = flow.resolution.unmet !== 'questionChosen';
    untrack(() => flow.go(to, { replace }));
  });
</script>

{#if !spec}
  {@render children?.()}
{:else}
  {#if located}
    <LocatedData data={page.data as never} />
  {/if}
  {#if loading}
    <Loading />
  {:else}
    <ScreenFrames within={spec.within ?? []} screen={spec.screen} parts={spec.parts} data={page.data} />
  {/if}
{/if}
