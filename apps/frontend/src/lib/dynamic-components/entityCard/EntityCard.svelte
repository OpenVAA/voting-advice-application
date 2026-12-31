<!--@component
A card for displaying a possibly wrapped `Entity`, i.e. a candidate or a party, nomination thereof, or a match, in a list or as part of an `Entity`'s details, possibly including a matching score, sub-matches, nested `EntityCard`s and answers to specified questions.

In nested cards, the layout and rendering of contents varies from that of a parent card to make the layout more compact.
- Some elements are smaller and the title is rendered as `<h4>` instead of `<h3>`.
- The election symbol is shown next to the title.
- Nested nakedEntity cards are not rendered.

### Dynamic component

This is a dynamic component, because it accesses the `dataRoot` and other properties of the `AppContext` as well as the `VoterContext` if used within the `voter` app.

### Properties

- `action`: Custom action to take when the card is clicked, defaults to a link to the entity's `ResultEntity` route. If the card has subentities, the action will only be triggered by clicking the content above them.
- `actionHint`: What the `action` does when it is not to open the entity: an icon at the end of the card, and the action's name for assistive technology.
- `current`: Whether the entity is the one open beside the list, which marks the card's action with `aria-current`. Default: `false`
- `entity`: A possibly ranked entity, e.g. candidate or a party.
- `variant`: The context-dependent layout variant. Usually set automatically. Default: `'list'`
  - `'list'`: In a list of entities.
  - `'details'`: As part of the header of `EntityDetails`.
  - `'subcard'`: In a list of nested entity cards, e.g., the candidates for a party.
  - `'compact'`: In a list of many entities to pick from. The header only, without a background of its own.
- `maxSubcards`: The maximum number of sub-entities to show. If there are more a button will be shown for displaying the remaining ones. Default: `3`
- `showElection`: Whether to show the possible nomination's election and constituency. Default: `false`
- `headerOnly`: Whether to render the card header only: avatar, title and subtitle. Featured questions, sub-matches and sub-cards are neither rendered nor looked up, so the card needs no question data. Default: `false`
- `showType`: Whether to show the entity's type, e.g. "candidate" or "party", in the subtitle. Not shown in the `'subcard'` variant. Default: `false`
- `keepScroll`: Whether a link action keeps the scroll position. Set to `false` when the action navigates to another page rather than opening an overlay over the list. Default: `true`
- `bookmarkable`: Whether the voter can bookmark the entity on the card, when the project's settings allow bookmarks. Never offered in the `'subcard'` and `'compact'` variants or on a header-only card. Default: `true`
- `shaded`: Whether the card is shaded, to stand on a `base-100` background. Default: `false`
- Any valid attributes of an `<article>` element.

### Tracking events

- `entityCard_expandSubcards`: Fired when the list of sub-entities is expanded.

### Accessibility

- Currently, keyboard navigation is non-hierarchical even when subcards are present. In the future, this should be expanded into a more elaborate system where arrow keys or such can be used to navigate within a card with subcards.

### Usage

```tsx
<EntityCard action={getRoute.current({ route: 'ResultEntity', entityTab: 'candidates', entity: 'candidate', id: candidate.id })}
  content={candidate}>
<EntityCard content={party} variant="details">
```
-->

