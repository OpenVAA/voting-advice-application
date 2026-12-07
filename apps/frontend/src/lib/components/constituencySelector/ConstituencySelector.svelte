<!--
@component Display constituency selection inputs for elections.

If any of the `ConstituencyGroup`s for the `Election`s are shared, only a single selector will be shown for them. Also, if any `ConstituencyGroup`s are completely subsumed by another, only the selector for the child group will be shown and the selected parent will be implied. With `combineElections` set to `false`, each `Election` has a selector of its own instead, and a selection in one never changes another.

### Properties

- `elections`: The `Election`s for which to show the `Constituency`s.
- `combineElections`: If `false`, each `Election` has a section of its own, headed by its name when there are several, also where two `Election`s share a `ConstituencyGroup` or one's group is implied by another's, and what is selected for one `Election` is never selected for another. Not read with `useSingleGroup`. Default: `true`
- `disableSorting`: If `true`, the `Constituency`s are not ordered alphabetically. Default: `false`
- `onShadedBg`: Set to `true` if using the component on a dark (`base-300`) background. Default: `false`
- `selected`: Bindable value for the `Id`s of the selected `Constituency`s organized by `Election`.
- `useSingleGroup`: If specified, only this group is offered for selection. With several `Election`s the `Constituency` of each is implied from the one picked; with a single `Election` the picked `Constituency` is passed on as it is, whether or not that election is held in it. Only meaningful when there are multiple `Election`s whose `ConstituencyGroup` hierarchies overlap only partially. To be used when the `elections.startFromConstituencyGroup` setting is set.
- `selectionComplete`: A utility bindable value which is `true` when a selection has been made for each `Election` or for the single group if `useSingleGroup` is set.
- `onChange`: Callback triggered when the selection changes.
- Any valid attributes of a `<div>` element

### Usage

```tsx
<ConstituencySelector
  elections={ctx.dataRoot.elections}
  bind:selected
  bind:selectionComplete
  onChange={(sel) => console.info('Selected', sel)} />
```
-->

