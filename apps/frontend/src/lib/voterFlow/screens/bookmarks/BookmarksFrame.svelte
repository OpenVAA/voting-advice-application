<!--@component

# Bookmarks page

The entities the voter has bookmarked in the selected elections and constituencies, one election and type at a time, as a list or as a comparison with the voter's own answers. Each view has its address, so that the browser's back button leads from one to the other and a reload keeps the view, and the election, the type and the entities left out of the comparison stay the same between them.

- Every type of the election has its tab, also without bookmarks, where the voter can only add some. A dialog lists those not yet bookmarked, and adds to the comparison while that is in view.
- In the list, a card opens the entity's details in a drawer over the page. An entity whose bookmark is removed leaves the list at once, and the focus moves to the bookmark button of the next. The tab stays the same, also when its last bookmark is removed.
- In the comparison, so does a press of a card or an entity's marker. The voter can leave entities out, which keeps their bookmarks, and choose the order of the questions. Neither the entities nor the questions are ordered anew while the voter edits an answer, so that nothing moves away from under the finger. Without bookmarks of the election and type, the list shows instead.

Bookmarks of other elections or constituencies than those selected are only counted, because their nominations are not loaded, and so are those the results no longer hold.

### Tracking events

- `results_ranked_entity`: Dispatched when the details of an entity with a match are opened.
- `results_browse_entity`: Dispatched when those of an entity without one are.

### Settings

- `bookmarks.comparison`: Affects whether the comparison is offered.
- `answerEditing.inComparison`: Whether the voter can edit their answers in the comparison.
- `matching.distanceMetric`: The metric behind the orders by distance.
-->

