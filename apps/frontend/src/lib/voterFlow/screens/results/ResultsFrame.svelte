<!--@component

# Results election-tab frame

The outermost of the three results levels. It owns the page chrome — the hero, the ingress and the whole-page empty state — plus the election picker or, when only one election has results to show, that election's name, then the info text of the election in view, the page-entry analytics event and both popup countdowns. The entity-tab frame below it owns the type tabs; the list below that owns the list and the drawer opener.

## Architecture

- URL is the single source of truth. The active election is `$derived` over `page.params.electionTab` (name-disjoint from the search-side `?electionId=…` AVAILABLE-array surface, which keeps its `voterContext.selectedElections` semantics — that array drives nomination + question filtering and is set by the voter at `/elections`). No local `$state` twins for URL-derivable state; no `$effect`-based sync.
- This level is the one that SURVIVES every in-results navigation: a tab switch, a drawer open and a drawer close all change params below it, so the page-entry event and the popup countdowns belong here and nowhere lower. Only an election change or a fresh entry re-runs them.
- `{@render children()}` is rendered INSIDE the `fullWidth` snippet, so the descendant-owned list stays inside `MainContent`'s full-width region. Rendering it outside that snippet would take the list out of its container.
- Chooser instead of children: when no election can be implied, this frame renders the select-an-election prompt INSTEAD of its children. The entity-tab frame below applies the same rule to its own param.

Content concerns:
- While the voter has answers, a button below the ingress opens the answer editor. With `answerEditing.inResults` off, it clears the answers instead, after a question in a dialog. The page then shows the browse state, and focus moves to its heading.
- While `bookmarks.enabled` is on, the ingress ends with a tip to bookmark, and a button to the bookmarks page stands beside the one for the answers. Both mention comparing only with `bookmarks.comparison` on.
- `customization.pages.results.hero`: the hero, through `PageHero`. A video hero plays in the layout's video player, loaded once from this layout with `retainWithin` set to the results routes: it keeps playing on tab switches, pauses without vanishing when the entity drawer opens, and is cleared when the voter leaves the results.
- The ingress, `dynamic.results.ingress.results` or `.browse`, renders as Markdown; the browse ingress's `{questionsLink}` is a Markdown link to the Questions route.

Sibling tracking concerns:
- `startFeedbackPopupCountdown` via `appSettings.results.showFeedbackPopup`
- `startSurveyPopupCountdown` via `appSettings.survey.showIn`
- `onMount` `results_ranked`/`results_browse` page-entry event
-->

