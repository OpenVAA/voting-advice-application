import type { SvelteHTMLElements } from 'svelte/elements';
import type { BookmarkGroup } from '#lib/utils/bookmarks.ts';

export type BookmarksExportProps = SvelteHTMLElements['section'] & {
  /**
   * The bookmarked entities to write out.
   */
  groups: Array<BookmarkGroup>;
};