<script lang="ts">
  import { untrack } from 'svelte';
  import { MainContent } from '#layouts/main/index.ts';
  import { AccordionSelect } from '#lib/components/accordionSelect/index.ts';
  import { Button } from '#lib/components/button/index.ts';
  import { ButtonWithConfirmation } from '#lib/components/buttonWithConfirmation/index.ts';
  import { Icon } from '#lib/components/icon/index.ts';
  import { drawerHost } from '#lib/components/modal/drawerHost/index.ts';
  import { tabPanelAttributes, Tabs } from '#lib/components/tabs/index.ts';
  import { getLayoutContext } from '#lib/contexts/layout/index.ts';
  import { getVoterContext } from '#lib/contexts/voter/index.ts';
  import { AddBookmarks } from '#lib/dynamic-components/addBookmarks/index.ts';
  import { BookmarksExport } from '#lib/dynamic-components/bookmarks/index.ts';
  import { ComparisonPicker, EntityComparison } from '#lib/dynamic-components/entityComparison/index.ts';
  import { openEntityDrawer } from '#lib/dynamic-components/entityDetails/index.ts';
  import { EntityList } from '#lib/dynamic-components/entityList/index.ts';
  import { ROUTE } from '#lib/routes/index.ts';
  import { groupByType, groupName, resolveBookmarks } from '#lib/utils/bookmarks.ts';
  import { nominationOrEntityId, unwrapEntity } from '#lib/utils/entities.ts';
  import { focusNavigationTarget } from '#lib/utils/focusNavigationTarget.ts';
  import { currentMatch } from '#lib/utils/matches.ts';
  import { compareMaybeWrappedEntities } from '#lib/utils/sorting.ts';
  import { ucFirst } from '#lib/utils/text/ucFirst.ts';
  import { DELAY } from '#lib/utils/timing.ts';
  import { beforeNavigate } from '$app/navigation';
  import { page } from '$app/state';
  import { createComparison } from './comparison.svelte';
  import type { Id } from '@openvaa/core';
  import type { Snippet } from 'svelte';
  import type { Bookmark, BookmarkableType } from '#lib/contexts/voter/index.ts';
  import type { ResolvedBookmarks } from '#lib/utils/bookmarks.ts';

  let { children }: { children: Snippet } = $props();

  // The reactive accessors (appSettings, dataRoot, locale, matches, selectedConstituencies, selectedElections, voterTools) are read via voterCtx.X.
  const voterCtx = getVoterContext();
  const { answers, answerSaving, bookmarks, getRoute, pinnedQuestions, questionWeights, t, track } = voterCtx;
  const { pageStyles, useTopBar } = getLayoutContext();

  useTopBar({ actions: { results: 'showAlways' } });
  pageStyles.use({ drawer: { background: 'bg-base-300' } });

  ////////////////////////////////////////////////////////////////////
  // Bookmarks by election and type
  ////////////////////////////////////////////////////////////////////

  function resolve(items: ReadonlyArray<Bookmark>): ResolvedBookmarks {
    return resolveBookmarks({
      bookmarks: items,
      constituencies: voterCtx.selectedConstituencies,
      elections: voterCtx.selectedElections,
      matches: voterCtx.matches
    });
  }

  const current = $derived(resolve(bookmarks.items));
  /** The bookmarks there were when the voter came to the page. They decide the election and the type first in view, which so stay in view when bookmarks are removed. */
  const initialItems = bookmarks.items;
  const initial = $derived(resolve(initialItems));

  const notShown = $derived(
    (['otherSelection', 'gone'] as const)
      .map((reason) => ({ reason, items: current[reason] }))
      .filter(({ items }) => items.length)
  );

  const elections = $derived(
    voterCtx.selectedElections.flatMap((election) => {
      const constituency = election.getMostSpecificConstituency(voterCtx.selectedConstituencies);
      const hasEntities = Object.values(voterCtx.matches[election.id] ?? {}).some((entities) => entities?.length);
      return constituency && hasEntities ? [{ election, constituency }] : [];
    })
  );
  let pickedElectionId = $state<Id>();
  /** The election picked, or else the first that had bookmarks. */
  const electionIndex = $derived.by(() => {
    const id = pickedElectionId ?? initial.groups[0]?.election.id;
    return Math.max(
      0,
      elections.findIndex(({ election }) => election.id === id)
    );
  });
  const electionId = $derived<Id | undefined>(elections[electionIndex]?.election.id);

  let pickedType = $state<string>();

  function ofElection({ groups }: ResolvedBookmarks): Partial<Record<string, Array<MaybeWrappedEntityVariant>>> {
    const byType = groupByType(groups.filter(({ election }) => election.id === electionId));
    return Object.fromEntries(byType.map(({ entityType, entities }) => [entityType, entities]));
  }
  const initialByType = $derived(ofElection(initial));
  const currentByType = $derived(ofElection(current));
  /** All entities of the election by type, in the order of the tabs of the results. */
  const matchesByType = $derived((electionId && voterCtx.matches[electionId]) || undefined);
  const types = $derived(
    (Object.keys(matchesByType ?? {}) as Array<BookmarkableType>).filter((type) => matchesByType?.[type]?.length)
  );
  /** The type picked, or else the first that had bookmarks. */
  const entityType = $derived(
    types.find((type) => type === pickedType) ?? types.find((type) => initialByType[type]) ?? types[0]
  );
  const tabs = $derived(
    types.map((id) => ({ id, label: ucFirst(t(`common.${id}.plural`)), count: currentByType[id]?.length ?? 0 }))
  );

  const tabsId = $props.id();
  const compareEntities = $derived(compareMaybeWrappedEntities(voterCtx.locale));
  const bookmarked = $derived(currentByType[entityType] ?? []);
  const listedEntities = $derived(bookmarked.toSorted(compareEntities));

  /** The entities to add from, in the order of the results. */
  const addable = $derived((matchesByType?.[entityType] ?? []).toSorted(compareEntities));
  /** All bookmarks, those of each type in the order of its list. */
  const exported = $derived(
    current.groups.map((group) => ({
      ...group,
      entities: groupByType([group]).flatMap(({ entities }) => entities.toSorted(compareEntities))
    }))
  );
  const canAdd = $derived(
    addable.some((item) => {
      const { nomination } = unwrapEntity(item);
      return nomination && !bookmarks.isBookmarked(nomination);
    })
  );
  let addBookmarks = $state<AddBookmarks>();

  ////////////////////////////////////////////////////////////////////
  // The two views
  ////////////////////////////////////////////////////////////////////

  const isCompareRoute = $derived(page.route.id === ROUTE.BookmarksCompare);
  const isComparing = $derived(isCompareRoute && bookmarked.length > 0);

  /** Whether the voter came from the other view, whose button is gone. The focus then moves to the one that leads back. */
  let hasSwitched = $state(false);
  beforeNavigate(({ from, to }) => {
    const views: Array<string | null | undefined> = [ROUTE.Bookmarks, ROUTE.BookmarksCompare];
    hasSwitched = views.includes(from?.route.id) && views.includes(to?.route.id);
  });

  let opened = $state.raw<MaybeWrappedEntityVariant>();
  /** The entity in a column beside the page. */
  const besideId = $derived(opened && drawerHost.hasRoom ? unwrapEntity(opened).entity.id : undefined);
  openEntityDrawer(
    () => opened && currentMatch(voterCtx.matches, opened),
    () => {
      const nomination = opened && unwrapEntity(opened).nomination;
      opened = undefined;
      // The card that opened the drawer, where the focus would return, has left with its bookmark. The page takes focus only once the drawer has slid away.
      if (!isComparing && nomination && !bookmarks.isBookmarked(nomination))
        focusNavigationTarget({ schedule: (callback) => setTimeout(callback, DELAY.sm) });
    },
    { closeOnNavigation: true, testId: 'bookmarks-drawer' }
  );

  function openEntity(item: MaybeWrappedEntityVariant): void {
    const {
      entity: { type: entityType },
      match
    } = unwrapEntity(item);
    if (match) track('results_ranked_entity', { entityType, score: match.score });
    else track('results_browse_entity', { entityType });
    opened = item;
  }

  function pickElection(index: number): void {
    opened = undefined;
    pickedElectionId = elections[index].election.id;
  }

  function pickType(id: string): void {
    opened = undefined;
    pickedType = id;
  }

  function clear(): void {
    opened = undefined;
    comparison.leftOut.clear();
    bookmarks.remove();
    focusNavigationTarget();
  }

  let list = $state<HTMLElement>();
  // Before the card of a removed bookmark leaves with the button that has the focus, move the focus to the next.
  $effect.pre(() => {
    const ids = new Set(listedEntities.map(nominationOrEntityId));
    untrack(() => {
      const buttons = [...(list?.querySelectorAll<HTMLElement>('[data-testid="entity-bookmark"]') ?? [])];
      const index = buttons.findIndex((button) => button === document.activeElement);
      if (index < 0 || ids.size >= buttons.length) return;
      const next = buttons[index + 1] ?? buttons[index - 1];
      if (next) next.focus();
      else focusNavigationTarget();
    });
  });

  function removeNotShown(items: ReadonlyArray<Bookmark>): void {
    bookmarks.remove(items);
    focusNavigationTarget();
  }

  ////////////////////////////////////////////////////////////////////
  // The comparison
  ////////////////////////////////////////////////////////////////////

  const comparison = createComparison({
    bookmarked: () => bookmarked,
    electionId: () => electionId,
    entityType: () => entityType,
    isComparing: () => isComparing
  });

  /** The width of the comparison in rem: room for the questions, and for the name and the answers of each of the compared. */
  const width = $derived(Math.max(56, 20 + 10 * comparison.compared.length));
  $effect(() => {
    if (isComparing) return pageStyles.push({ main: { minWidth: 44, maxWidth: width } });
  });