<script lang="ts">
  import { onMount } from 'svelte';
  import { slide } from 'svelte/transition';
  import { MainContent } from '#layouts/main/index.ts';
  import { AccordionSelect } from '#lib/components/accordionSelect/index.ts';
  import { Button } from '#lib/components/button/index.ts';
  import { HeroEmoji } from '#lib/components/heroEmoji/index.ts';
  import { Icon } from '#lib/components/icon/index.ts';
  import { Markdown } from '#lib/components/markdown/index.ts';
  import { getLayoutContext } from '#lib/contexts/layout/index.ts';
  import { getVoterContext } from '#lib/contexts/voter/index.ts';
  import { resultsAnswerEditor } from '#lib/dynamic-components/answerEditor/index.ts';
  import { ClearAnswersModal } from '#lib/dynamic-components/clearAnswers/index.ts';
  import { PageHero, usePageHero } from '#lib/dynamic-components/pageHero/index.ts';
  import { overrideLang } from '#lib/i18n/overrides.ts';
  import { buildListRoute, narrowEntityPlural, pluralForEntityType, ROUTE } from '#lib/routes/index.ts';
  import { focusNavigationTarget } from '#lib/utils/focusNavigationTarget.ts';
  import { markdownLink } from '#lib/utils/markdown.ts';
  import { DELAY } from '#lib/utils/timing.ts';
  import { goto } from '$app/navigation';
  import { page } from '$app/state';
  import type { Election } from '@openvaa/data';
  import type { Snippet } from 'svelte';

  let { children }: { children: Snippet } = $props();

  ////////////////////////////////////////////////////////////////////
  // Get contexts
  ////////////////////////////////////////////////////////////////////

  // The reactive context getters (currentResultsElection, currentResultsEntityType, electionsWithNominations, nominationsAvailable, resultsAvailable) are read via voterCtx.X.
  // Genuinely stable members (getRoute, t, answers, track, *Countdown) remain destructured.
  //
  // appSettings and dataRoot are NOT in that set. Both are bare reactive accessors, so per CLAUDE.md's Context Destructuring Rule neither may be destructured: appSettings is value-replacing, so a destructured local stops updating, and dataRoot is identity-stable behind a #version bridge, so the destructure takes the version dependency once at init and never again.
  const voterCtx = getVoterContext();
  const { answers, getRoute, track, startFeedbackPopupCountdown, startSurveyPopupCountdown, t } = voterCtx;
  // appSettings is value-replacing: a $derived read alias is safe and correct.
  const appSettings = $derived(voterCtx.appSettings);
  // dataRoot is identity-stable: read `voterCtx.dataRoot.<prop>` directly inside the consuming tracking scope, never through an intermediate $derived alias (referential equality would suppress downstream notification and the cold/direct-URL snapshot would stay empty). See CLAUDE.md "Context Destructuring Rule" and its stable-reference carve-out.
  // Local alias for template readability. It is value-replacing, so a $derived read alias is safe and correct.
  const electionsWithNominations = $derived(voterCtx.electionsWithNominations);

  ////////////////////////////////////////////////////////////////////
  // URL-derived state
  ////////////////////////////////////////////////////////////////////
  //
  // Two name-disjoint election surfaces coexist on the URL:
  //   - ROUTE side: `page.params.electionTab` (singular) — the *selected* election whose results-page is being rendered. New.
  //   - SEARCH side: `?electionId=…` / `electionId[N]=…` (zero-or-more) — the AVAILABLE elections (voter scope set at `/elections`), surfaced via `voterContext.selectedElections`.
  // The two share NO key name (electionTab vs electionId) — different identifiers throughout the codebase. The server-side guard at `routes/(voters)/(located)/results/[[electionTab]]/+layout.ts` validates that `params.electionTab` is a member of the AVAILABLE array.
  //
  // entityTab + entity + id are route params, gated by the etPl / etSg short-name matchers. They are read at the levels that own them (the entity-tab frame and the innermost page), not here.
  //
  // Without the route segment, `voterCtx.currentResultsElection` is the only selected election with nominations. The segment comes first, so that a segment naming no selected election still renders the children and the drawer.

  const activeElectionId = $derived<string | undefined>(page.params.electionTab ?? voterCtx.currentResultsElection?.id);

  const activeElection = $derived(voterCtx.currentResultsElection);

  const _urlPlural = $derived(narrowEntityPlural(page.params.entityTab));

  // Plural → singular mapping uses American spelling. The implied entity type lives on voterContext via `currentResultsEntityType`: URL-first with default-pick fallback to the first available tab for the active election. Reading through `voterCtx.X` per the CLAUDE.md Context Destructuring Rule preserves reactivity (must not destructure).
  const activeEntityType = $derived(voterCtx.currentResultsEntityType);

  ////////////////////////////////////////////////////////////////////
  // Top bar
  ////////////////////////////////////////////////////////////////////

  const { topBarSettings } = getLayoutContext();

  $effect(() => {
    return topBarSettings.push({ actions: { bookmarks: voterCtx.voterTools.bookmarks ? 'show' : 'hide' } });
  });

  ////////////////////////////////////////////////////////////////////
  // Page hero
  ////////////////////////////////////////////////////////////////////

  const hero = usePageHero(() => voterCtx.appCustomization.current.pages?.results?.hero, {
    retainWithin: ROUTE.Results
  });

  ////////////////////////////////////////////////////////////////////
  // Start countdowns and track events
  ////////////////////////////////////////////////////////////////////

  onMount(() => {
    track(voterCtx.resultsAvailable ? 'results_ranked' : 'results_browse', {
      electionId: activeElectionId,
      entityType: activeEntityType,
      numAnswers: Object.keys(answers.answers).length
    });
  });

  // Use $effect for popup countdowns so they react to app settings updates.
  // The settings store may update after the component mounts (async data load), and the countdown functions handle repeated calls by clearing prior timeouts.
  $effect(() => {
    if (appSettings.results.showFeedbackPopup != null)
      startFeedbackPopupCountdown(appSettings.results.showFeedbackPopup);
  });

  $effect(() => {
    if (appSettings.survey?.showIn?.includes('resultsPopup') && appSettings.results.showSurveyPopup != null)
      startSurveyPopupCountdown(appSettings.results.showSurveyPopup);
  });

  ////////////////////////////////////////////////////////////////////
  // Handlers (all selector changes push to URL)
  ////////////////////////////////////////////////////////////////////

  // The absence of `reset: false` here is DELIBERATE, not an oversight beside its `handleEntityTabChange` sibling one level down: switching election replaces the whole list with different content, so the default scroll-to-top is the correct landing. Entity-tab switches keep scroll; election switches do not.
  function handleElectionChange(details: { option: unknown }): void {
    const { id } = details.option as Election;
    const plural = _urlPlural ?? pluralForEntityType(activeEntityType);
    goto(buildListRoute(id, plural, page));
    track('results_changeElection', { electionId: id });
  }

  const editor = resultsAnswerEditor();
  const hasAnswers = $derived(Object.keys(answers.answers).length > 0);

  let clearAnswersModal = $state<ClearAnswersModal>();

  function getName(e: unknown): string {
    return (e as Election).name;
  }
</script>

