import { ENTITY_TYPE } from '@openvaa/data';
import type { AnyNominationVariant } from '@openvaa/data';
import type { TrackingService } from '../app/tracking';
import type { PersistedState } from '../utils/persistedState.svelte';
import type { Bookmark, BookmarkableType, BookmarkState } from './bookmarkState.type';

/** The storage key of the voter's bookmarks. */
export const BOOKMARKS_KEY = 'VoterContext-bookmarks';

type BookmarkStateDeps = {
  /** The tracking function, which receives `entity_bookmark` and `bookmarks_clear`. */
  track: TrackingService['track'];
  /** A getter returning whether the project lets the voter bookmark entities. */
  isEnabled: () => boolean;
  /** Where the bookmarks are kept. */
  store: PersistedState<ReadonlyArray<Bookmark>>;
};

/**
 * Create a reactive object, kept in the given `store`, for holding the voter's bookmarks. See `BookmarkState`.
 */
export function bookmarkState(deps: BookmarkStateDeps): BookmarkState {
  return new BookmarkStateImpl(deps);
}

/**
 * A Svelte 5 class implementation of `BookmarkState`. What is stored stays while bookmarks are off, but is not read.
 *
 * The methods are arrow-function fields so that they survive being passed on as detached callbacks.
 */
class BookmarkStateImpl implements BookmarkState {
  #deps: BookmarkStateDeps;

  constructor(deps: BookmarkStateDeps) {
    this.#deps = deps;
  }

  #byKey = $derived.by((): ReadonlyMap<string, Bookmark> => {
    const stored: unknown = this.#deps.store.current;
    if (!this.enabled || !Array.isArray(stored)) return new Map();
    return new Map(stored.filter(isBookmark).map((bookmark) => [bookmarkKey(bookmark), bookmark]));
  });

  #items = $derived(Object.freeze([...this.#byKey.values()]));

  get enabled(): boolean {
    return this.#deps.isEnabled();
  }

  get items(): ReadonlyArray<Bookmark> {
    return this.#items;
  }

  canBookmark = (nomination: AnyNominationVariant): boolean => this.enabled && !!bookmarkOf(nomination);

  isBookmarked = (nomination: AnyNominationVariant): boolean => {
    const bookmark = bookmarkOf(nomination);
    return !!bookmark && this.#byKey.has(bookmarkKey(bookmark));
  };

  toggle = (nomination: AnyNominationVariant): void => {
    const bookmark = bookmarkOf(nomination);
    if (!this.enabled || !bookmark) return;
    const bookmarked = !this.isBookmarked(nomination);
    if (bookmarked) this.#deps.store.set(Object.freeze([...this.#items, bookmark]));
    else this.#drop([bookmark]);
    this.#deps.track('entity_bookmark', { entityType: bookmark.entityType, bookmarked });
  };

  remove = (bookmarks: ReadonlyArray<Bookmark> = this.#items): void => {
    const numBookmarks = this.#drop(bookmarks);
    if (numBookmarks) this.#deps.track('bookmarks_clear', { numBookmarks });
  };

  /** Remove the given bookmarks without tracking, and return how many there were to remove. */
  #drop(bookmarks: ReadonlyArray<Bookmark>): number {
    const items = this.#items;
    const dropped = new Set(bookmarks.map(bookmarkKey));
    const kept = items.filter((item) => !dropped.has(bookmarkKey(item)));
    this.#deps.store.set(Object.freeze(kept));
    return items.length - kept.length;
  }
}

/** The text that tells a bookmark from every other. */
export function bookmarkKey({ entityType, entityId, electionId, constituencyId }: Bookmark): string {
  return [entityType, entityId, electionId, constituencyId].join('/');
}

const BOOKMARKABLE_TYPES: ReadonlyArray<unknown> = [
  ENTITY_TYPE.Alliance,
  ENTITY_TYPE.Candidate,
  ENTITY_TYPE.Organization
] satisfies ReadonlyArray<BookmarkableType>;

function bookmarkOf({ data }: AnyNominationVariant): Bookmark | undefined {
  const { entityType, entityId, electionId, constituencyId } = data;
  const bookmark = { entityType, entityId, electionId, constituencyId };
  return isBookmark(bookmark) ? bookmark : undefined;
}

function isBookmark(value: unknown): value is Bookmark {
  if (!value || typeof value !== 'object') return false;
  const { entityType, entityId, electionId, constituencyId } = value as Record<string, unknown>;
  return (
    BOOKMARKABLE_TYPES.includes(entityType) &&
    [entityId, electionId, constituencyId].every((id) => typeof id === 'string')
  );
}
