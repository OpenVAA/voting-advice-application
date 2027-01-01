<!-- The bookmarks and their comparison as one page, laid out as `MainContent` and the results lay theirs out. -->
<script lang="ts">
  import { tick } from 'svelte';
  import { SvelteSet } from 'svelte/reactivity';
  import AccordionSelect from '#lib/components/accordionSelect/AccordionSelect.svelte';
  import { Button } from '#lib/components/button/index.ts';
  import { Icon } from '#lib/components/icon/index.ts';
  import { drawerHost } from '#lib/components/modal/drawerHost/index.ts';
  import { tabPanelAttributes } from '#lib/components/tabs/index.ts';
  import { bookmarkKey } from '#lib/contexts/voter/bookmarkState.svelte.ts';
  import { getVoterContext } from '#lib/contexts/voter/index.ts';
  import { openEntityDrawer } from '#lib/dynamic-components/entityDetails/index.ts';
  import { EntityList } from '#lib/dynamic-components/entityList/index.ts';
  import { groupName, resolveBookmarks } from '#lib/utils/bookmarks.ts';
  import { unwrapEntity } from '#lib/utils/entities.ts';
  import { currentMatch } from '#lib/utils/matches.ts';
  import { compareMaybeWrappedEntities } from '#lib/utils/sorting.ts';
  import { ucFirst } from '#lib/utils/text/ucFirst.ts';
  import AddMore from './AddMore.svelte';
  import { bed } from './bed.svelte';
  import Comparison from './Comparison.svelte';
  import CountTabs from './CountTabs.svelte';
  import ShareMenu from './ShareMenu.svelte';

  const ctx = getVoterContext();
  const { bookmarks, t } = ctx;
  const tabsId = $props.id();

  const resolve = (items: typeof bookmarks.items) =>
    resolveBookmarks({ bookmarks: items, constituencies: ctx.selectedConstituencies, elections: ctx.selectedElections, matches: ctx.matches }).groups;

  /** As today, a bookmark removed here stays in the list until the voter leaves the page, so that it can be put back. */
  let initial = $state.raw(bookmarks.items);
  const listed = $derived(resolve([...new Map([...initial, ...bookmarks.items].map((item) => [bookmarkKey(item), item])).values()]));
  const current = $derived(resolve(bookmarks.items));

  const elections = $derived(ctx.selectedElections.map((election) => ({ election, constituency: election.getMostSpecificConstituency(ctx.selectedConstituencies)! })));
  let electionIndex = $state(0);
  let entityType = $state('candidate');
  let comparing = $state(false);

  const typeOf = (item: MaybeWrappedEntityVariant) => unwrapEntity(item).entity.type;
  const inElection = (groups: typeof listed) => groups.find(({ election }) => election === elections[electionIndex].election)?.entities ?? [];
  /** All types of the election, also those without bookmarks. */
  const types = $derived(['candidate', 'organization'].filter((type) => bed.matches[elections[electionIndex].election.id][type as 'candidate'].length));
  const type = $derived(types.includes(entityType) ? entityType : types[0]);
  const saved = $derived(inElection(current).filter((item) => typeOf(item) === type));
  const tabs = $derived(
    types.map((id) => ({ id, label: ucFirst(t(`common.${id}.plural`)), count: inElection(current).filter((item) => typeOf(item) === id).length }))
  );
  const cards = $derived.by(() => {
    const own = inElection(listed).filter((item) => typeOf(item) === type);
    return (bed.knobs.list === 'match' ? own.toSorted(compareMaybeWrappedEntities('en') as never) : own).map((entity) => ({ entity, action: () => (opened = entity) }));
  });
  /** Nothing to compare: the list shows, and the comparison comes back with a bookmark. */
  const isComparison = $derived(comparing && saved.length > 0);

  /** Kept while the voter goes between the list and the comparison. */
  const leftOut = new SvelteSet<string>();
  const inSaved = $derived(bed.knobs.list === 'match' ? saved.toSorted(compareMaybeWrappedEntities('en') as never) : saved);

  /** In rem: room for the questions, and for the name and the answers of each of the compared, as today. */
  const numCompared = $derived(saved.filter((item) => !leftOut.has(unwrapEntity(item).nomination!.id)).length);
  const width = $derived(Math.max(56, 20 + 10 * numCompared));
  // As the results: the content no wider than the text, only the background from edge to edge
  const LIST_CLASS = 'mx-auto w-full max-w-xl px-10 @min-[38rem]:px-0';
  /** Whether there is anyone left to add. */
  const canAdd = $derived(type !== undefined && bed.matches[elections[electionIndex].election.id][type as 'candidate'].some((item: MaybeWrappedEntityVariant) => !bookmarks.isBookmarked(unwrapEntity(item).nomination!)));
  let addMore = $state<AddMore>();

  const isInverted = $derived(bed.knobs.colours === 'inverted');
  $effect(() => {
    bed.comparing = isComparison;
  });

  /** The button that was pressed goes, so the focus moves to the one that leads back. */
  async function showComparison(show: boolean): Promise<void> {
    change(() => (comparing = show));
    await tick();
    document.querySelector<HTMLElement>(`[data-testid=${show ? 'close-comparison' : 'toggle'}]`)?.focus({ preventScroll: true });
  }

  /** What was cleared does not stay in the list, unlike a bookmark removed by its own button. */
  async function clear(): Promise<void> {
    bookmarks.remove();
    change(() => (initial = []));
    leftOut.clear();
    await tick();
    document.querySelector<HTMLElement>('[data-testid=add-more]')?.focus({ preventScroll: true });
  }

  let opened = $state.raw<MaybeWrappedEntityVariant>();
  openEntityDrawer(
    () => opened && currentMatch(ctx.matches, opened),
    () => (opened = undefined),
    { testId: 'details' }
  );
  const besideId = $derived(opened && drawerHost.hasRoom ? unwrapEntity(opened).entity.id : undefined);
  /** The entity shown is no longer among those in view. */
  function change(apply: () => void): void {
    opened = undefined;
    apply();
  }