<script lang="ts">
  import { isObjectType, OBJECT_TYPE } from '@openvaa/data';
  import { error } from '@sveltejs/kit';
  import { untrack } from 'svelte';
  import { getComponentContext } from '#lib/contexts/component/index.ts';
  import { concatClass } from '#lib/utils/components.ts';
  import { SingleGroupConstituencySelector } from '.';
  import type { Id } from '@openvaa/core';
  import type { Constituency, ConstituencyGroup, Election } from '@openvaa/data';
  import type { ConstituencySelectorProps } from './ConstituencySelector.type';

  let {
    elections,
    combineElections = true,
    disableSorting,
    onShadedBg,
    selected = $bindable({}),
    useSingleGroup,
    selectionComplete = $bindable(false),
    onChange,
    ...restProps
  }: ConstituencySelectorProps = $props();

  // Hard error guard — must run synchronously at mount.
  // svelte-ignore state_referenced_locally
  if (!elections.length) error(500, 'No elections provided');

  ////////////////////////////////////////////////////////////////////
  // Get contexts
  ////////////////////////////////////////////////////////////////////

  const { t } = getComponentContext();

  ////////////////////////////////////////////////////////////////////
  // Build sections with possible combined elections
  ////////////////////////////////////////////////////////////////////

  /**
   * The possibly combined elections in a standard format for displaying.
   */
  let sections: Array<{
    applicableElections: Array<Election>;
    groups: Array<ConstituencyGroup>;
    selectedId: Id;
  }> = $state([]);

  $effect(() => {
    update();
    // eslint-disable-next-line @typescript-eslint/no-unused-expressions
    elections;
    // eslint-disable-next-line @typescript-eslint/no-unused-expressions
    useSingleGroup;
    // eslint-disable-next-line @typescript-eslint/no-unused-expressions
    combineElections;
  });

  /**
   * Wrap in function to prevent excessive reactive updates.
   */
  function update(): void {
    // If useSingleGroup is set, we combine all elections into one section
    if (useSingleGroup) {
      // Try to find a pre-existing selection, which is a bit tricky. A constituency that implies none of the elections leaves no trace in `selected`, so the picker's own choice is kept when `selected` holds none of the group.
      const applicableIds = useSingleGroup.constituencies.map((c) => c.id);
      const ownId = untrack(() => sections[0]?.selectedId);
      const selectedId =
        Object.values(selected).find((id) => applicableIds.includes(id)) ??
        (ownId && applicableIds.includes(ownId) ? ownId : undefined);
      sections = [
        {
          applicableElections: elections,
          groups: [useSingleGroup],
          selectedId: selectedId ?? ''
        }
      ];
    } else {
      // Build sections with applicable elections and constituency groups Pre-select the selected constituencies for each section
      const root = elections[0].root;
      const allMaybeCombined = combineElections ? root.getCombinedElections(elections) : elections;

      sections = allMaybeCombined.flatMap((el) => {
        if (isObjectType(el, OBJECT_TYPE.Election)) {
          return {
            applicableElections: [el],
            groups: el.constituencyGroups,
            selectedId: selected?.[el.id] ?? ''
          };
        } else {
          const { elections, constituencyGroup } = el;
          if (elections?.length && constituencyGroup) {
            // If a constituency in this combined item is to be selected, it has to be one in the last, i.e., child election
            const childElection = elections[elections.length - 1];
            return {
              applicableElections: elections,
              groups: [constituencyGroup],
              selectedId: selected?.[childElection.id] ?? ''
            };
          }
          return [];
        }
      });
    }
  }

  ////////////////////////////////////////////////////////////////////
  // Selecting constituencies
  ////////////////////////////////////////////////////////////////////

  // The selection is complete when all sections have a constituency selected.
  $effect(() => {
    selectionComplete = sections.every((s) => s.selectedId);
  });

  function handleChange(changedIndex: number): void {
    if (combineElections) propagateSharedGroup(changedIndex);
    processSectionSelected();
    onChange?.({
      selected: selected ?? {},
      selectionComplete: !!selectionComplete
    });
  }

  /**
   * Cross-section linking: when section `changedIndex` was just updated to a non-empty selectedId, find OTHER sections whose `groups` include the picked constituency's group and propagate the same constituency id to them. This binds the choice for elections that share a constituency group — e.g., when Election A's Municipalities group is the same object reference as Election B's Municipalities group, picking a municipality in either selector updates BOTH elections to that municipality. Without this, the user could choose conflicting constituencies for elections that resolve to the same group, leading to a downstream `getApplicableConstituency` multi-match error.
   *
   * The picked constituency's group is determined by membership: among the groups rendered in this section, find the one that contains the selected constituency. Other sections are matched by `group.id` equality (works for both same-object references and same-id from different dataRoot instances).
   *
   * Empty selections do NOT propagate (clearing one section does not clear its linked siblings — the asymmetry keeps the model conservative).
   *
   * KNOWN EDGE CASE — non-shared-group "stickiness" eraser:
   *   Suppose Election 1 has groups [A, B] and Election 2 has only group [A] (A is shared, B is E1-exclusive). The following sequence is permitted today but produces a subtly counterintuitive outcome:
   *     1. User picks some constituency from group A for Election 2.
   *        → propagation also sets Election 1's selection to the same value in A (because E1 has group A too).
   *     2. User then picks a constituency from group B for Election 1.
   *        → no propagation (E2 has no group B), so E1's selection moves to a B-member while E2 keeps its A-member. So far, fine.
   *     3. User picks ANOTHER constituency from group A for Election 2.
   *        → propagation fires again and overwrites Election 1's B-pick back to the new A-pick, even though the user thought their E1 choice in B was "locked in".
   *   In other words, any further interaction with the shared-group selector in E2 will silently clobber an E1 choice the user made in a non-shared group. This is an edge case (requires two groups, one shared, one not, plus interleaved selections) and is deferred until it shows up in real use. If/when this needs to be fixed, the right approach is probably to model "the last-touched group wins per election" rather than "any pick in a shared group overwrites all linked sections".
   */
  function propagateSharedGroup(changedIndex: number): void {
    const changed = sections[changedIndex];
    if (!changed?.selectedId) return;
    const root = elections[0].root;
    const constituency = root.getConstituency(changed.selectedId);
    const pickedGroup = changed.groups.find((g) => g.constituencies.some((c) => c.id === constituency.id));
    if (!pickedGroup) return;
    for (let j = 0; j < sections.length; j++) {
      if (j === changedIndex) continue;
      const other = sections[j];
      const sharesGroup = other.groups.some((g) => g.id === pickedGroup.id);
      if (sharesGroup && other.selectedId !== constituency.id) {
        other.selectedId = constituency.id;
      }
    }
  }

  /**
   * Sync `selected` with `sectionSelected`, using implied `Constituency`s if applicable.
   */
  function processSectionSelected(): void {
    for (let i = 0; i < sections.length; i++) {
      const { applicableElections, groups, selectedId } = sections[i];
      // If there is a selection, set it and those possibly implied by it
      if (selectedId) {
        // For multiple elections, we need to imply the constituency for each election. Note that getImpliedConstituency returns the constituency itself if it is applicable
        if (applicableElections.length > 1) {
          const constituency = groups[0].root.getConstituency(selectedId);
          for (const election of applicableElections) {
            const impliedId = election.getImpliedConstituency(constituency)?.id;
            selected[election.id] = impliedId ?? '';
          }
        } else {
          selected[applicableElections[0].id] = selectedId;
        }
        // No selection, reset all related elections
      } else {
        applicableElections.forEach((e) => (selected[e.id] = ''));
      }
    }
  }

  /**
   * Utility for getting a constituency by id
   */
  function getConstituency(id: Id): Constituency {
    return elections[0].root.getConstituency(id);
  }