</script>

<MainContent title={t(isComparing ? 'bookmarks.compare.title' : 'bookmarks.title')}>
  {#snippet heading()}
    <h1 tabindex="-1">
      <Icon name="bookmarks" size="lg" class="me-8 inline-block align-[-0.35em]" />{t('bookmarks.title')}
    </h1>
  {/snippet}

  {#if bookmarks.items.length}
    <p class="text-center">
      {t(answerSaving.savesToDevice ? 'bookmarks.kept.onDevice' : 'bookmarks.kept.inTab')}
      {#if voterCtx.voterTools.comparison}{t('bookmarks.compare.info')}{/if}
    </p>
  {:else}
    <p class="text-center" data-testid="bookmarks-empty">{t('bookmarks.empty')}</p>
  {/if}

  {#each notShown as { reason, items }}
    <div class="mt-md gap-x-sm flex flex-wrap items-center justify-center" data-testid="bookmarks-{reason}">
      <p class="text-secondary text-center text-sm">{t(`bookmarks.${reason}`, { numBookmarks: items.length })}</p>
      <Button onclick={() => removeNotShown(items)} variant="secondary" text={t('bookmarks.remove')} />
    </div>
  {/each}

  {#if current.groups.length}
    <BookmarksExport groups={exported} class="mt-sm" />
  {/if}
  <Button
    href={voterCtx.flow.href({ view: 'results' })}
    variant="main"
    icon="results"
    text={t('bookmarks.toResults')}
    class="mt-sm max-w-sm"
    data-testid="bookmarks-to-results" />

  {#if types.length}
    {#if elections.length > 1}
      <AccordionSelect
        options={elections}
        labelGetter={(option) => groupName(option as (typeof elections)[number])}
        activeIndex={electionIndex}
        onChange={({ index = 0 }) => pickElection(index)}
        onShadedBg
        class="mt-md"
        data-testid="bookmarks-elections" />
    {:else if voterCtx.dataRoot.elections.length > 1}
      <p class="mt-md text-center font-bold">{groupName(elections[electionIndex])}</p>
    {/if}
  {/if}

  {#snippet fullWidth()}
    {#if types.length}
      <div
        class="bg-base-100 bleed-x-base-100 @container min-h-screen pt-8"
        data-testid="bookmarks-{isComparing ? 'compare' : 'list'}">
        {#if tabs.length > 1}
          <div class="pl-safemdl pr-safemdr @list:px-0 mx-auto w-full max-w-xl">
            <Tabs
              id={tabsId}
              {tabs}
              activeTab={entityType}
              onChange={({ id }) => pickType(id)}
              inverted
              data-testid="bookmarks-tabs" />
          </div>
        {/if}
        <div {...tabs.length > 1 ? tabPanelAttributes(tabsId, tabs, entityType) : {}}>
          {#if isComparing}
            <!-- The same room above the title as above the button in its place -->
            <div class="pt-12">
              <ComparisonPicker
                entities={comparison.comparable}
                leftOut={comparison.leftOut}
                onToggle={comparison.toggleLeftOut}
                onOpen={openEntity}
                onAdd={canAdd ? () => addBookmarks?.open() : undefined}
                closeHref={getRoute.current('Bookmarks')}
                focusOnNav={hasSwitched}
                class="mb-lg min-w-[min(100%-1.25rem,36rem)]"
                style="max-width: min(100% - 1.25rem, {width - 1.5}rem)" />
            </div>
            {#if comparison.compared.length}
              <!-- The headings and lines are as wide as the page, and the content is not. -->
              <EntityComparison
                entities={comparison.compared}
                questions={comparison.questions}
                infoQuestions={comparison.infoQuestions}
                order={comparison.order}
                orders={comparison.orders}
                onOrder={(id) => (comparison.order = id)}
                onOpenEntity={openEntity}
                {answers}
                {questionWeights}
                {pinnedQuestions}
                editable={voterCtx.voterTools.editInComparison}
                class="pb-safelgb"
                style="--table-pad: max(0.75rem, calc(50cqi - {width / 2 - 0.75}rem))" />
            {/if}
          {:else}
            {#if voterCtx.voterTools.comparison && bookmarked.length}
              <div class="flex justify-center py-12">
                <Button
                  href={getRoute.current('BookmarksCompare')}
                  icon="compare"
                  text={t('bookmarks.compare.open')}
                  data-sveltekit-reset={false}
                  data-focus-on-nav={hasSwitched || undefined}
                  data-testid="bookmarks-compare-link" />
              </div>
            {/if}
            <div
              bind:this={list}
              class={[
                'pb-safelgb pl-safemdl pr-safemdr @list:px-0 mx-auto w-full max-w-xl',
                !(voterCtx.voterTools.comparison && bookmarked.length) && 'pt-lg'
              ]}>
              {#if listedEntities.length}
                {#key `${electionId} ${entityType}`}
                  <EntityList
                    cards={listedEntities.map((entity) => ({
                      entity,
                      action: () => openEntity(entity),
                      shaded: true
                    }))}
                    currentId={besideId}
                    currentAction={() => (opened = undefined)}
                    keepPages
                    class="mb-md" />
                {/key}
              {/if}
              <!-- The button to add is one in both cases, so that it is still there when the dialog that brought the first bookmark closes. -->
              <div class={['flex flex-wrap', bookmarked.length ? 'justify-between' : 'justify-center']}>
                {#if bookmarked.length}
                  <ButtonWithConfirmation
                    text={t('bookmarks.clear.button')}
                    color="warning"
                    modalTitle={t('bookmarks.clear.question')}
                    confirmLabel={t('bookmarks.clear.button')}
                    onConfirm={clear}
                    data-testid="bookmarks-clear" />
                {/if}
                {#if canAdd}
                  <Button
                    onclick={() => addBookmarks?.open()}
                    icon="add"
                    text={t(bookmarked.length ? 'bookmarks.add.more' : 'bookmarks.add.first')}
                    aria-haspopup="dialog"
                    class={bookmarked.length ? 'ms-auto' : undefined}
                    data-testid="bookmarks-add-open" />
                {/if}
              </div>
            </div>
          {/if}
        </div>
      </div>
    {/if}
    {@render children()}
  {/snippet}
</MainContent>

{#if entityType}
  <!-- When no one is left to add, the button that opened the dialog is gone. -->
  <AddBookmarks
    bind:this={addBookmarks}
    entities={addable}
    {entityType}
    numCompared={isComparing ? comparison.compared.length : undefined}
    onAdd={(id) => comparison.leftOut.delete(id)}
    onClose={() => !canAdd && focusNavigationTarget()} />
{/if}
