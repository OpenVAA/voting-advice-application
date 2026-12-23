import type { Snippet } from 'svelte';
import type { PopupTriggerProps } from '../popup';

export type PopoverProps = PopupTriggerProps & {
  /**
   * The text of the button.
   */
  text: string;
  /**
   * The name of the panel. @default the button's `text`
   */
  label?: string;
  /**
   * Whether the panel is open, bindable. @default false
   */
  isOpen?: boolean;
  /**
   * The content of the panel, called with a function that closes it.
   */
  children: Snippet<[() => void]>;
};
