<!--@component

# Constituency selection page

Display constituency selection inputs. While Continue is disabled it stays in the Tab order: the sentence above it says why — a constituency is still to be selected, or the one selected is one in which no election is held — and is its description, and a press of it moves focus to the first selection.

See `+page.ts` for possible redirects.

### Settings

- `elections.startFromConstituencyGroup`: If set, only this `ConstituencyGroup` will be displayed for selection. Also affects the route onto which the Continue button directs to. With several elections, Continue is disabled for a selected `Constituency` that implies none for any of them: one in which none of them is held, nor in a `Constituency` it lies in.
- `elections.fewNominationsWarning`: When it is shown on the picker, a status region below the selector, rendered before any choice, holds one warning per election and entity type with few confirmed nominations in the `Constituency` chosen for that election.
-->

<script lang="ts">
  import { fewNominationsWarningOn } from '@openvaa/app-shared';
  import qs from 'qs';
  import { MainContent } from '#layouts/main/index.ts';
  import { Button } from '#lib/components/button/index.ts';
  import { ConstituencySelector } from '#lib/components/constituencySelector/index.ts';
  import { HeroEmoji } from '#lib/components/heroEmoji/index.ts';
  import { Warning } from '#lib/components/warning/index.ts';
  import { getVoterContext } from '#lib/contexts/voter/index.ts';
  import { overrideLang } from '#lib/i18n/overrides.ts';
  import { filterPersistent } from '#lib/routes/filterPersistent.ts';
  import { fewNominationTypesOf, isVoterAppPath, parseParams, usesSingleConstituencyGroup } from '#lib/routes/index.ts';
  import { goto } from '$app/navigation';
  import { page } from '$app/state';
  import type { FewNominationsEntityType } from '@openvaa/app-shared';
  import type { Id } from '@openvaa/core';
  import type { Constituency, Election } from '@openvaa/data';
  import type { TranslationKey } from '#types/index.ts';
  import type { PageData } from './$types';

  let { data }: { data: PageData } = $props();

  ////////////////////////////////////////////////////////////////////
  // Get contexts
  ////////////////////////////////////////////////////////////////////

  // Read selectedConstituencies + selectedElections via voterCtx.X (live $state) rather than as destructured snapshots: destructuring captures an empty `selectedElections` on a cold deeplink and never updates.
  const voterCtx = getVoterContext();
  const { getRoute, t } = voterCtx;
  // appSettings/dataRoot are reactive accessors — read via voterCtx.X, never destructure.
  const appSettings = $derived(voterCtx.appSettings);
  // dataRoot is identity-stable (#version-bridge): NEVER bind it to an intermediate $derived alias and read through the alias — the alias yields the same DataRoot ref on each #version bump, so Svelte 5 skips downstream notification and the cold/direct-URL snapshot stays empty. Read `voterCtx.dataRoot.<prop>` directly inside each consuming tracking scope. See CLAUDE.md "Context Destructuring Rule" and the stable-reference alias anti-pattern.

  ////////////////////////////////////////////////////////////////////
  // Set initial values
  ////////////////////////////////////////////////////////////////////

  /** The selected `constituencyIds` per election */
  let selected = $state<{ [electionId: Id]: Id }>({});

  // `useSingleGroup` must be `$derived`, and its lookup must not throw: the constituency data may not be provided yet when this is first read, and a throw in a `$derived` surfaces as a page error.
  const useSingleGroup = $derived(
    usesSingleConstituencyGroup({ appSettings, constituencyGroups: voterCtx.dataRoot.constituencyGroups })
  );

  let elections = $derived(useSingleGroup ? voterCtx.dataRoot.elections : voterCtx.selectedElections);

  // Pre-fill `selected` from the voter context's current constituency choices (e.g., on back-navigation from /questions), or from those saved with the voter's answers. Several of them may be applicable to one election: two elections may share a constituency group for which a different member was selected for each, and a constituency may be selected together with its parent. `Election.getMostSpecificConstituency` picks one of them per election and does not throw for such a selection.
  $effect(() => {
    const chosen = voterCtx.selectedConstituencies.length
      ? voterCtx.selectedConstituencies
      : voterCtx.savedSelection?.constituencies;
    if (!chosen?.length) return;
    for (const election of elections) {
      const best = election.getMostSpecificConstituency(chosen);
      if (best) selected[election.id] = best.id;
    }
  });

  ////////////////////////////////////////////////////////////////////
  // Selecting constituencies and submitting
  ////////////////////////////////////////////////////////////////////

  /** Bound to `ConstituencySelector` */
  let selectionComplete = $state(false);

  // Dedupe: when two elections share a constituency group and the selector linked their picks (ConstituencySelector cross-section propagation), `selected` carries the same id under multiple election keys. The URL contract is a set, not a per-election map, so collapse.
  const constituencyId = $derived(Array.from(new Set(Object.values(selected).filter((id) => id))));

  // A constituency of the group chosen first in which none of the elections is held completes the selection but implies no constituency for any election, so there is nothing to continue with.
  let canSubmit = $derived(selectionComplete && constituencyId.length > 0);
  /** The id of the sentence that says why Continue is disabled. */
  const CONTINUE_REASON_ID = 'voter-constituencies-continue-reason';
  /** The sentence that says why Continue is disabled, or nothing while it is not or there is nothing to select. */
  const continueReason = $derived.by((): string | undefined => {
    if (!elections.length) return undefined;
    let key: TranslationKey | undefined;
    if (!selectionComplete) key = 'constituencies.selectionRequired';
    else if (constituencyId.length === 0) key = 'constituencies.noElectionHeld';
    return key && t(key);
  });

  ////////////////////////////////////////////////////////////////////
  // Few-nominations warning
  ////////////////////////////////////////////////////////////////////

  /** Whether the few-nominations warning is shown on this page at all; its status region is rendered only then. */
  const warnOnPicker = $derived(
    fewNominationsWarningOn({ setting: appSettings.elections.fewNominationsWarning, place: 'picker' })
  );

  /** One warning per election, in the order of `elections`, and entity type with few nominations in the constituency chosen for the election. */
  const fewNominationsWarnings = $derived.by(() => {
    const warnings: Array<{ election: Election; constituency: Constituency; entityType: FewNominationsEntityType }> =
      [];
    const counts = data.nominationCounts;
    if (!warnOnPicker || !counts) return warnings;
    for (const election of elections) {
      const constituency = voterCtx.dataRoot.constituencies.find((c) => c.id === selected[election.id]);
      if (!constituency) continue;
      const types = fewNominationTypesOf({
        counts,
        election,
        constituency,
        setting: appSettings.elections.fewNominationsWarning,
        entityTypes: appSettings.results.sections
      });
      for (const entityType of types) warnings.push({ election, constituency, entityType });
    }
    return warnings;
  });

  async function handleSubmit(): Promise<void> {
    if (!canSubmit) return;
    // Deferred-target handling: if a `?next=` target is set, decode it, re-validate it against the Voter App path allowlist and navigate to it. The `(located)/+layout.ts` entry point already filtered it, but a fresh load of `/constituencies?next=...` bypasses that gate, so this layer re-validates before calling goto() to prevent an open redirect.
    const next = page.url.searchParams.get('next');
    if (next) {
      const decoded = decodeURIComponent(next);
      if (isVoterAppPath(decoded)) {
        // The persistent search params of this page's address, the elections among them, and the constituencies just picked are appended to the deferred target. The target's own address carries neither, and the address is the only place the selection is kept: this page writes nothing back to the voter context, so `(located)/+layout.ts` would find no election and send the voter to the election selection again. The query params the deferred target already carries, such as `entityType`, are kept.
        const target = new URL(decoded, page.url.origin);
        const persistent = filterPersistent(parseParams({ url: page.url }));
        const targetParams = qs.parse(target.search.replace(/^\?/g, ''));
        const merged = qs.stringify({ ...persistent, ...targetParams, constituencyId }, { encodeValuesOnly: true });
        await goto(`${target.pathname}${merged ? `?${merged}` : ''}`);
        return;
      }
      // Fall through to default navigation when whitelist rejects the value.
    }
    await goto(
      useSingleGroup
        ? // Reset any lingering electionIds which may have been left in the search param if a different constituency was seleced before
          getRoute.current({ route: 'Elections', constituencyId, electionId: undefined })
        : getRoute.current({ route: 'Questions', constituencyId })
    );
  }

  const ingress = $derived(
    useSingleGroup
      ? 'dynamic.constituencies.ingress.singleGroup'
      : elections.length > 1
        ? 'dynamic.constituencies.ingress.multipleElections'
        : 'dynamic.constituencies.ingress.singleElection'
  );
