import type { ButtonProps } from '#lib/components/button/index.ts';

export type SurveyButtonProps = Partial<ButtonProps> & {
  /**
   * Bindable: whether the button has been clicked. @default false
   */
  readonly clicked?: boolean;
  /**
   * Callback fired when the button is clicked.
   */
  onClick?: () => void;
};
