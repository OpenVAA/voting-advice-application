import type { AnyNominationVariant } from '@openvaa/data';
import type { ButtonProps } from '#lib/components/button/index.ts';

export type BookmarkButtonProps = Partial<ButtonProps> & {
  /**
   * The nomination to bookmark.
   */
  nomination: AnyNominationVariant;
};
