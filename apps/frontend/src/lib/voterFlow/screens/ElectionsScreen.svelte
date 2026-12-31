<!--@component

# Election selection screen

Display an election selection input. An election without nominations is listed as unavailable and cannot be selected, and, when the few-nominations warning is shown on the picker, an election with few nominations in the voter's constituency carries a warning. Until an election is selected, Continue is disabled but stays in the Tab order: the sentence above it says that one must be selected and is its description, and a press of it moves focus to the first election.

Shown for its own address and in place of a view that needs the election chosen. The view controller decides when, and where Continue leads.

### Settings

- `elections.startFromConstituencyGroup`: If set, the elections shown for selection are dependent on the selected constituency. 
- `elections.fewNominationsWarning`: The warnings beside the elections, when it shows the warning on the picker.
- `results.sections`: Whether an unavailable election is said to have no candidates or no parties.
-->

<script lang="ts">
  import { fewNominationsWarningOn } from '@openvaa/app-shared';
  import { onMount } from 'svelte';
  import { MainContent } from '#layouts/main/index.ts';
  import { Button } from '#lib/components/button/index.ts';
  import { ElectionSelector } from '#lib/components/electionSelector/index.ts';
  import { HeroEmoji } from '#lib/components/heroEmoji/index.ts';
  import { getVoterContext } from '#lib/contexts/voter/index.ts';
  import { overrideLang } from '#lib/i18n/overrides.ts';
  import {
    electionsOnOfferByNominations,
    fewNominationTypesOf,
    listedElections,
    usesSingleConstituencyGroup
  } from '#lib/routes/index.ts';
  import { getVoterFlow } from '../voterFlow.svelte';
  import type { FewNominationsEntityType } from '@openvaa/app-shared';
  import type { Id } from '@openvaa/core';
  import type { NominationCount } from '#lib/api/base/dataTypes.ts';

  ////////////////////////////////////////////////////////////////////
  // Get contexts
  ////////////////////////////////////////////////////////////////////

  // Read selectedConstituencies + selectedElections via voterCtx.X (live $state) rather than as destructured snapshots, which never update. Genuinely stable members (getRoute, t) remain destructured.
  const voterCtx = getVoterContext();
  const { t } = voterCtx;
  const flow = getVoterFlow();
  // appSettings/dataRoot are reactive accessors — read via voterCtx.X, never destructure.
  const appSettings = $derived(voterCtx.appSettings);
  // Whether the constituency is selected before the elections: `startFromConstituencyGroup` names a group the data root holds.
  const constituencyFirst = $derived(
    !!usesSingleConstituencyGroup({ appSettings, constituencyGroups: voterCtx.dataRoot.constituencyGroups })
  );

  ////////////////////////////////////////////////////////////////////
  // Initialize elections and possible implied constituencies
  ////////////////////////////////////////////////////////////////////

  // While the constituency is selected first, only the elections held in the selected constituencies are shown.
  let elections = $derived(
    listedElections({ appSettings, dataRoot: voterCtx.dataRoot, constituencies: voterCtx.selectedConstituencies })
  );

  let counts = $state.raw<Array<NominationCount>>();
  onMount(async () => {
    counts = await flow.nominationCounts();
  });

  /** The elections on offer: those with nominations, or all of them while the counts are not read. */
  const offered = $derived(
    electionsOnOfferByNominations({
      counts,
      constituencies: voterCtx.selectedConstituencies,
      entityTypes: appSettings.results.sections,
      elections: voterCtx.dataRoot.elections
    })
  );
  /** The elections listed as unavailable, because they have no nominations. */
  const disabledIds = $derived(voterCtx.dataRoot.elections.filter((e) => !offered.includes(e)).map((e) => e.id));
  /** The entity types each election on offer has few nominations of in the constituency chosen for it. */
  const fewNominationTypes = $derived.by(() => {
    const out: Record<Id, Array<FewNominationsEntityType>> = {};
    const setting = appSettings.elections.fewNominationsWarning;
    if (!counts || !fewNominationsWarningOn({ setting, place: 'picker' })) return out;
    for (const election of offered) {
      const constituency = election.resolveConstituency(voterCtx.selectedConstituencies);
      if (!constituency) continue;
      const types = fewNominationTypesOf({
        counts,
        election,
        constituency,
        setting,
        entityTypes: appSettings.results.sections
      });
      if (types.length) out[election.id] = types;
    }
    return out;
  });
  /** The listed elections that can be selected. */
  const selectable = $derived(elections.filter((e) => !disabledIds.includes(e.id)));

  // The elections chosen earlier, or saved with the voter's answers, stay selected, less any that cannot be selected; with none of them left, every selectable election is.
  let selected = $derived.by<Array<Id>>(() => {
    const earlier = voterCtx.selectedElections.length
      ? voterCtx.selectedElections
      : (voterCtx.savedSelection?.elections ?? []);
    const chosen = earlier.map((e) => e.id).filter((id) => selectable.some((e) => e.id === id));
    return chosen.length ? chosen : selectable.map((e) => e.id);
  });

  /** The unavailable note of each unavailable election and the few-nominations warnings of each election. */
  const optionNotes = $derived.by(() => {
    const unavailable = t(
      appSettings.results.sections.includes('candidate')
        ? 'elections.noNominations.candidate'
        : 'elections.noNominations.organization'
    );
    const notes: { [electionId: Id]: { unavailable?: string; warnings?: Array<string> } } = {};
    for (const id of disabledIds) notes[id] = { unavailable };
    for (const [id, types] of Object.entries(fewNominationTypes)) {
      notes[id] = { ...notes[id], warnings: types.map((type) => t(`elections.fewNominations.${type}`)) };
    }
    return notes;
  });

  ////////////////////////////////////////////////////////////////////
  // Selecting elections and submitting
  ////////////////////////////////////////////////////////////////////

  let canSubmit = $derived(selected?.length > 0);
  /** The id of the sentence that says why Continue is disabled. */
  const CONTINUE_REASON_ID = 'voter-elections-continue-reason';
  /** The sentence that says why Continue is disabled, or nothing while it is not. */
  const continueReason = $derived(!canSubmit && elections.length ? t('elections.selectionRequired') : undefined);

  // The navigation is awaited, so that an error of it reaches the click handler and the handler does not return before the address has changed.
  async function handleSubmit(): Promise<void> {
    if (!canSubmit) return;
    // Chosen first, the elections replace the constituencies of an earlier choice.
    await flow.commands.chooseSelection(
      constituencyFirst ? { electionId: selected } : { electionId: selected, constituencyId: null }
    );
  }

  const ingress = $derived(
    elections.length === 1
      ? 'dynamic.elections.ingress.singleElection'
      : selectable.length === 1
        ? 'dynamic.elections.ingress.singleSelectable'
        : 'dynamic.elections.ingress.multipleElections'
  );
