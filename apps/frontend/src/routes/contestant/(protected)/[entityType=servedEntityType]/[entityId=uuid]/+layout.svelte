<!--@component

# Contestant App entity layout

- Applies the data of the entity the user edits to `ContestantContext`, whenever this layout's load data resolves:
  - the questions, to the data root
  - the user data with the entity and its nominations, to the user-data store, for the signed-in user the user-level load names
- Renders the act-as banner above the page, and above the read-failure view, while an administrator acts as the entity.
- Renders the read-failure view in place of the page when the load could not read the entity, or when its data is not usable. The view offers to try again, the support block and logout; the user is not signed out.
- Refreshes the entity's data when a navigation the application makes inside the entity moves to another section of it (the home, the profile, the questions, the preview, the nominations), by invalidating the entity load's dependency key, so a change an administrator made shows on the user's next move between sections. A navigation within a section, from one question to the next or from one editor step to the next, reads nothing from the server, except the one the main button of a question page makes, which refreshes the entity's data through this layout before it navigates. That refresh also stands in for the refresh of the first navigation that completes after it starts, whichever section that navigation moves to: a navigation that completes while it is pending reads the entity again in its own load, and one that completes after it, the main button's own, follows fresh data. A refresh that fails, or that keeps the last good data over a failed read, leaves that navigation its own refresh, and so does one the page forgets because its own navigation did not happen or failed. A Back or Forward through the browser's history reads nothing from the server: it shows the page as the browser left it, which is also what keeps the page of a user whose sign-out failed on screen. Only what changed is applied: a refresh that brings the data already applied applies nothing.
- Keeps the last good data on screen, and logs the failure, when such a refresh fails, provided that data is of the entity the URL names. A failure on the first entry, on a change of entity or on any other rerun of the load is shown as the read-failure view.
- Lets go of the entity when the user leaves the entity tree: the user-data store is emptied, and the entity's persisted answer draft is kept.
-->