{#snippet pageHero()}
  <PageHero hero={hero.current} emoji={t('dynamic.results.heroEmoji')} data-testid="voter-results-hero" />
{/snippet}

{#if Object.values(voterCtx.nominationsAvailable).some(Boolean)}
  <MainContent
    title={voterCtx.resultsAvailable ? t('results.title.results') : t('results.title.browse')}
    hero={hero.inFigure ? pageHero : undefined}>
    <div class="mb-xl text-center" data-testid="voter-results-ingress">
      {#if voterCtx.resultsAvailable}
        <Markdown
          text={t('dynamic.results.ingress.results')}
          lang={overrideLang('dynamic.results.ingress.results')}
          class="not-last:mb-16" />
      {:else}
        <Markdown
          text={t('dynamic.results.ingress.browse', {
            questionsLink: markdownLink(
              t('results.ingress.questionsLinkText', { numQuestions: appSettings.matching.minimumAnswers }),
              getRoute.current('Questions')
            )
          })}
          lang={overrideLang('dynamic.results.ingress.browse')}
          class="not-last:mb-16" />
      {/if}
      {#if electionsWithNominations.length > 1}
        <p lang={overrideLang('dynamic.results.multipleElections')}>{t('dynamic.results.multipleElections')}</p>
      {/if}
      {#if voterCtx.voterTools.bookmarks}
        <p
          class="text-secondary mt-16 flex items-center justify-center gap-8"
          data-testid="voter-results-bookmark-hint">
          <Icon name="bookmark" />
          <span class="text-start"
            >{t(voterCtx.voterTools.comparison ? 'bookmarks.hint.compare' : 'bookmarks.hint.view')}</span>
        </p>
      {/if}
      {#if hasAnswers || voterCtx.voterTools.bookmarks}
        <div class="mt-md gap-x-md flex flex-wrap justify-center">
          {#if hasAnswers && editor.isAvailable}
            <Button
              onclick={editor.open}
              icon="editAnswers"
              text={t('questions.editing.editAll')}
              data-testid="voter-results-edit-answers" />
          {:else if hasAnswers}
            <Button
              onclick={() => clearAnswersModal?.openModal()}
              text={t('common.resetAnswers')}
              color="warning"
              data-testid="voter-results-clear-answers" />
          {/if}
          {#if voterCtx.voterTools.bookmarks}
            <Button
              href={getRoute.current('Bookmarks')}
              icon="bookmarks"
              text={t(voterCtx.voterTools.comparison ? 'bookmarks.view.compare' : 'bookmarks.view.list')}
              data-testid="voter-results-bookmarks" />
          {/if}
        </div>
      {/if}
    </div>

    <!-- In a project with several elections, the picker lists only the selected elections with nominations, and only when there is more than one to choose from. When there is just one, the shown election's name stands in its place as plain text, without a view-transition name. The info text of the election in view follows either. -->
    {#if voterCtx.dataRoot.elections.length > 1 && electionsWithNominations.length}
      {#if electionsWithNominations.length > 1}
        {@const activeIndex = electionsWithNominations.findIndex((e) => e.id === activeElectionId)}
        <AccordionSelect
          options={electionsWithNominations}
          {activeIndex}
          labelGetter={getName}
          onChange={handleElectionChange}
          class="-mt-md mb-lg"
          style="view-transition-name: results-election-select"
          data-testid="voter-results-election-select" />
      {:else if activeElection}
        <p class="mb-sm text-center font-bold" data-testid="voter-results-election-name">{activeElection.name}</p>
      {/if}
      {#if activeElection?.info}
        <p
          transition:slide={{ duration: DELAY.sm }}
          class="text-secondary text-center text-sm"
          data-testid="voter-results-election-info">
          {activeElection.info}
        </p>
      {/if}
    {/if}

    {#snippet fullWidth()}
      <!--
        LIST CONTAINER — `content-visibility: auto` defers layout/paint until scrolled into view. The drawer is a top-layer dialog in the root layout, so nothing in this file's source order decides whether the drawer or the list paints first on a cold deeplink.
      -->
      <div
        class="bg-base-300 bleed-x-base-300 @container flex min-h-[120vh] flex-col items-center [content-visibility:auto]"
        style="content-visibility: auto;"
        data-testid="voter-results-list-container">
        {#if activeElectionId}
          {@render children()}
        {:else}
          <p class="text-secondary mt-[2rem] text-center text-sm" transition:slide>
            {t('results.selectElectionFirst')}
          </p>
        {/if}
      </div>
    {/snippet}
  </MainContent>
{:else}
  <MainContent title={t('error.noNominations')}>
    {#snippet hero()}
      <figure role="presentation">
        <HeroEmoji emoji={t('dynamic.error.heroEmoji')} />
      </figure>
    {/snippet}

    {#snippet primaryActions()}
      <Button href={getRoute.current('Questions')} text={t('questions.title')} variant="main" icon="next" />
      <Button href={getRoute.current('Home')} text={t('common.returnHome')} />
    {/snippet}
  </MainContent>
{/if}

<ClearAnswersModal bind:this={clearAnswersModal} onClear={focusNavigationTarget} />
