/** The classes of a ranking's list: a two-column grid of the rank numbers and the choices. */
export const RANK_LIST_CLASS = 'gap-x-sm m-0 grid list-none grid-cols-[max-content_1fr] gap-y-8 p-0';

/** The classes of a row of a ranking's list, which lays its rank number and choice on the list's columns. */
export const RANK_ROW_CLASS = 'col-span-2 grid grid-cols-subgrid items-center';

/**
 * The classes of the card a choice is shown in.
 * @param onShadedBg - Whether the ranking is on a shaded (`base-300`) background, where the card is drawn in `base-100`.
 */
export function rankCardClass(onShadedBg = false): string {
  return `${onShadedBg ? 'bg-base-100' : 'bg-base-200'} px-sm py-xs rounded-md`;
}

/** The classes of the label of a ranking's end, without the margin its place asks for. */
export const RANGE_LABEL_CLASS = 'small-label text-start wrap-anywhere';

/** The classes of a sentence of guidance under an ordered list, without its colour. */
export const GUIDANCE_CLASS = 'small-label mt-md';
