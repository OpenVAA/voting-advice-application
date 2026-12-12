<!--@component

# Contestant app nomination editor: the constituency step

Asks for the constituency the entity the user edits stands in, one for each election, or for an organization, which stands in several constituencies of one election, the constituencies it stands in. See `+page.ts` for the redirects that pass the step over.

- **What is listed**: one selector for each chosen election that has several constituencies. An election with a single constituency has nothing to choose and is not listed. While a constituency group is chosen first, one selector over that group stands for every election that admits the entity's type.
- **Several constituencies in one election**: for an organization the selector is a list of checkboxes, so that several constituencies can be selected in each election. Each election has a list of its own, also where two elections share a constituency group, and what is selected in one is not selected in the other.
- **An election in which the entity holds several nominations** has no selector, unless the entity is an organization. In its place a section headed by the election says that those nominations are kept as they are and are changed on the next step. No further constituency can be added in that election.
- **What is selected on arrival**: for each election listed, the constituency of it that the address names; otherwise the constituency of the entity's one nomination in that election; and otherwise none. For an organization, every constituency of the election the address names, and otherwise those of all its nominations in that election. While a constituency group is chosen first, the one selector shows a constituency as selected only where its group holds it.
- **Selecting another constituency than the stored one** writes nothing: the details step shows the nomination at the new constituency and names the previous one.
- **Continue** is enabled once every selector has a constituency, at least one in each election. It leads to the details step and passes the chosen elections and constituencies on in the address; for an organization each constituency with the election it was selected in. While a constituency group is chosen first it leads to the election step when several elections are held in the chosen constituency, and it is disabled when none is.
- **A constituency with no election**: while a constituency group is chosen first and no election that admits the entity's type is held in the selected constituency, nor in a constituency it lies in, one sentence under the selector says so. It stays until another constituency is selected.
- **Cancel** leads to the nominations view.
- **While the constituencies are not on the page**, which is the case in the server-rendered markup, a loading indicator stands in the selectors' place and Continue is in its loading form, so a selector that is shown is one a user can operate.

Nothing is written on this step. When a save on the details step was not stored and reading the page's data again forwarded the user here, a message under the ingress says once that the nominations have changed.

Everything that differs between entity types is a text whose key the page builds from the selected entity's type.

### Settings

- `elections.startFromConstituencyGroup`: Whether one constituency group is chosen before the election, as one selector for every election.

### Accessibility

- The message of a forwarded save is in a status region (`role="status"`), which is always rendered so that the message is announced.
- Each selector is labelled by the selector component, and with several elections each is headed by its election's name. The checkboxes of a constituency group are a group labelled by the group.
- A section that stands in for a selector is headed by its election's name, at the level of the selectors' headings.
- The sentence for a constituency with no election is a status message (`role="status"`), since it appears in answer to a selection while Continue, which it describes, is disabled and takes no focus.
-->

