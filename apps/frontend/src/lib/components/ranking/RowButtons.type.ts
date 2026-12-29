import type { SvelteHTMLElements } from 'svelte/elements';
import type { MoveDirection } from './rowControls';

export type RowButtonsProps = SvelteHTMLElements['div'] & {
  /**
   * The row's zero-based index.
   */
  index: number;
  /**
   * The number of rows.
   */
  count: number;
  /**
   * The buttons' accessible names. A button without one is not shown.
   */
  names: { up?: string; down?: string; remove?: string };
  /**
   * Whether every button is disabled. @default false
   */
  disabled?: boolean;
  /**
   * The start of the buttons' test ids, followed by `-move-up`, `-move-down` or `-remove`. @default undefined
   */
  testIdPrefix?: string;
  /**
   * Called when Move up or Move down is pressed.
   */
  onMove?: (direction: MoveDirection) => void;
  /**
   * Called when Remove is pressed.
   */
  onRemove?: () => void;
};