<script lang="ts">
  import { ENTITY_TYPE, isObjectType, OBJECT_TYPE } from '@openvaa/data';
  import { error } from '@sveltejs/kit';
  import { Avatar } from '#lib/components/avatar/index.ts';
  import { Button } from '#lib/components/button/index.ts';
  import { ElectionSymbol } from '#lib/components/electionSymbol/index.ts';
  import { EntityTag } from '#lib/components/entityTag/index.ts';
  import { Icon } from '#lib/components/icon/index.ts';
  import { InfoAnswer } from '#lib/components/infoAnswer/index.ts';
  import { MatchScore } from '#lib/components/matchScore/index.ts';
  import { SubMatches } from '#lib/components/subMatches/index.ts';
  import { getAppContext } from '#lib/contexts/app/index.ts';
  import { getVoterContext } from '#lib/contexts/voter/index.ts';
  import { BookmarkButton } from '#lib/dynamic-components/bookmarks/index.ts';
  import { cn, concatClass } from '#lib/utils/components.ts';
  import { unwrapEntity } from '#lib/utils/entities.ts';
  import { getCardQuestions } from '#lib/utils/entityCards.ts';
  import { getAllianceSummary } from '#lib/utils/getAllianceSummary.ts';
  import { findCandidateNominations, findOrganizationNominations } from '#lib/utils/matches.ts';
  import EntityCard from './EntityCard.svelte';
  import type { AnyQuestionVariant } from '@openvaa/data';
  import type { Snippet } from 'svelte';
  import type { InfoAnswerProps } from '#lib/components/infoAnswer/index.ts';
  import type { CardAction, EntityCardProps } from './EntityCard.type';

  let {
    action,
    actionHint,
    current = false,
    entity,
    variant = 'list',
    maxSubcards = 3,
    showElection,
    headerOnly: headerOnlyProp = false,
    showType = false,
    keepScroll = true,
    bookmarkable = true,
    shaded = false,
    children,
    ...restProps
  }: EntityCardProps = $props();

  ////////////////////////////////////////////////////////////////////
  // Get contexts
  ////////////////////////////////////////////////////////////////////

  const ctx = getAppContext();
  const { appType, getRoute, track, t } = ctx;
  // appSettings/dataRoot are reactive accessors — read via ctx.X, never destructure.
  const appSettings = $derived(ctx.appSettings);
  // dataRoot is identity-stable (#version-bridge): read `ctx.dataRoot` directly inside the consuming `$derived.by`, never via an intermediate `$derived` alias (stale on cold entry). See CLAUDE.md "Context Destructuring Rule".
  const voterContext = appType.current === 'voter' ? getVoterContext() : undefined;

  ////////////////////////////////////////////////////////////////////
  // Parse components, actions, subcards and questions
  ////////////////////////////////////////////////////////////////////

  type CardQuestions = Array<{
    question: AnyQuestionVariant;
    hideLabel?: boolean;
    format?: InfoAnswerProps['format'];
  }>;

  const baseId = $props.id();

  const headerOnly = $derived(headerOnlyProp || variant === 'compact');

  const parsed = $derived.by(() => {
    const unwrapped = unwrapEntity(entity);
    const { type, id } = unwrapped.entity;

    const elSym = unwrapped.nomination?.electionSymbol;

    // The default action is a link to the entity's ResultEntity route.
    // ResultEntity resolves to the 4-segment shape `[[electionTab]]/[[entityTab]]/[[entity]]/[[id]]`.
    // The `entity` (singular drawer entity-type matcher) is the entity's own `type` (candidate | organization | alliance); the `entityTab` (plural list-tab matcher) is the parent list — defaulting to the same-type plural preserves the list-plus-matching-drawer shape. The filterContext scopes per (electionId, entityTab), so a candidate drawer under a candidates list keeps that list's filters.
    const effectiveAction =
      action ??
      getRoute.current({
        route: 'ResultEntity',
        entityTab: type === 'candidate' ? 'candidates' : type === 'alliance' ? 'alliances' : 'organizations',
        entity: type,
        id,
        nominationId: unwrapped.nomination?.id
      });

    // The questions and possible submatches to display in the card TODO: Add support for all entity types by expanding the setting type to cover all of them
    let cardQuestions: CardQuestions | undefined;
    let showSubMatches = false;
    // A header-only card makes no question lookup at all: the data root throws for a question it has not loaded.
    if (!headerOnly && (type === ENTITY_TYPE.Candidate || type === ENTITY_TYPE.Organization)) {
      showSubMatches = appSettings.results.cardContents[type].includes('submatches');
      if (variant !== 'details') {
        cardQuestions = getCardQuestions({
          type,
          appSettings: appSettings,
          dataRoot: ctx.dataRoot
        });
      }
    }

    // The possible subentities to display in the card, shown only in the list variant and never in a header-only card
    let subcards: Array<EntityCardProps> | undefined;
    let subcardsMaxOverride: number | undefined; // the alliance branch overrides maxSubcards to render all member orgs
    if (
      !headerOnly &&
      variant === 'list' &&
      unwrapped.nomination &&
      isObjectType(unwrapped.nomination, OBJECT_TYPE.OrganizationNomination) &&
      appSettings.results.cardContents.organization.includes('children')
    ) {
      subcards = findCandidateNominations({
        matches: voterContext?.matches,
        nomination: unwrapped.nomination,
        locale: ctx.locale
      }).map((e) => ({
        entity: e
      }));
    } else if (
      !headerOnly &&
      variant === 'list' &&
      unwrapped.nomination &&
      isObjectType(unwrapped.nomination, OBJECT_TYPE.AllianceNomination) &&
      appSettings.results.cardContents.alliance?.includes('children')
    ) {
      subcards = findOrganizationNominations({
        matches: voterContext?.matches,
        nomination: unwrapped.nomination,
        locale: ctx.locale
      }).map((e) => ({
        entity: e
      }));
      subcardsMaxOverride = Infinity; // render all member orgs, not just top-3
    }

    // Alliance summary "X candidates across N parties" — rendered on the list-variant alliance card.
    // The drawer-header surface is rendered by EntityDetails.svelte (which itself wraps EntityCard variant=details); rendering it only on `'list'` here avoids a visible duplicate when EntityCard is consumed inside EntityDetails.
    let allianceSummary: { numCandidates: number; numParties: number } | undefined;
    if (
      !headerOnly &&
      unwrapped.nomination &&
      isObjectType(unwrapped.nomination, OBJECT_TYPE.AllianceNomination) &&
      variant === 'list'
    ) {
      allianceSummary = getAllianceSummary(unwrapped.nomination);
    }

    return {
      nakedEntity: unwrapped.entity,
      match: unwrapped.match as EntityVariantMatch | undefined,
      nomination: unwrapped.nomination,
      electionSymbol: elSym,
      action: effectiveAction,
      questions: cardQuestions,
      showSubMatches,
      subcards,
      subcardsMax: subcardsMaxOverride,
      allianceSummary
    };
  });

  /** The nomination the card's bookmark button is for, or `undefined` when it has none. */
  const bookmarkNomination = $derived.by(() => {
    if (!bookmarkable || headerOnly || variant === 'subcard') return undefined;
    const { nomination } = parsed;
    return nomination && voterContext?.bookmarks.canBookmark(nomination) ? nomination : undefined;
  });

  /** Whether the header has a place after the score. */
  const hasEnd = $derived(!!bookmarkNomination || !!actionHint);

  ////////////////////////////////////////////////////////////////////
  // Event handlers
  ////////////////////////////////////////////////////////////////////

  /** Used to toggle expansion of the subcards list */
  let showAllSubcards = $state(false);

  function handleSubcardsToggle(): void {
    showAllSubcards = !showAllSubcards;
    if (showAllSubcards) track('entityCard_expandSubcards', { length: parsed.subcards?.length ?? 0 });
  }

  ////////////////////////////////////////////////////////////////////
  // Styling
  ////////////////////////////////////////////////////////////////////

  const gridClasses = 'grid gap-md';

  /** A 1px rule drawn just above a subcard, separating it from the card or subcard before it. */
  const OFFSET_BORDER =
    "after:absolute after:top-[calc(-10rem/16)] after:right-0 after:left-0 after:border-t-md after:border-(--ghost-fill,var(--color-base-300)) after:content-['']";

  /** Keeps the score and the bookmark button level with a one-line title however tall the header is, since the button is not in the header's grid on every card. */
  const BOOKMARK_LEVEL = 'mt-[0.1875rem] self-start';

  /** The hover shading of a clickable subcard or card header. */
  const HOVER_SHADE = 'rounded-md hover:bg-base-content/20 hover:ring-4 hover:ring-base-content/20';
  const classes = $derived.by(() => {
    let c = `vaa-card relative ${gridClasses}`;
    if (variant === 'compact') c += ' px-12 py-6';
    else if (variant !== 'subcard') {
      c += ` rounded-md px-md py-16 ${shaded ? 'bg-base-300' : 'bg-base-100'}`;
      if (parsed.action) c += ' text-neutral transition-shadow ease-in-out hover:shadow-xl';
    }
    return c;
  });
