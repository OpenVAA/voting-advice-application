<!--@component

# Election selection page

Display an election selection input. Until an election is selected, Continue is disabled but stays in the Tab order: the sentence above it says that one must be selected and is its description, and a press of it moves focus to the first election.

See `+page.ts` for possible redirects.

### Settings

- `elections.startFromConstituencyGroup`: If set, the elections shown for selection are dependent on the selected constituency. Also affects the route and its parameters onto which the Continue button directs to.
-->

<script lang="ts">
  import { MainContent } from '#layouts/main/index.ts';
  import { Button } from '#lib/components/button/index.ts';
  import { ElectionSelector } from '#lib/components/electionSelector/index.ts';
  import { HeroEmoji } from '#lib/components/heroEmoji/index.ts';
  import { getVoterContext } from '#lib/contexts/voter/index.ts';
  import { usesSingleConstituencyGroup } from '#lib/routes/index.ts';
  import { goto } from '$app/navigation';
  import { page } from '$app/state';
  import type { Id } from '@openvaa/core';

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

  let selected: Array<Id> = $state([]);

  // While the constituency is selected first, only the elections held in the selected constituencies are shown.
  let elections = $derived(
    constituencyFirst
      ? voterCtx.dataRoot.getElectionsHeldIn(voterCtx.selectedConstituencies)
      : voterCtx.dataRoot.elections
  );

  $effect(() => {
    selected = (voterCtx.selectedElections.length ? voterCtx.selectedElections : elections).map((e) => e.id);
  });

  ////////////////////////////////////////////////////////////////////
  // Selecting elections and submitting
  ////////////////////////////////////////////////////////////////////

  let canSubmit = $derived(selected?.length > 0);
  /** The id of the sentence that says why Continue is disabled. */
  const CONTINUE_REASON_ID = 'voter-elections-continue-reason';
  /** The sentence that says why Continue is disabled, or nothing while it is not. */
  const continueReason = $derived(!canSubmit && elections.length ? t('elections.selectionRequired') : undefined);

  // The navigation is awaited, so that an error of it reaches the click handler and the handler does not return before the address has changed. The `Array.from` copy hands the route builder a plain array and not the `$state` proxy on `selected`.
  async function handleSubmit(): Promise<void> {
    if (!canSubmit) return;
    const electionId = Array.from(selected);
    // Deferred-target handling: forward the `?next=` target parameter through to the constituency selector so the final selector step can resume the originally-requested route. `next` is NOT a persistent search param (see params.ts PERSISTENT_SEARCH_PARAMS), so buildRoute drops it unless we pass it explicitly. No whitelist re-check here — the entry-point check in `(located)/+layout.ts` already filtered before this point.
    const next = page.url.searchParams.get('next');
    const nextForward: { next?: string } = next ? { next } : {};
    await goto(
      constituencyFirst
        ? getRoute.current({ route: 'Questions', electionId, ...nextForward })
        : // Reset any lingering electionIds which may have been left in the search param if a different constituency was seleced before
          getRoute.current({ route: 'Constituencies', electionId, constituencyId: undefined, ...nextForward })
    );
  }
</script>

<MainContent title={t('elections.title')}>
  {#snippet hero()}
    <figure role="presentation">
      <HeroEmoji emoji={t('dynamic.elections.heroEmoji')} />
    </figure>
  {/snippet}

  {#if elections.length}
    <p class="text-center">
      {elections.length === 1
        ? t('dynamic.elections.ingress.singleElection')
        : t('dynamic.elections.ingress.multipleElections')}
    </p>

    <ElectionSelector {elections} bind:selected data-testid="voter-elections-list" />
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
