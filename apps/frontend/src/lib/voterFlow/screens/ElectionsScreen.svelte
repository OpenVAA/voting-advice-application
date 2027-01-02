<!--@component

# Election selection page

Display an election selection input. An election the load finds without nominations is listed as unavailable and cannot be selected, and, when the few-nominations warning is shown on the picker, an election with few nominations in the voter's constituency carries a warning. Until an election is selected, Continue is disabled but stays in the Tab order: the sentence above it says that one must be selected and is its description, and a press of it moves focus to the first election.

See `routes/(voters)/elections/+page.ts` for possible redirects.

### Settings

- `elections.startFromConstituencyGroup`: If set, the elections shown for selection are dependent on the selected constituency. Also affects the route and its parameters onto which the Continue button directs to.
- `elections.fewNominationsWarning`: The warnings beside the elections, when it shows the warning on the picker.
- `results.sections`: Whether an unavailable election is said to have no candidates or no parties.
-->

<script lang="ts">
  import { MainContent } from '#layouts/main/index.ts';
  import { Button } from '#lib/components/button/index.ts';
  import { ElectionSelector } from '#lib/components/electionSelector/index.ts';
  import { HeroEmoji } from '#lib/components/heroEmoji/index.ts';
  import { getVoterContext } from '#lib/contexts/voter/index.ts';
  import { LinkedEntityNotice } from '#lib/dynamic-components/linkedEntity/index.ts';
  import { overrideLang } from '#lib/i18n/overrides.ts';
  import { listedElections, usesSingleConstituencyGroup } from '#lib/routes/index.ts';
  import { linkedEntityOfAddress } from '#lib/voterFlow/linkedEntity.ts';
  import { deferredTargetOf } from '#lib/voterFlow/selectionCookie.ts';
  import { goto } from '$app/navigation';
  import { page } from '$app/state';
  import type { Id } from '@openvaa/core';
  import type { PageData } from '../../../routes/(voters)/elections/$types';

  let { data }: { data: PageData } = $props();

  ////////////////////////////////////////////////////////////////////
  // Get contexts
  ////////////////////////////////////////////////////////////////////

  // Read selectedConstituencies + selectedElections via voterCtx.X (live $state) rather than as destructured snapshots, which never update. Genuinely stable members (getRoute, t) remain destructured.
  const voterCtx = getVoterContext();
  const { getRoute, t } = voterCtx;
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

  /** The elections listed as unavailable, because they have no nominations. */
  const disabledIds = $derived(data.unavailableElectionIds);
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
    for (const [id, types] of Object.entries(data.fewNominationTypesByElection)) {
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
  const deferredTarget = $derived(deferredTargetOf(page.url));
  /** A candidate or party that the deferred target names: the voter came by a link to it. */
  const linkedEntity = $derived(deferredTarget ? linkedEntityOfAddress(deferredTarget) : undefined);

  async function handleSubmit(): Promise<void> {
    if (!canSubmit) return;
    // Deferred-target handling: forward the `?next=` target parameter through to the constituency selector so the final selector step can resume the originally-requested route. No whitelist re-check here — the entry-point check in `(located)/+layout.ts` already filtered before this point.
    const next = page.url.searchParams.get('next');
    const nextForward: { next?: string } = next ? { next } : {};
    // The selection is kept for the visit, not written into the address. Picking the elections first forgets constituencies chosen for other elections.
    voterCtx.chooseSelection(
      constituencyFirst ? { electionId: selected } : { electionId: selected, constituencyId: [] }
    );
    await goto(getRoute.current({ route: constituencyFirst ? 'Questions' : 'Constituencies', ...nextForward }));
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

{#if linkedEntity && deferredTarget}
  <LinkedEntityNotice entity={linkedEntity} at="step" onChosen={() => goto(deferredTarget)} />
{/if}
