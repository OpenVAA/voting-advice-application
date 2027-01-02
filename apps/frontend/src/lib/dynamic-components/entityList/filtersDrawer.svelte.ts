import { onDestroy } from 'svelte';
import { EntityFiltersPanel } from '#lib/components/entityFilters/index.ts';
import { closeOnNavigation, drawerHost } from '#lib/components/modal/drawerHost/index.ts';
import { getAppContext } from '#lib/contexts/app/index.ts';
import { countActiveFilters } from './helpers';
import type { FilterGroup } from '@openvaa/filters';
import type { EntityFiltersPanelProps } from '#lib/components/entityFilters/index.ts';

/**
 * Prepares the drawer with the filters of a list, which closes on navigation and with the component that opened it. Call it once, at component init.
 *
 * It sends `filters_active` with the number of filters in use whenever the drawer closes, and `filters_reset` when the user resets them.
 * @param options.getFilterGroup - A getter for the filters. The drawer does not open without them.
 * @param options.getTargets - A getter for the entities the filters are for.
 * @param options.getNumActive - A reactive getter for the number of filters in use.
 * @param options.getOnSet - A getter for what is called with the filter the user sets and how. Left out, the filter is set here.
 * @param options.getOnReset - A getter for what is called when the user resets the filters. Left out, they are reset here.
 * @returns An object with `open`, which opens the drawer.
 */
export function filtersDrawer({
  getFilterGroup,
  getTargets,
  getNumActive,
  getOnSet,
  getOnReset
}: {
  getFilterGroup: () => FilterGroup<MaybeWrappedEntityVariant> | undefined;
  getTargets: () => Array<MaybeWrappedEntityVariant>;
  getNumActive: () => number;
  getOnSet?: () => EntityFiltersPanelProps['onSet'];
  getOnReset?: () => (() => void) | undefined;
}): { open: () => void } {
  const { t, track } = getAppContext();
  const key = drawerHost.newKey('filters');

  /** The filters in the open drawer. A navigation can change those of the list before the drawer closes. */
  let openGroup: FilterGroup<MaybeWrappedEntityVariant> | undefined;

  function open(): void {
    const filterGroup = getFilterGroup();
    if (!filterGroup) return;
    const targets = getTargets();
    openGroup = filterGroup;
    drawerHost.open({
      key,
      title: () => t('entityFilters.filters'),
      component: EntityFiltersPanel,
      props: () => ({
        filterGroup,
        targets,
        numActive: getNumActive(),
        onSet: getOnSet?.(),
        onClose: () => close(),
        onReset: reset
      }),
      onDismiss: () => close(),
      side: 'end',
      over: true
    });
  }

  function close(options?: { instant?: boolean }): void {
    if (!openGroup) return;
    const count = countActiveFilters(openGroup);
    openGroup = undefined;
    if (count > 0) track('filters_active', { count });
    drawerHost.close(key, options);
  }

  function reset(): void {
    if (!openGroup) return;
    const onReset = getOnReset?.();
    if (onReset) onReset();
    else openGroup.reset();
    track('filters_reset');
    close();
  }

  closeOnNavigation(() => close({ instant: true }));
  onDestroy(() => close());

  return { open };
}
