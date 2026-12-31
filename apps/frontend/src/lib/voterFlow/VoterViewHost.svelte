<!--@component

# Voter view host

Shows the screen the view controller decides for the address: the wanted view, or the view that stands in for it while a condition is unmet. Changes the address when the wanted view is not served, and loads the data of the selection while a view needs it.
-->

<script lang="ts">
  import { onMount, untrack } from 'svelte';
  import { Loading } from '#lib/components/loading/index.ts';
  import { getVoterContext } from '#lib/contexts/voter/index.ts';
  import { browser } from '$app/env';
  import { goto } from '$app/navigation';
  import { page } from '$app/state';
  import LinkedEntityNotice from './parts/LinkedEntityNotice.svelte';
  import QuestionsTopBar from './parts/QuestionsTopBar.svelte';
  import Screen from './Screen.svelte';
  import { SCREENS } from './screens';
  import LocatedData from './screens/LocatedData.svelte';
  import { VIEW_GATES } from './views';
  import { getVoterFlow } from './voterFlow.svelte';
  import type { Snippet } from 'svelte';

  let { children }: { children: Snippet } = $props();

  const voterCtx = getVoterContext();
  const flow = getVoterFlow();
  const resolution = $derived(flow.resolution);

  /** Whether the wanted view needs the data of a selection that is made. */
  const loadsData = $derived(
    !!resolution &&
      VIEW_GATES[resolution.intent.view](flow.facts).includes('dataReady') &&
      !!flow.selection.electionId &&
      !!flow.selection.constituencyId
  );

  const inQuestions = $derived(
    !!resolution && ['questionsIntro', 'categoryIntro', 'question'].includes(resolution.intent.view)
  );

  // An address that names the selection, as a link made earlier does, gives it to the tab's state and loses it.
  $effect(() => {
    if (!browser || !voterCtx.chosenSelection.inAddress) return;
    // Untracked: taking the ids in reads the stored choice it writes.
    untrack(() => {
      voterCtx.chosenSelection.absorbAddress();
      const url = new URL(page.url.href);
      for (const key of [...url.searchParams.keys()])
        if (/^(electionId|constituencyId)(\[|$)/.test(key)) url.searchParams.delete(key);
      goto(url, { replace: true, reset: false });
    });
  });

  $effect(() => {
    if (browser && flow.intent?.entity) flow.readLinked();
  });

  // An address that asks to start the answering from its question, as a link from outside the app does. The Command leaves the parameter out of the address it goes to.
  let startedFrom: string | undefined;
  $effect(() => {
    if (!browser || resolution?.view !== 'question' || !page.url.searchParams.get('start')) return;
    // Once for an address: the Command changes the facts this effect reads.
    if (startedFrom === page.url.href) return;
    startedFrom = page.url.href;
    untrack(() => flow.commands.startFromQuestion({}));
  });

  /** The views that work without the browser's script: text and links. */
  const READ_ONLY_VIEWS: ReadonlySet<string> = new Set(['home', 'intro', 'info', 'about', 'privacy']);

  let hydrated = $state(false);
  onMount(() => {
    hydrated = true;
  });

  const forwardTo = $derived(resolution?.forwarded ? flow.href(resolution.intent) : undefined);
  $effect(() => {
    if (browser && forwardTo) goto(forwardTo, { replace: true });
  });

  const screen = $derived(
    !resolution || resolution.view === 'maintenance' ? ('route' as const) : SCREENS[resolution.view]
  );
</script>

{#if loadsData}
  <LocatedData />
{/if}

{#if inQuestions}
  <QuestionsTopBar />
{/if}

{#if flow.notices.length}
  {#key flow.notices[0]}
    <LinkedEntityNotice notice={flow.notices[0]} />
  {/key}
{/if}

<!-- A view the server drew cannot be used before the browser has taken it over, except the views that are only read. -->
<div class="contents" inert={!hydrated && !READ_ONLY_VIEWS.has(resolution?.view ?? 'home')}>
  {#if forwardTo}
    <Loading />
  {:else if screen === 'route'}
    {@render children?.()}
  {:else if 'whole' in screen}
    {@const Whole = screen.whole}
    <Whole />
  {:else}
    {#key resolution?.view}
      <Screen spec={screen} />
    {/key}
  {/if}
</div>
