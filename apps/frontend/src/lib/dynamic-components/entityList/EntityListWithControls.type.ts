import type { Id } from '@openvaa/core';
import type { FilterGroup } from '@openvaa/filters';
import type { SvelteHTMLElements } from 'svelte/elements';
import type { CardAction } from '#lib/dynamic-components/entityCard/index.ts';
import type { FilterRules } from '#lib/utils/filterRules.ts';

/**
 * Props for the compound `EntityListWithControls` component.
 *
 * Compared to the legacy `EntityListControls.type.ts`:
 *   - Drops `onUpdate` — filtering is now derived (no callback chain).
 *   - Adds optional forwarded `EntityList` props: `itemsPerPage`, `itemsTolerance`, `scrollIntoView`.
 *   - `filterGroup` is optional. When omitted, the component reads `filterContext.filterGroup` — the canonical shape for the results-page integration. The override prop is kept for off-context usage (tests, contestant-app migration).
 */
export type EntityListWithControlsProps<TEntity extends MaybeWrappedEntityVariant = MaybeWrappedEntityVariant> =
  SvelteHTMLElements['div'] & {
    /** A list of possibly ranked entities, e.g. candidates or organizations. */
    entities: Array<TEntity>;
    /**
     * Optional override for the active `FilterGroup`. When omitted, the component pulls the active group from `filterContext.filterGroup`.
     */
    filterGroup?: FilterGroup<TEntity>;
    /** The id of the element of the nested `EntityList`. */
    listId?: string;
    /** Property used by the search filter. @default 'name' */
    searchProperty?: string;
    /** Number of entities per page (forwarded to `EntityList`). @default 50 */
    itemsPerPage?: number;
    /** Page tolerance fraction (forwarded to `EntityList`). @default 0.2 */
    itemsTolerance?: number;
    /** Scroll loaded items into view (forwarded to `EntityList`). @default true */
    scrollIntoView?: boolean;
    /** The id of the entity open beside the list (forwarded to `EntityList`). */
    currentId?: Id;
    /** What a press on the card of the open entity does (forwarded to `EntityList`). */
    currentAction?: CardAction;
    /** Called with the id of the filter the user sets and how, in place of setting it here. The callback must set it. */
    onSetFilter?: (filterId: string, rules: FilterRules) => void;
    /** Called when the user resets the filters, in place of resetting them here. */
    onResetFilters?: () => void;
    /** Called with the text the user searches the list for, in place of searching here. The callback must set it on the `searchFilter` of the filter context. */
    onSearch?: (text: string) => void;
  };
