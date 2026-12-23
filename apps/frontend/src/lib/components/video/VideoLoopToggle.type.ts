import type { ButtonProps } from '#lib/components/button/index.ts';

/**
 * The attributes of the underlying icon `Button`, except those the toggle sets itself and the disabled reason, and the toggle's own properties.
 */
export type VideoLoopToggleProps = Omit<
  ButtonProps,
  'text' | 'icon' | 'variant' | 'color' | 'onclick' | 'disabledReason' | 'disabledReasonId'
> & {
  /**
   * Whether the waiting loop is paused. The button names the action it performs: resuming the loop while it is paused, pausing it otherwise.
   */
  paused: boolean;
  /**
   * Called when the button is pressed.
   */
  onToggle: () => void;
};
