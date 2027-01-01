import { drawerHost } from '#lib/components/modal/drawerHost/index.ts';
import { bed } from './bed.svelte';
import type { Snippet } from 'svelte';

const REM = 16;
/** The least width of the second column, and the room around the two, in rem. */
const MIN_SECOND = 28;
const GAPS = 4.5;

/** The side of the page a column is at, in reading order. */
export type Side = 'start' | 'end';

export interface PageContent {
  side: Side;
  title: () => string;
  children: Snippet;
}

/** Stands in for the payload's proposed `side`: only the answer editor is at the start. */
export function sideOf(payload: { key: string } | undefined): Side {
  return payload?.key.startsWith('answers') ? 'start' : 'end';
}

/**
 * The page's second column: whether there is room for one, and what stands in it.
 *
 * What the user opens (`drawerHost.levels`) goes before what the page itself puts there, which is back when the popup closes.
 */
class SecondColumn {
  /** The width the app has, in pixels, as measured by the shell. */
  width = $state(0);
  /** The least width of the page's own column, in rem. */
  minMain = $state(22);
  /** What the page itself has put in the column. */
  content = $state.raw<PageContent>();

  readonly hasRoom = $derived(this.width >= Math.max(Number(bed.knobs.room), (this.minMain + MIN_SECOND + GAPS) * REM));
  readonly hasPopup = $derived(this.hasRoom && drawerHost.levels.length > 0);
  /** The side of the open popups: that of the lowest, on which the others stand. */
  readonly popupSide = $derived(sideOf(drawerHost.levels[0]));
  /** The side to have the second column at, if any. */
  readonly wants = $derived<Side | undefined>(this.hasPopup ? this.popupSide : this.hasRoom ? this.content?.side : undefined);
  /** The side the layout has it at: `wants`, once the shell has measured the page. */
  side = $state<Side>();
  readonly isOpen = $derived(!!this.side);
}
export const column = new SecondColumn();

/** Declares, for as long as the calling page is shown, how narrow the page's own column can get. */
export function usePageWidth(minMain: number): void {
  $effect.pre(() => {
    column.minMain = minMain;
    return () => (column.minMain = 22);
  });
}