</script>

<!--
Possibly wraps `content` in a clickable action. The snippet is card-local and is not exported.

### Parameters

- `action`: The action to take when the part or card is clicked. A `null`, `false` or empty-string action renders `content` bare, with no wrapping element at all.
- `shadeOnHover`: Whether to shade the wrapping element on hover. Use when applying to subcards or their parent card's header.
- `extraClass`: Classes to fold into the wrapping element's own classes. These are only applied when a wrapping element is rendered.
- `content`: The contents to wrap.

### Usage

```svelte
{@render cardAction(getRoute.current({route: 'ResultEntity', id}), false, undefined, someSnippet)}
```
-->
{#snippet cardAction(
  action: CardAction | undefined,
  shadeOnHover: boolean,
  extraClass: string | undefined,
  content: Snippet
)}
  {#if action == null || action === false || action === ''}
    {@render content()}
  {:else if typeof action === 'function'}
    <button
      onclick={action}
      aria-current={current || undefined}
      aria-label={actionHint?.label}
      aria-describedby={actionHint && `${baseId}_subtitle${parsed.match ? ` ${baseId}_callout` : ''}`}
      data-testid="entity-card-action"
      {...concatClass(
        { class: extraClass },
        cn('w-full text-start transition-all !text-neutral', shadeOnHover && HOVER_SHADE)
      )}>
      {@render content()}
    </button>
  {:else if typeof action === 'string'}
    <a
      href={action}
      aria-current={current || undefined}
      data-sveltekit-reset={keepScroll ? 'false' : undefined}
      data-testid="entity-card-action"
      {...concatClass({ class: extraClass }, cn('transition-all !text-neutral', shadeOnHover && HOVER_SHADE))}>
      {@render content()}
    </a>
  {:else}
    {error(500, `Unknown action type: ${typeof action}`)}
  {/if}
{/snippet}

{#snippet cardBody()}
  <article
    aria-labelledby="{baseId}_title {parsed.match ? `${baseId}_callout` : ''}"
    aria-describedby="{baseId}_subtitle"
    data-testid={variant === 'subcard' ? 'entity-card-subcard' : 'entity-card'}
    {...concatClass(restProps, classes)}>
    <!-- Card header -->
    {#snippet cardHeaderBody()}
      <header
        class="gap-x-md grid items-center justify-items-start"
        style="
          grid-template-columns: auto 1fr auto {hasEnd ? 'auto' : ''};
          grid-template-areas: 'avatar title callout {hasEnd ? 'end' : ''}';
          ">
        <!-- Avatar -->
        <Avatar
          entity={parsed.nakedEntity}
          linkFullImage={variant === 'details'}
          size={variant === 'subcard' ? 'sm' : undefined}
          style="grid-area: avatar" />

        <!-- Title and subtitle -->
        <div class="gap-y-xs flex min-w-0 flex-col items-start" style="grid-area: title">
          <div class="gap-sm grid grid-flow-col items-center" data-testid="entity-card-title">
            <svelte:element this={variant === 'subcard' ? 'h4' : 'h3'} id="{baseId}_title">
              {parsed.nakedEntity.name}
            </svelte:element>
            {#if variant === 'subcard' && parsed.electionSymbol}
              <ElectionSymbol text={parsed.electionSymbol} />
            {/if}
          </div>
          <div id="{baseId}_subtitle" class="gap-x-sm gap-y-xs flex flex-wrap items-center empty:hidden">
            {#if variant !== 'subcard'}
              {#if showType}
                <span class="small-label" data-testid="entity-card-type">
                  {t(`common.${parsed.nakedEntity.type}.singular`)}
                </span>
              {/if}
              {#if parsed.nomination?.parentNomination}
                <EntityTag entity={parsed.nomination.parentNomination} variant="short" />
              {/if}
              {#if parsed.electionSymbol}
                <ElectionSymbol text={parsed.electionSymbol} />
              {/if}
              {#if showElection && parsed.nomination?.election && parsed.nomination?.constituency}
                <span>
                  {parsed.nomination.election.shortName}
                  {t('common.multipleAnswerSeparator')}
                  {parsed.nomination.constituency.name}
                </span>
              {/if}
            {/if}
          </div>
        </div>

        <!-- Callout (Match) -->
        {#if parsed.match}
          <MatchScore
            id="{baseId}_callout"
            score={parsed.match.score}
            showLabel={variant !== 'subcard'}
            class={bookmarkNomination ? BOOKMARK_LEVEL : undefined}
            style="grid-area: callout" />
        {/if}

        <!-- Bookmark: the button itself in the details, and the room for it on a card -->
        {#if bookmarkNomination}
          {#if variant === 'details'}
            <BookmarkButton
              nomination={bookmarkNomination}
              class="-ms-16 -me-10 {BOOKMARK_LEVEL}"
              style="grid-area: end" />
          {:else}
            <span class="w-touch -ms-16 -me-10" style="grid-area: end"></span>
          {/if}
        {:else if actionHint}
          <Icon name={actionHint.icon} color="primary" class="mx-8" style="grid-area: end" />
        {/if}
      </header>

      <!-- Alliance summary line: "X candidates across N parties" -->
      <!-- Composed from 3 keys to work around an inlang plugin-message-format dual-selector compile bug. -->
      {#if parsed.allianceSummary}
        <p class="text-secondary text-sm">
          {t('results.alliance.summary.template', {
            candidates: t('results.alliance.summary.candidates', {
              numCandidates: parsed.allianceSummary.numCandidates
            }),
            parties: t('results.alliance.summary.parties', {
              numParties: parsed.allianceSummary.numParties
            })
          })}
        </p>
      {/if}

      <!-- Submatches -->
      {#if variant !== 'subcard' && parsed.match?.subMatches?.length && parsed.showSubMatches}
        <SubMatches
          matches={parsed.match.subMatches}
          variant={variant === 'details' ? 'loose' : undefined}
          class="mt-6" />
      {/if}

      <!-- Featured questions and answers -->
      {#if parsed.questions?.length}
        <div class="gap-md grid items-start" style="grid-template-columns: repeat(auto-fit, minmax(8rem, 1fr));">
          {#each parsed.questions as { question, hideLabel, format }}
            {@const answer = parsed.nakedEntity.getAnswer(question)}
            <!-- If `hideLabel` is true and we don't have an answer, we don't want to show anything -->
            {#if !hideLabel || answer != null}
              <div class="gap-xs grid">
                {#if !hideLabel}
                  <div class="small-label text-left">
                    {question.shortName}
                  </div>
                {/if}
                <div>
                  <InfoAnswer {answer} {question} {format} />
                </div>
              </div>
            {/if}
          {/each}
        </div>
      {/if}
    {/snippet}

    <!-- ...but if subcards are present, only the card header is clickable -->
    {@render cardAction(
      variant !== 'details' && parsed.subcards?.length ? parsed.action : false,
      true,
      gridClasses,
      cardHeaderBody
    )}

    <!-- Subentities -->
    {#if parsed.subcards?.length}
      <div class="mt-md gap-lg grid empty:mt-0">
        {#each parsed.subcards.slice(0, showAllSubcards ? undefined : (parsed.subcardsMax ?? maxSubcards)) as ecProps}
          <EntityCard variant="subcard" {...concatClass(ecProps, OFFSET_BORDER)} />
        {/each}
        {#if parsed.subcards.length > (parsed.subcardsMax ?? maxSubcards)}
          <div class={cn(OFFSET_BORDER, '-my-md relative after:!top-0')}>
            <Button
              onclick={handleSubcardsToggle}
              variant="secondary"
              color="secondary"
              class="mx-auto"
              text={showAllSubcards
                ? t('entityCard.hideAllCandidates')
                : t('entityCard.showAllCandidates', {
                    numCandidates: parsed.subcards.length
                  })} />
          </div>
        {/if}
      </div>
    {/if}

    {@render children?.()}
  </article>
{/snippet}

{#snippet card()}
  <!-- If there are no subcards, we make the whole card clickable... -->
  {@render cardAction(
    variant === 'details' || parsed.subcards?.length ? false : parsed.action,
    variant === 'subcard',
    variant === 'compact' ? 'hover:bg-base-300 focus-visible:-outline-offset-2' : undefined,
    cardBody
  )}
{/snippet}

{#if bookmarkNomination && variant === 'list'}
  <!-- The button cannot be inside the card's link, so it is its sibling, over the room the header leaves for it. Its hover fill is the one for the card, not for the surface the card is on. -->
  <div class="relative">
    {@render card()}
    <BookmarkButton
      nomination={bookmarkNomination}
      class="!absolute end-0 top-16 {shaded
        ? '[--ghost-fill:var(--color-base-100)]'
        : '[--ghost-fill:var(--color-base-300)]'} {BOOKMARK_LEVEL}" />
  </div>
{:else}
  {@render card()}
{/if}