<script lang="ts">
  import { onMount } from 'svelte';
  import { MainContent } from '#layouts/main/index.ts';
  import { Button } from '#lib/components/button/index.ts';
  import { ConstituencySelector, MultiConstituencySelector } from '#lib/components/constituencySelector/index.ts';
  import { ErrorMessage } from '#lib/components/errorMessage/index.ts';
  import { Loading } from '#lib/components/loading/index.ts';
  import {
    admissibleElectionsOf,
    forwardedOutcome,
    NOMINATION_REFUSAL_MESSAGE
  } from '#lib/contestant/nominations/index.ts';
  import { servedEntityTypeOf } from '#lib/contestant/utils/entityDescriptor.ts';
  import { getContestantContext } from '#lib/contexts/contestant/index.ts';
  import { electionsHeldIn, usesSingleConstituencyGroup } from '#lib/routes/index.ts';
  import { goto } from '$app/navigation';
  import {
    afterConstituencies,
    constituenciesOf,
    constituenciesStoodFor,
    EDITOR_STEP_ROUTE,
    selectionSearch
  } from '../stepSelection';
  import type { Id } from '@openvaa/core';
  import type { PageData } from './$types';

  let { data }: { data: PageData } = $props();

  ////////////////////////////////////////////////////////////////////
  // Get contexts
  ////////////////////////////////////////////////////////////////////

  // appSettings, dataRoot and selectedEntity are reactive accessors: read via contestantCtx.X inside the tracking scope, never destructured, and dataRoot never through an alias.
  const contestantCtx = getContestantContext();
  const { getRoute, t } = contestantCtx;

  /** What a save refused on the details step says here, when reading the page's data again forwarded the user to this step. */
  let forwardedMessage = $state<string | undefined>();
  onMount(() => {
    const entity = contestantCtx.selectedEntity;
    const outcome = entity ? forwardedOutcome.take(entity) : undefined;
    if (outcome) forwardedMessage = t(NOMINATION_REFUSAL_MESSAGE[outcome]);
  });

  ////////////////////////////////////////////////////////////////////
  // The elections a constituency is chosen for
  ////////////////////////////////////////////////////////////////////

  /** The id of the sentence that describes Continue while no admissible election is held in the selected constituency. */
  const NO_ELECTION_ID = 'contestant-nomination-constituencies-no-election';
  /** The id of the sentence that asks for a constituency while the selection is incomplete. */
  const SELECT_FIRST_ID = 'contestant-nomination-constituencies-select-first';

  /** The type whose texts the page shows: each text that differs by type alone has a key ending in it. */
  const textType = $derived(servedEntityTypeOf(contestantCtx.selectedEntity?.type));

  /** Whether the elections and the constituencies are on the page. They are not in the server-rendered markup. */
  const ready = $derived(
    contestantCtx.dataRoot.elections.length > 0 && contestantCtx.dataRoot.constituencies.length > 0
  );

  /** The elections that admit the entity's type, in the order the application lists elections. */
  const admissible = $derived.by(() => {
    const entityType = contestantCtx.selectedEntity?.type;
    return entityType ? admissibleElectionsOf(contestantCtx.dataRoot.elections, entityType) : [];
  });

  /** The constituency group that is chosen first, as one selector for every election. Its lookup does not throw while the constituencies are not on the page. */
  const useSingleGroup = $derived(
    usesSingleConstituencyGroup({
      appSettings: contestantCtx.appSettings,
      constituencyGroups: contestantCtx.dataRoot.constituencyGroups
    })
  );

  /** The elections handed to the selector, as the step's load names them: every admissible election while one group is chosen first, and otherwise the chosen elections that have a constituency to choose. */
  const toChoose = $derived.by(() => {
    if (!ready) return [];
    const ids = data.nominationConstituencyChoice.toChoose;
    return admissible.filter((election) => ids.includes(election.id));
  });

  /** The chosen elections that have a section in a selector's place, as the step's load names them: those in which the entity holds several nominations. */
  const kept = $derived.by(() => {
    if (!ready) return [];
    const ids = data.nominationConstituencyChoice.kept;
    return admissible.filter((election) => ids.includes(election.id));
  });

  ////////////////////////////////////////////////////////////////////
  // The selection
  ////////////////////////////////////////////////////////////////////

  /** Whether several constituencies are selected in one election, with the checkboxes of `MultiConstituencySelector`. */
  const severalConstituencies = $derived(data.nominationConstituencyChoice.severalConstituencies);

  /** The id of the constituency selected for each election, where one is selected in each. It starts from what the step's load answers, and is the user's from then on. */
  let selected = $state<{ [electionId: Id]: Id }>(constituencyOnArrival());

  /** The ids of the constituencies selected in each election, by the election's id, where several are selected in one election. It starts from what the step's load answers, and is the user's from then on. */
  let selectedMany = $state<Record<Id, Array<Id>>>(constituenciesOnArrival());

  /** Whether every selector has a constituency. Bound to the selector. */
  let selectionComplete = $state(false);
  /** The element around the constituency selector, in which the disabled Continue looks for the first control to focus. */
  let selectorArea = $state<HTMLElement>();

  /**
   * The constituency selected on arrival for each election the selector is handed.
   */
  function constituencyOnArrival(): { [electionId: Id]: Id } {
    const selection: { [electionId: Id]: Id } = {};
    for (const [electionId, ids] of Object.entries(data.nominationConstituencyChoice.onArrival))
      if (ids[0]) selection[electionId] = ids[0];
    return selection;
  }

  /**
   * The constituencies selected on arrival in each election the selector is handed.
   */
  function constituenciesOnArrival(): Record<Id, Array<Id>> {
    return Object.fromEntries(
      Object.entries(data.nominationConstituencyChoice.onArrival).map(([electionId, ids]) => [electionId, [...ids]])
    );
  }

  /** The ids of the constituencies the selector offers: those of the group chosen first, or those of the elections it is handed. */
  const offeredIds = $derived(
    new Set(
      (useSingleGroup ? [useSingleGroup] : toChoose.flatMap((election) => election.constituencyGroups)).flatMap(
        (group) => group.data.constituencyIds
      )
    )
  );

  /** Where several are selected in one election and each election has a selector of its own: the ids of the constituencies selected in each election the selector is handed, by the election's id, only those of the election's groups. `undefined` otherwise. */
  const chosenByElection = $derived.by(() => {
    if (!severalConstituencies || useSingleGroup) return undefined;
    const byElection: Record<Id, Array<Id>> = {};
    for (const election of toChoose) {
      const own = new Set(election.constituencyGroups.flatMap((group) => group.data.constituencyIds));
      const ids = (selectedMany[election.id] ?? []).filter((id) => own.has(id));
      if (ids.length) byElection[election.id] = ids;
    }
    return byElection;
  });

  /** The ids of the selected constituencies, each once. Where several are selected in one election, only those the selector offers. */
  const chosenConstituencyIds = $derived(
    severalConstituencies
      ? [...new Set(Object.values(chosenByElection ?? selectedMany).flat())].filter((id) => offeredIds.has(id))
      : [...new Set(Object.values(selected).filter((id) => id))]
  );

  /** The selection Continue goes on with: the elections of the address and the constituencies selected, with the election each was selected in where each election has a selector of its own. */
  const chosenSelection = $derived({
    electionIds: data.nominationSelection.electionIds,
    constituencyIds: chosenConstituencyIds,
    ...(chosenByElection ? { constituencyIdsByElection: chosenByElection } : {})
  });

  /** Where Continue leads. `undefined` when a constituency group is chosen first and no admissible election is held in the selected constituency or in a constituency it lies in. */
  const forward = $derived(
    ready
      ? afterConstituencies({
          appSettings: contestantCtx.appSettings,
          dataRoot: contestantCtx.dataRoot,
          admissible,
          selection: chosenSelection
        })
      : undefined
  );

  /** Whether a constituency group is chosen first, a constituency of it is selected, and no election that admits the entity's type is held there or in a constituency it lies in. */
  const noElectionHeld = $derived(
    ready &&
      selectionComplete &&
      !!contestantCtx.appSettings.elections?.startFromConstituencyGroup &&
      !electionsHeldIn({
        elections: admissible,
        constituencies: constituenciesStoodFor({
          elections: admissible,
          constituencies: constituenciesOf(contestantCtx.dataRoot, chosenConstituencyIds)
        })
      }).length
  );

  const canSubmit = $derived(ready && selectionComplete && forward !== undefined);

  ////////////////////////////////////////////////////////////////////
  // Continuing
  ////////////////////////////////////////////////////////////////////

  /**
   * Go on to the step that follows for the constituencies selected, with the selection in the address. Nothing is written.
   */
  async function handleSubmit(): Promise<void> {
    if (!canSubmit || !forward) return;
    await goto(getRoute.current({ route: EDITOR_STEP_ROUTE[forward.step], ...selectionSearch(forward.selection) }));
  }
