import type { ErrorMessageProps } from './ErrorMessage.type';

export type LiveErrorMessageProps = Omit<ErrorMessageProps, 'inline' | 'message'> & {
  /**
   * The message to announce and show. Nothing is shown while it is empty, but the live region stays rendered.
   */
  message: string | undefined;
  /**
   * The gap of the surrounding flex column that the empty region takes back with a negative top margin, so that it adds no space while it holds no message. @default none
   */
  collapseGap?: 'sm' | 'md';
};