</script>

<MainContent title={t('constituencies.title')}>
  {#snippet hero()}
    <figure role="presentation">
      <HeroEmoji emoji={t('dynamic.constituencies.heroEmoji')} />
    </figure>
  {/snippet}

  {#if elections.length}
    <p class="text-center" lang={overrideLang(ingress)}>{t(ingress)}</p>

    <ConstituencySelector
      {elections}
      {useSingleGroup}
      bind:selected
      bind:selectionComplete
      data-testid="voter-constituencies-list" />

    {#if warnOnPicker}
      <!-- Always rendered while the warning is on, so that the lines put into it after a choice are announced. -->
      <div role="status" class="mt-lg gap-sm grid" data-testid="voter-constituencies-few-nominations">
        {#each fewNominationsWarnings as { election, constituency, entityType } (`${election.id}-${entityType}`)}
          <Warning data-testid="voter-constituencies-few-nominations-warning">
            {t(`constituencies.fewNominations.${entityType}`, {
              election: election.name,
              constituency: constituency.name
            })}
          </Warning>
        {/each}
      </div>
    {/if}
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
        document
          .querySelector<HTMLElement>('[data-testid="voter-constituencies-list"] :is(select, input):not([disabled])')
          ?.focus()}
      variant="main"
      icon="next"
      text={t('common.continue')}
      data-testid="voter-constituencies-continue" />
  {/snippet}
</MainContent>