</script>

<div class={['flex min-h-screen flex-col', isInverted && 'inverted']}>
  <div class={['pt-lg flex flex-col items-center', isInverted && 'intro bg-base-300 bleed-x-base-300']} data-testid="intro">
    <div class="py-lg w-full max-w-xl px-16 text-center">
      <h1 tabindex="-1"><Icon name="bookmarks" size="lg" class="me-8 inline-block align-[-0.35em]" />{t('bookmarks.title')}</h1>
    </div>
    <div class="pb-lg flex w-full max-w-xl flex-col items-center px-16">
      <p class="text-center">
        {#if bookmarks.items.length}{t('bookmarks.kept.onDevice')} You can also compare bookmarked contestants.{:else}{t('bookmarks.empty')}{/if}
      </p>
      <div class={['mt-sm', !bookmarks.items.length && 'hidden']} data-testid="share">
        <div class="hidden flex-wrap justify-center sm:flex">
          <Button icon="share" text="Share the list" class="w-auto" />
          <Button icon="copy" text={t('bookmarks.export.copy')} class="w-auto" />
          <Button icon="mail" text={t('bookmarks.export.email')} class="w-auto" />
        </div>
        <div class="sm:hidden"><ShareMenu /></div>
      </div>
      <!-- Leads nowhere here: the test bed has no results -->
      <Button variant="main" icon="results" text="Full results" class="mt-sm mb-md max-w-sm" data-testid="to-results" />
      <AccordionSelect options={elections.map(groupName)} activeIndex={electionIndex} onChange={({ index = 0 }) => change(() => (electionIndex = index))} />
    </div>
  </div>

  <div
    class={['@container flex w-full grow flex-col', isComparison || isInverted ? 'bg-base-100' : 'bg-base-300 bleed-x-base-300']}
    data-testid="area"
    data-view={isComparison ? 'comparison' : 'list'}>
    {#if tabs.length > 1}
      <div class={isInverted ? 'pt-8' : 'bg-base-300 bleed-x-base-300'} data-testid="tabs-strip">
        <div class={LIST_CLASS}>
          <CountTabs id={tabsId} {tabs} activeTab={type} inverted={isInverted} onChange={({ id }) => change(() => (entityType = id!))} />
        </div>
      </div>
    {/if}
    <div {...tabs.length > 1 ? tabPanelAttributes(tabsId, tabs, type) : {}}>
      {#if saved.length && !isComparison}
        <div class="flex justify-center py-12">
          <Button
            onclick={() => showComparison(true)}
            icon="compare"
            iconPos="start"
            text={t('bookmarks.compare.open')}
            data-testid="toggle" />
        </div>
      {/if}
      {#if isComparison}
        <div class="pt-12">
          {#key `${electionIndex} ${type}`}
            <Comparison {width} items={inSaved} electionId={elections[electionIndex].election.id} {leftOut} onOpen={(item) => (opened = item)} onClose={() => showComparison(false)} onAdd={canAdd ? () => addMore?.open() : undefined} />
          {/key}
        </div>
      {:else}
        <div class="{LIST_CLASS} pb-lg" class:pt-lg={!saved.length}>
          {#if cards.length}
            {#key `${electionIndex} ${type}`}
              <EntityList {cards} currentId={besideId} currentAction={() => (opened = undefined)} class="mb-md" />
            {/key}
          {/if}
          <!-- One button for both cases, so that it is still there when the popup that brought the first bookmark closes -->
          <div class={['flex flex-wrap', saved.length ? 'justify-between' : 'justify-center']} data-testid="list-end">
            {#if saved.length}
              <Button text="Clear bookmarks" color="warning" class="w-auto" data-testid="clear" onclick={clear} />
            {/if}
            {#if canAdd}
              <Button icon="add" iconPos="start" text={saved.length ? 'Add more' : 'Add bookmarks'} class={saved.length ? 'ms-auto w-auto' : 'w-auto'} data-testid="add-more" onclick={() => addMore?.open()} />
            {/if}
          </div>
        </div>
      {/if}
    </div>
  </div>
</div>

{#if type}
  {#key `${electionIndex} ${type}`}
    <AddMore bind:this={addMore} electionId={elections[electionIndex].election.id} {type} comparing={isComparison ? numCompared : undefined} onAdd={(id) => leftOut.delete(id)} />
  {/key}
{/if}

<style>
  .intro :global([role='group'] > button) { background-color: var(--color-base-100); }
  /* Tinted cards on white: what was tinted on them turns white */
  .inverted :global([data-testid='entity-list'] [data-testid='entity-card']) { background-color: var(--color-base-300); --ghost-fill: var(--color-base-100); }
  .inverted :global([data-testid='entity-list'] .radial-progress::before) {
    background:
      radial-gradient(farthest-side, currentColor 98%, #0000) top/var(--thickness) var(--thickness) no-repeat,
      conic-gradient(currentColor calc(var(--value) * 1%), #0000 0),
      var(--color-base-100);
  }
  .inverted :global([data-testid='entity-list'] [data-testid='entity-bookmark']) { --ghost-fill: var(--color-base-100); }
  .inverted :global([data-testid='entity-list'] figure.bg-base-300) { background-color: var(--color-base-100); }
</style>
