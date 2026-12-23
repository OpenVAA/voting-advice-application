import type { ButtonProps } from '#lib/components/button/index.ts';

/**
 * The properties of the `Button` that opens a popup which a caller can set.
 */
export type PopupTriggerProps = Pick<
  ButtonProps,
  'id' | 'class' | 'variant' | 'icon' | 'iconPos' | 'color' | 'disabled'
> & {
  /**
   * The `data-testid` of the button.
   */
  'data-testid'?: string;
};
