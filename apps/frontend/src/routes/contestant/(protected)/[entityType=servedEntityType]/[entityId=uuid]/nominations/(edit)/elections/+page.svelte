<!--@component

# Contestant app nomination editor: the election step

Asks which elections the entity the user edits stands in. The address of this step is also the editor's entry: see `+page.ts` for the redirects that pass the step over.

- **What is listed**: the elections that admit the entity's type, in the order the application lists elections. While a constituency group is chosen first, only those of them held in the constituencies the address names.
- **What is checked on arrival**: the elections the address names; where it names none, the elections the entity is nominated in; and none for an entity with no nomination. An entity is never put into an election it did not choose.
- **Unchecking the election of a stored nomination** removes nothing: the nomination keeps its card on the details step, where the card says that it is about to be removed and can be kept.
- **Continue** is enabled once an election is checked. While none is, a sentence under the group says that one must be selected, and the button is described by it. Continue leads to the constituency step, or to the details step when nothing is left to choose there, and passes the chosen elections on in the address. An election in which the entity holds several nominations has no constituency to choose.
- **Cancel** leads to the nominations view.
- **While the elections are not on the page**, which is the case in the server-rendered markup, a loading indicator stands in the list's place and Continue is in its loading form. No shorter list and no sentence is shown meanwhile, so a list that is shown is one a user can operate.

Nothing is written on this step. When a save on the details step was not stored and reading the page's data again forwarded the user here, a message under the ingress says once that the nominations have changed.

Everything that differs between entity types is a text whose key the page builds from the selected entity's type.

### Settings

- `elections.startFromConstituencyGroup`: Whether the constituency is chosen before the election. The elections listed are then those held in the chosen constituencies, and Continue leads to the details step.

### Accessibility

- The message of a forwarded save is in a status region (`role="status"`), which is always rendered so that the message is announced.
- The checkboxes are a group named by the page's title, and each checkbox is named by its election.
- The sentence under the group is the description of Continue while Continue is disabled.
-->