</script>

<MainContent title={t('elections.title')}>
  {#snippet hero()}
    <figure role="presentation">
      <HeroEmoji emoji={t('dynamic.elections.heroEmoji')} />
    </figure>
  {/snippet}

  {#if elections.length}
    <p class="text-center" lang={overrideLang(ingress)}>{t(ingress)}</p>

    <ElectionSelector {elections} bind:selected {optionNotes} data-testid="voter-elections-list" />
  {/if}

  {#snippet primaryActions()}
    {#if elections.length}
      <!-- Always rendered, so that the reason put into it is announced. -->
      <p
        id={CONTINUE_REASON_ID}
        role="status"
        class={continueReason ? 'mb-md text-center' : undefined}
        data-testid={CONTINUE_REASON_ID}>
        {continueReason ?? ''}
      </p>
    {/if}
    <Button
      onclick={handleSubmit}
      disabled={!canSubmit}
      disabledReasonId={continueReason ? CONTINUE_REASON_ID : undefined}
      onDisabledPress={() =>
        document.querySelector<HTMLInputElement>('[data-testid="voter-elections-list"] input:not([disabled])')?.focus()}
      variant="main"
      icon="next"
      text={t('common.continue')}
      data-testid="voter-elections-continue" />
  {/snippet}
</MainContent>
