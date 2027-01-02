import type { HTMLAttributes } from 'svelte/elements';

/**
 * The question asked before a switch is turned off.
 */
export type ToggleQuestion = {
  /**
   * The title of the dialog that asks.
   */
  title: string;
  /**
   * What turning the switch off does.
   */
  body: string;
  /**
   * The text of the button that confirms.
   */
  action: string;
};

export type ToggleProps = Omit<HTMLAttributes<HTMLElement>, 'onchange'> & {
  /**
   * The switch's label.
   */
  label: string;
  /**
   * A sentence that explains the switch, behind its info button.
   */
  info?: string;
  /**
   * Whether the switch is on. Bindable.
   */
  checked: boolean;
  /**
   * Asked before the switch is turned off. Until the answer it stays on.
   */
  confirmOff?: ToggleQuestion;
  /**
   * The name the switch is sent under in a form.
   */
  name?: string;
  /**
   * Whether the switch cannot be turned. @default false
   */
  disabled?: boolean;
  /**
   * Whether the switch stands on a shaded background. @default false
   */
  onShadedBg?: boolean;
  /**
   * Called with the new state once the switch has turned.
   */
  onChange?: (checked: boolean) => void;
};