<script lang="ts">
  import { log } from '@openvaa/app-shared';
  import { tick, untrack } from 'svelte';
  import { ActAsBanner } from '#contestant/components/actAsBanner/index.ts';
  import { ReadFailure } from '#contestant/components/readFailure/index.ts';
  import { isValidResult } from '#lib/api/utils/isValidResult.ts';
  import { CONTESTANT_ENTITY_DEPENDENCY } from '#lib/contestant/utils/entityDependency.ts';
  import { setEntityRefresh } from '#lib/contestant/utils/entityRefresh.ts';
  import { getContestantContext } from '#lib/contexts/contestant/contestantContext.svelte.ts';
  import { recolorForTheme } from '#lib/utils/color/ensureColors.ts';
  import { afterNavigate, invalidate } from '$app/navigation';
  import { page } from '$app/state';
  import type { Snippet } from 'svelte';
  import type { DPDataType } from '#lib/api/base/dataTypes.ts';
  import type { LayoutData } from './$types';

  let { data, children }: { data: LayoutData; children: Snippet } = $props();

  /** What the load data says, before a failed refresh is answered with the last good data. */
  type Validity = ReturnType<typeof deriveValidity>;
  type ResolvedValidity = Extract<Validity, { state: 'resolved' }>;

  ////////////////////////////////////////////////////////////////////
  // Get context
  ////////////////////////////////////////////////////////////////////

  const contestantCtx = getContestantContext();
  const { setDataRoot, userData } = contestantCtx;

  ////////////////////////////////////////////////////////////////////
  // Refresh the entity's data on a move to another section of the entity
  ////////////////////////////////////////////////////////////////////

  /**
   * The number of refreshes in flight, per id of the entity each was started for. A refresh counts from its navigation until one flush after its `invalidate` settles: SvelteKit applies the new data before the promise settles, and `view` is derived again in the flush `tick()` waits for, so that derivation always sees the count raised. Plain, not `$state`: a change of a count alone must not derive `view` again.
   */
  const refreshesInFlight = new Map<string, number>();

  /**
   * Run the load of the entity with the id `entityId` again. A failure is logged here, so the returned promise never rejects.
   * @returns Whether the refresh applied fresh data: `false` when it rejected or kept the last good data over a failed read.
   */
  async function refreshEntity(entityId: string): Promise<boolean> {
    refreshesInFlight.set(entityId, (refreshesInFlight.get(entityId) ?? 0) + 1);
    let applied = true;
    try {
      await invalidate(CONTESTANT_ENTITY_DEPENDENCY);
    } catch (e) {
      applied = false;
      log.error(`[Contestant app entity layout] Error refreshing the entity data: ${(e as Error)?.message}`);
    }
    await tick();
    // Read while the count still holds this refresh, so that `view` says whether it kept the last good data.
    if (view.keptOver) applied = false;
    const remaining = (refreshesInFlight.get(entityId) ?? 1) - 1;
    if (remaining > 0) refreshesInFlight.set(entityId, remaining);
    else refreshesInFlight.delete(entityId);
    return applied;
  }

  /**
   * The refresh offered to the pages, by the id of its entity, that stands in for the refresh of the next navigation that completes, or `undefined`. Every navigation clears it. An object per refresh, so a refresh that fails or is forgotten clears its own mark and never a later one.
   */
  let refreshedFor: { entityId: string } | undefined;

  // Offered to the pages below, for a refresh before a navigation they make. A route without an entity id has nothing to refresh.
  setEntityRefresh(async () => {
    const entityId = page.params.entityId;
    if (!entityId) return { forget: () => undefined };
    const mark = { entityId };
    function forget(): void {
      if (refreshedFor === mark) refreshedFor = undefined;
    }
    refreshedFor = mark;
    if (!(await refreshEntity(entityId))) forget();
    return { forget };
  });

  const ENTITY_ROUTE_SEGMENT = '[entityId=uuid]';

  /**
   * The section of the entity a route id names: its first segment below the entity that is not a route group, such as `profile`, `questions` or `nominations`, or `''` for the entity's home. `undefined` for a route id outside the entity tree.
   */
  function entitySectionOf(routeId: string | null): string | undefined {
    const segments = routeId?.split('/') ?? [];
    const entityIndex = segments.indexOf(ENTITY_ROUTE_SEGMENT);
    if (entityIndex < 0) return undefined;
    return segments.slice(entityIndex + 1).find((segment) => !/^\(.*\)$/.test(segment)) ?? '';
  }

  // After the navigation, never during it: an invalidation while a navigation is in flight replaces that navigation.
  afterNavigate(({ type, from, to }) => {
    const alreadyRefreshed = refreshedFor?.entityId;
    refreshedFor = undefined;
    if (type === 'enter' || type === 'popstate' || !from || !to) return;
    const fromParams = from.params ?? {};
    const toParams = to.params ?? {};
    if (!toParams.entityType || !toParams.entityId) return;
    if (fromParams.entityType !== toParams.entityType || fromParams.entityId !== toParams.entityId) return;
    if (entitySectionOf(from.route.id) === entitySectionOf(to.route.id)) return;
    if (alreadyRefreshed === toParams.entityId) return;
    void refreshEntity(toParams.entityId);
  });

  ////////////////////////////////////////////////////////////////////
  // Provide the entity's data
  ////////////////////////////////////////////////////////////////////

  /** The last value of `validity` that was resolved, assigned by the effect that applies it. */
  let lastResolved: ResolvedValidity | undefined;

  // A `$derived.by` over the already-resolved loader data: `+layout.server.ts` awaits everything it returns, so there is no promise and no microtask boundary between this and the effects below. Beside the data it reads the entity id the URL names and the plain counts of refreshes in flight, which together decide whether a failure keeps the last good data.
  const view = $derived.by((): { validity: Validity; keptOver?: Exclude<Validity['state'], 'resolved'> } => {
    const computed = deriveValidity();
    if (computed.state === 'resolved') return { validity: computed };
    // A failed refresh of the entity on screen keeps its data; the data of another entity is never kept.
    const entityId = page.params.entityId;
    if (entityId && lastResolved?.entity.id === entityId && refreshesInFlight.has(entityId)) {
      return { validity: lastResolved, keptOver: computed.state };
    }
    return { validity: computed };
  });

  const validity = $derived(view.validity);

  /** The state of the failed refresh whose data was answered with the last good data, if any. A primitive, so the effect logging it runs once per failure. */
  const keptOver = $derived(view.keptOver);

  /** What the load data says: a failed read, unusable data or the resolved data of the entity. */
  function deriveValidity() {
    // The load met a failed read and logged it.
    if (data.entityReadFailed) return { state: 'readFailed' as const };
    if (!isValidResult(data.questionData, { allowEmpty: true })) {
      return { state: 'error' as const };
    }
    const ud = data.contestantUserData;
    // The user the entity's unsaved answers are kept for: the user-level load states it beside the entity list.
    const userId = data.user?.id;
    if (!ud?.nominations || !ud?.entity || !userId) {
      return { state: 'error' as const };
    }
    // `data.questionData` is typed as the wider loader union (`DPDataType['questions'] | Error`), because the load answers a failed question read with the error itself. `isValidResult` has excluded the error, so the cast is safe at this boundary.
    return {
      state: 'resolved' as const,
      questionData: data.questionData as DPDataType['questions'],
      entity: ud.entity,
      nominations: ud.nominations,
      userData: ud,
      userId
    };
  }

  const ready = $derived(validity.state === 'resolved');

  /** The serialised questions and user data last applied, so that a refresh that brings the same data applies nothing. */
  let lastQuestionsKey: string | undefined;
  let lastUserDataKey: string | undefined;

  // Applies the resolved data to the data root and initialises `userData`. Both are synchronous, so there is nothing to await.
  //
  // The data root is mutated through `setDataRoot(updater)`, which runs the updater untracked. Calling `dataRoot.update()` on the reactive accessor here would make the data root's version counter a dependency of this effect, and the update bumps that counter, so the effect would retrigger itself without end.
  $effect(() => {
    if (validity.state !== 'resolved') return;
    lastResolved = validity;
    // The fields are read here, in the tracked scope; `userData.init` is wrapped in `untrack` so that nothing it reads or writes becomes a dependency of this effect.
    const snapshot = {
      questionData: validity.questionData,
      userData: validity.userData,
      userId: validity.userId
    };
    const questionsKey = JSON.stringify(snapshot.questionData);
    if (questionsKey !== lastQuestionsKey) {
      lastQuestionsKey = questionsKey;
      setDataRoot((dr) => {
        // Colours are adjusted for contrast on the project's own backgrounds; the updater runs untracked, so the theme is no dependency of this effect
        const theme = contestantCtx.appCustomization.current.theme;
        dr.update(() => {
          dr.provideQuestionData({
            ...snapshot.questionData,
            categories: recolorForTheme(snapshot.questionData.categories, theme)
          });
          // The data root is given the questions alone. The entity's nominations stay on `userData` as a flat list that carries its own names: it holds no entity graph for the data root to match a nomination to.
        });
      });
    }
    const userDataKey = JSON.stringify([snapshot.userData, snapshot.userId]);
    if (userDataKey !== lastUserDataKey) {
      lastUserDataKey = userDataKey;
      untrack(() => userData.init(snapshot.userData, snapshot.userId));
    }
  });

  // The body reads nothing reactive, so its cleanup runs once, when the layout is torn down.
  $effect(() => {
    return () => userData.leaveEntity();
  });

  $effect(() => {
    if (validity.state === 'error') log.error('Error loading the entity layout data');
  });

  $effect(() => {
    if (keptOver)
      log.error(
        `[Contestant app entity layout] Refreshing the entity data failed (${keptOver}); the last good data is kept`
      );
  });
</script>

{#if contestantCtx.actAs}
  <ActAsBanner />
{/if}
{#if ready}
  {@render children?.()}
{:else}
  <ReadFailure class="bg-base-300" />
{/if}
