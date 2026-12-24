import type { Attachment } from 'svelte/attachments';
import type { SvelteHTMLElements } from 'svelte/elements';

export type ReorderControlsProps = SvelteHTMLElements['div'] & {
  /**
   * The item's display name, which names the move buttons.
   */
  name: string;
  /**
   * Whether the item is a category or a question, which chooses the buttons' messages.
   */
  kind: 'category' | 'question';
  /**
   * The item's 0-based position in its zone.
   */
  index: number;
  /**
   * How many items its zone holds.
   */
  count: number;
  /**
   * The zone the item moves in, rendered as `data-zone` on both buttons so focus can be found after a move.
   */
  zone: string;
  /**
   * Whether both buttons are disabled, such as while the order is being saved. @default false
   */
  disabled?: boolean;
  /**
   * Called with the direction of the button pressed.
   */
  onmove: (direction: 'up' | 'down') => void;
  /**
   * The drag attachment for the handle, such as `createZoneSortable`'s `handle(id)`. Without it the handle does not drag.
   */
  handle?: Attachment<HTMLElement>;
};