</script>

{#if sections.length}
  <div data-testid="constituency-selector" {...concatClass(restProps, 'mb-md grid gap-lg self-stretch')}>
    {#each sections as { applicableElections, groups }, sectionIndex}
      <div class="mt-md gap-md grid">
        <!-- Show an number in front of heading if multiple selections need be made -->
        {#if sections.length > 1}
          <h3 class="relative pl-[2rem]">
            <span class="circled" class:circled-on-shaded={onShadedBg}>{sectionIndex + 1}</span>
            {applicableElections
              .toReversed()
              .map((e) => e.name)
              .join(t('common.multipleAnswerSeparator'))}
          </h3>
        {/if}

        {#if groups.length > 1}
          <!-- Use a special list layout if the election has multiple constituency groups -->
          <div>
            <p class="text-secondary">
              {t('constituencies.multipleGroupsInfo')}
            </p>
            {#each groups as group, groupIndex}
              <div class="mb-lg gap-sm grid">
                {#if group.name}
                  <h4>{group.name}</h4>
                {/if}
                {#if group.info}
                  <p class="m-0">{group.info}</p>
                {/if}
                <!-- bind: keep — Pattern 1 ($state target for bind:selected; sections is $state([])) -->
                <SingleGroupConstituencySelector
                  {group}
                  {disableSorting}
                  {onShadedBg}
                  bind:selected={sections[sectionIndex].selectedId}
                  onChange={() => handleChange(sectionIndex)} />
              </div>
              {#if groupIndex < groups.length - 1}
                <div class="divider">{t('common.or')}</div>
              {/if}
            {/each}
          </div>
        {:else}
          {@const group = groups[0]}
          <!-- Use a simple ayout if there is only one constituency group -->

          <!-- bind: keep — Pattern 1 ($state target for bind:selected; sections is $state([])) -->
          <SingleGroupConstituencySelector
            {group}
            {disableSorting}
            {onShadedBg}
            bind:selected={sections[sectionIndex].selectedId}
            onChange={() => handleChange(sectionIndex)} />

          <!--
            If there are multiple applicable elections, show the implied constituency for each — but ONLY once a constituency has actually been selected. Rendering a dimmed em-dash placeholder pre-selection composited `text-secondary` down to 1.52:1 light / 1.46:1 dark, failing WCAG 2.1 AA colour contrast; opacity is a steady state, so no scan-timing settle can clear it. Gating the block on selection removes the element from the a11y tree while it has no content. Accepted cost: the "preview of what will be filled in" affordance and its fade are gone.
          -->

          {#if applicableElections.length > 1 && sections[sectionIndex].selectedId}
            <div class="mt-xs gap-x-md gap-y-sm grid w-full max-w-md grid-cols-2 items-center place-self-center">
              {#each applicableElections.toReversed() as election}
                {@const constituencyId = selected[election.id]}
                <div class="small-label">{election.shortName}</div>
                <div>{constituencyId ? getConstituency(constituencyId).name : '—'}</div>
              {/each}
            </div>
          {/if}
        {/if}
      </div>
    {/each}
  </div>
{/if}