<script lang="ts">
  import { onMount } from 'svelte';
  import { MainContent } from '#layouts/main/index.ts';
  import { Button } from '#lib/components/button/index.ts';
  import { ElectionSelector } from '#lib/components/electionSelector/index.ts';
  import { ErrorMessage } from '#lib/components/errorMessage/index.ts';
  import { Loading } from '#lib/components/loading/index.ts';
  import {
    admissibleElectionsOf,
    forwardedOutcome,
    NOMINATION_REFUSAL_MESSAGE
  } from '#lib/contestant/nominations/index.ts';
  import { servedEntityTypeOf } from '#lib/contestant/utils/entityDescriptor.ts';
  import { getContestantContext } from '#lib/contexts/contestant/index.ts';
  import { usesSingleConstituencyGroup } from '#lib/routes/index.ts';
  import { goto } from '$app/navigation';
  import {
    afterElections,
    constituenciesOf,
    EDITOR_STEP_ROUTE,
    managedNominationsOf,
    selectionSearch
  } from '../stepSelection';
  import type { Id } from '@openvaa/core';
  import type { PageData } from './$types';

  let { data }: { data: PageData } = $props();

  ////////////////////////////////////////////////////////////////////
  // Get contexts
  ////////////////////////////////////////////////////////////////////

  // appSettings, dataRoot, nominations and selectedEntity are reactive accessors: read via contestantCtx.X inside the tracking scope, never destructured, and dataRoot never through an alias.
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
  // The elections
  ////////////////////////////////////////////////////////////////////

  /** The id of the sentence that describes Continue while no election is checked. */
  const HINT_ID = 'contestant-nomination-elections-hint';

  /** The type whose texts the page shows: each text that differs by type alone has a key ending in it. */
  const textType = $derived(servedEntityTypeOf(contestantCtx.selectedEntity?.type));

  /** Whether the elections are on the page. They are not in the server-rendered markup. */
  const ready = $derived(contestantCtx.dataRoot.elections.length > 0);

  /** The elections that admit the entity's type, in the order the application lists elections. */
  const admissible = $derived.by(() => {
    const entityType = contestantCtx.selectedEntity?.type;
    return entityType ? admissibleElectionsOf(contestantCtx.dataRoot.elections, entityType) : [];
  });

  /** The elections listed: while a constituency group is chosen first, those held in the constituencies the address names. */
  const elections = $derived(
    usesSingleConstituencyGroup({
      appSettings: contestantCtx.appSettings,
      constituencyGroups: contestantCtx.dataRoot.constituencyGroups
    })
      ? contestantCtx.dataRoot.getElectionsHeldIn(
          constituenciesOf(contestantCtx.dataRoot, data.nominationSelection.constituencyIds),
          admissible
        )
      : admissible
  );

  /** The ids of the checked elections, as the checkboxes hold them. */
  let selected = $state<Array<Id>>(electionsOfAddress());
  /** The element around the election list, in which the disabled Continue looks for the first control to focus. */
  let electionList = $state<HTMLElement>();

  /** The checked elections that are listed, in the order of the list. */
  const chosen = $derived(
    elections.filter((election) => selected.includes(election.id)).map((election) => election.id)
  );

  const canSubmit = $derived(ready && chosen.length > 0);

  /**
   * The elections checked on arrival: those the step's load answers for its address and the entity's nominations.
   */
  function electionsOfAddress(): Array<Id> {
    return [...data.nominationSelection.electionIds];
  }

  ////////////////////////////////////////////////////////////////////
  // Continuing
  ////////////////////////////////////////////////////////////////////

  /**
   * Go on to the step that follows for the elections chosen, with the selection in the address. Nothing is written.
   */
  async function handleSubmit(): Promise<void> {
    if (!canSubmit) return;
    const forward = afterElections({
      appSettings: contestantCtx.appSettings,
      dataRoot: contestantCtx.dataRoot,
      admissible,
      nominations: managedNominationsOf(contestantCtx.nominations, data.nominationScope),
      selection: { ...data.nominationSelection, electionIds: chosen },
      severalConstituencies: !!data.nominationScope?.severalConstituencies
    });
    await goto(getRoute.current({ route: EDITOR_STEP_ROUTE[forward.step], ...selectionSearch(forward.selection) }));
  }
</script>

<MainContent
  title={t(`contestantApp.nominations.elections.title.${textType}`)}
  data-testid="contestant-nomination-elections">
  <p class="text-center">{t(`contestantApp.nominations.elections.ingress.${textType}`)}</p>
  <div role="status" data-testid="contestant-nomination-forwarded-message">
    {#if forwardedMessage}
      <ErrorMessage inline message={forwardedMessage} class="mt-md" />
    {/if}
  </div>

  {#if ready}
    <!-- bind: keep — electionList is $state(); the disabled Continue moves focus into it -->
    <div bind:this={electionList} class="contents">
      <ElectionSelector
        {elections}
        bind:selected
        role="group"
        aria-label={t(`contestantApp.nominations.elections.title.${textType}`)}
        data-testid="contestant-nomination-elections-list" />
    </div>
    {#if !chosen.length}
      <p class="small-info mt-sm text-center" id={HINT_ID} data-testid="contestant-nomination-elections-hint">
        {t('contestantApp.nominations.elections.noneSelected')}
      </p>
    {/if}
  {:else}
    <Loading />
  {/if}

  {#snippet primaryActions()}
    <Button
      variant="main"
      icon="next"
      text={t('common.continue')}
      loading={!ready}
      disabled={!canSubmit}
      disabledReasonId={ready && !chosen.length ? HINT_ID : undefined}
      onDisabledPress={() => electionList?.querySelector<HTMLElement>('input:not([disabled])')?.focus()}
      onclick={handleSubmit}
      data-testid="contestant-nomination-elections-continue" />
    <Button
      text={t('common.cancel')}
      href={getRoute.current('ContestantAppNominations')}
      data-testid="contestant-nomination-cancel" />
  {/snippet}
</MainContent>
