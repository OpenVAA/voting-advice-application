import type { Id } from '@openvaa/core';
import type { BookmarkableType } from '#lib/contexts/voter/index.ts';

export type AddBookmarksProps = {
  /**
   * All entities of one type and election in the order to list them, each wrapped in its nomination or match. Those already bookmarked are not shown.
   */
  entities: Array<MaybeWrappedEntityVariant>;
  /**
   * The type of the entities.
   */
  entityType: BookmarkableType;
  /**
   * How many entities are compared, while a comparison is in view.
   */
  numCompared?: number;
  /**
   * Callback for when the user has bookmarked an entity.
   */
  onAdd?: (nominationId: Id) => void;
  /**
   * Callback for when the dialog has closed.
   */
  onClose?: () => void;
};
