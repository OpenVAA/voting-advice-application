import type { Id } from '@openvaa/core';
import type { AnyNominationVariant, EntityType } from '@openvaa/data';

/** The entity types that have a list of their own in the results, and so can be bookmarked. */
export type BookmarkableType = Exclude<EntityType, 'faction'>;

/** An entity as nominated in one election and constituency. */
export interface Bookmark {
  readonly entityType: BookmarkableType;
  readonly entityId: Id;
  readonly electionId: Id;
  readonly constituencyId: Id;
}

/**
 * A reactive object holding the voter's bookmarks, persisted where the answers are.
 *
 * `enabled` and `items` are reactive getters: read them as `state.X` and never destructure them, or the read value stops updating.
 */
export type BookmarkState = {
  /** Whether the project lets the voter bookmark entities. */
  readonly enabled: boolean;
  /** The bookmarks in the order they were added. Empty when bookmarks are off. Frozen. */
  readonly items: ReadonlyArray<Bookmark>;
  /** Whether a nomination can be bookmarked: factions cannot, and nothing can when bookmarks are off. */
  canBookmark: (nomination: AnyNominationVariant) => boolean;
  /** Whether a nomination is bookmarked. */
  isBookmarked: (nomination: AnyNominationVariant) => boolean;
  /** Bookmark a nomination as the last one, or remove its bookmark. Does nothing when it cannot be bookmarked. */
  toggle: (nomination: AnyNominationVariant) => void;
  /** Remove the given bookmarks, or all of them. */
  remove: (bookmarks?: ReadonlyArray<Bookmark>) => void;
};