</script>

<MainContent
  title={t(`contestantApp.nominations.constituencies.title.${textType}`)}
  data-testid="contestant-nomination-constituencies">
  <p class="text-center">{t(`contestantApp.nominations.constituencies.ingress.${textType}`)}</p>
  <div role="status" data-testid="contestant-nomination-forwarded-message">
    {#if forwardedMessage}
      <ErrorMessage inline message={forwardedMessage} class="mt-md" />
    {/if}
  </div>

  {#if !ready}
    <Loading />
  {:else if toChoose.length}
    <!-- bind: keep — selectorArea is $state(); the disabled Continue moves focus into it -->
    <div bind:this={selectorArea} class="contents">
      {#if severalConstituencies}
        <MultiConstituencySelector
          elections={toChoose}
          {useSingleGroup}
          bind:selected={selectedMany}
          bind:selectionComplete
          data-testid="contestant-nomination-constituencies-list" />
      {:else}
        <ConstituencySelector
          elections={toChoose}
          {useSingleGroup}
          bind:selected
          bind:selectionComplete
          data-testid="contestant-nomination-constituencies-list" />
      {/if}
    </div>
    {#each kept as election (election.id)}
      <section class="mt-lg self-stretch" data-testid="contestant-nomination-constituencies-kept">
        <h3>{election.name}</h3>
        <p class="small-info mt-xs">{t('contestantApp.nominations.constituencies.severalKept')}</p>
      </section>
    {/each}
    {#if ready && !selectionComplete}
      <p
        class="small-info mt-sm text-center"
        id={SELECT_FIRST_ID}
        data-testid="contestant-nomination-constituencies-select-first">
        {t('contestantApp.nominations.constituencies.selectionRequired')}
      </p>
    {/if}
    {#if noElectionHeld}
      <p
        class="small-info mt-sm text-center"
        id={NO_ELECTION_ID}
        role="status"
        data-testid="contestant-nomination-constituencies-no-election">
        {t(`contestantApp.nominations.constituencies.noElection.${textType}`)}
      </p>
    {/if}
  {/if}

  {#snippet primaryActions()}
    <Button
      variant="main"
      icon="next"
      text={t('common.continue')}
      loading={!ready}
      disabled={!canSubmit}
      disabledReasonId={noElectionHeld ? NO_ELECTION_ID : ready && !selectionComplete ? SELECT_FIRST_ID : undefined}
      onDisabledPress={() =>
        selectorArea?.querySelector<HTMLElement>('select:not([disabled]), input:not([disabled])')?.focus()}
      onclick={handleSubmit}
      data-testid="contestant-nomination-constituencies-continue" />
    <Button
      text={t('common.cancel')}
      href={getRoute.current('ContestantAppNominations')}
      data-testid="contestant-nomination-cancel" />
  {/snippet}
</MainContent>
