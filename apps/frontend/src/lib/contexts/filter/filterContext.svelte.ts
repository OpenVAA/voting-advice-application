import { log } from '@openvaa/app-shared';
import { entityTypeForPlural, parseParams } from '#lib/routes/index.ts';
import { page } from '$app/state';
import { defineContext } from '../utils/defineContext';
import type { FilterGroup } from '@openvaa/filters';
import type { FilterContext, InitFilterContextArgs } from './filterContext.type';

const context = defineContext<FilterContext>('Filter');

/**
 * Get the active `FilterContext` for the current voter session. Throws a status-500 error if `initFilterContext()` has not yet been called.
 *
 * Used both as the direct entry point (e.g. for the future LLM chat surface) and as the implementation of the `filterContext` accessor on `VoterContext`
 */
export function getFilterContext(): FilterContext {
  return context.get();
}

/**
 * `FilterContext` as a Svelte 5 CLASS — a version-bridge over a non-rune `FilterGroup`. The reactive core is the private `#version` `$state` field, bumped on every `FilterGroup.onChange` — `FilterGroup.filters[i]._rules` is plain JS, not `$state`, so the version counter is the minimum-ceremony bridge into `$derived` reactivity (the same bridge as `dataContext`).
 * The version-bridge does NOT simplify away.
 *
 * Class-shape choices:
 *  - reactive projection in `$derived` field: `#filterGroup` is a `$derived` FIELD (init/projection goes in a `$derived`, never an init `$effect`); its `void this.#version` read is the defensive dependency edge so a consumer `$derived` that reads only `filterGroup` still re-runs on a filter mutation.
 *  - sanctioned exception — constructor `$effect`. The `onChange` bridge lives in an `$effect` in the CONSTRUCTOR. This is legal ONLY because the class is instantiated by `initFilterContext()` / `initVoterContext()` during component init (an effect context); the `$effect`'s cleanup detaches the handler on scope change. NB: a class with `$effect` in its constructor can only be constructed inside an effect context — which is exactly the case.
 *  - arrow fields — survive detach. Mutators are ARROW FIELDS so they survive being destructured.
 *  - Prototype getters are spread-safe here: the handles are NOT spread by any consumer (read via `fctx.version` / `fctx.filterGroup`, never `{ ...fctx }`), so a prototype accessor is not dropped — unlike dataContext's appContext spread.
 */
class FilterContextProvider implements FilterContext {
  #version = $state(0);
  readonly #entityFilters: InitFilterContextArgs['entityFilters'];
  readonly #currentEntityType: InitFilterContextArgs['currentEntityType'];
  readonly #currentElectionId: InitFilterContextArgs['currentElectionId'];

  // The active FilterGroup, derived from the URL scope tuple (reactive projection in a `$derived` field). `void this.#version` is the version-bridge defensive edge: it ensures a $derived that reads ONLY filterGroup still re-runs on filter mutation.
  // The election is the injected one (production path: the first election the voter chose), or the first `electionId` the address names. `parseParams(page)` merges the search and the route-side `entityTab` key. When `currentEntityType` is injected (production path), prefer it over the URL-derived plural so the results route need not force-fill `entityTab` into the URL; fall back to the URL scope when absent.
  readonly #filterGroup = $derived.by<FilterGroup<MaybeWrappedEntityVariant> | undefined>(() => {
    void this.#version;
    const tree = this.#entityFilters();
    const params = parseParams(page);
    const electionIdRaw = this.#currentElectionId ? this.#currentElectionId() : params.electionId;
    const electionId = Array.isArray(electionIdRaw) ? electionIdRaw[0] : electionIdRaw;
    let entityType = this.#currentEntityType?.();
    if (!entityType) {
      const pluralRaw = params.entityTab;
      entityType = entityTypeForPlural(Array.isArray(pluralRaw) ? pluralRaw[0] : pluralRaw);
    }
    if (!electionId || !entityType) return undefined;
    return tree?.[electionId]?.[entityType];
  });

  constructor({ entityFilters, currentEntityType, currentElectionId }: InitFilterContextArgs) {
    this.#entityFilters = entityFilters;
    this.#currentEntityType = currentEntityType;
    this.#currentElectionId = currentElectionId;

    // sanctioned exception — constructor `$effect` is legal ONLY because `initFilterContext()` runs during component init (an effect context). Bridge: attach an onChange handler to the active FilterGroup. The $effect re-runs when #filterGroup changes (scope change), so the cleanup detaches the handler from the old group before the new one is attached.
    $effect(() => {
      const fg = this.#filterGroup;
      if (!fg) return;
      const handler = () => {
        this.#version++;
      };
      fg.onChange(handler, true);
      return () => fg.onChange(handler, false);
    });
  }

  get filterGroup(): FilterGroup<MaybeWrappedEntityVariant> | undefined {
    return this.#filterGroup;
  }

  get version(): number {
    return this.#version;
  }

  // arrow field — survives detach (`const { setFilter } = fctx`).
  setFilter = (id: string, value: unknown): void => {
    const f = this.#filterGroup?.filters.find((x) => x.name === id);
    // Filter.setRule expects Partial<FilterRule<T>>; the consumer passes a pre-shaped rule. Per this is a thin pass-through — UI flows still call filter.setRule directly via the EntityFilters component; this surface is primarily for the future LLM chat integration.
    (f as unknown as { setRule?: (v: unknown) => void } | undefined)?.setRule?.(value);
  };

  // arrow field — survives detach.
  resetFilters = (): void => {
    this.#filterGroup?.reset();
  };

  // arrow field — survives detach. Intentional no-op stub.
  addFilter = (_spec: unknown): void => {
    log.warn(
      'filterContext.addFilter() is not implemented: this build exposes a fixed filter set, so filters cannot be added at runtime.'
    );
  };

  // arrow field — survives detach. Intentional no-op stub.
  removeFilter = (_id: string): void => {
    log.warn(
      'filterContext.removeFilter() is not implemented: this build exposes a fixed filter set, so filters cannot be removed at runtime.'
    );
  };
}

/**
 * Initialise the `FilterContext`. Must be called exactly once per voter session (typically from `initVoterContext()`). Throws status-500 on a second invocation.
 */
export function initFilterContext(args: InitFilterContextArgs): FilterContext {
  return context.init(() => new FilterContextProvider(args));
}
