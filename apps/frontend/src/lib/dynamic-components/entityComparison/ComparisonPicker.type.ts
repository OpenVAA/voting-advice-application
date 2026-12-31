import type { Id } from '@openvaa/core';
import type { SvelteHTMLElements } from 'svelte/elements';

export type ComparisonPickerProps = Omit<SvelteHTMLElements['section'], 'children'> & {
  /**
   * The entities that can be compared, of one type and election, each wrapped in its nomination or match.
   */
  entities: Array<MaybeWrappedEntityVariant>;
  /**
   * The ids of the nominations left out of the comparison.
   */
  leftOut: ReadonlySet<Id>;
  /**
   * Callback for when the user leaves a nomination out or takes it back.
   */
  onToggle?: (nominationId: Id) => void;
  /**
   * Callback for when the user presses an entity's card.
   */
  onOpen?: (entity: MaybeWrappedEntityVariant) => void;
  /**
   * Callback for when the user wants to add entities. Without it there is no button for that.
   */
  onAdd?: () => void;
  /**
   * The address of what the closed comparison gives way to.
   */
  closeHref: string;
  /**
   * Whether the close button takes the focus after the navigation that opened the comparison. @default false
   */
  focusOnNav?: boolean;
};
