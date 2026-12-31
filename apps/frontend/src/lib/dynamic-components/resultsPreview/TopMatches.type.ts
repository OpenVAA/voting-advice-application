import type { Snippet } from 'svelte';
import type { SvelteHTMLElements } from 'svelte/elements';

/**
 * The props of `TopMatches`: the attributes of its root `<ol>`, the matches and how they are laid out.
 */
export type TopMatchesProps = SvelteHTMLElements['ol'] & {
  /**
   * The matches to list, best first.
   */
  matches: Array<MaybeWrappedEntityVariant>;
  /**
   * `'list'` has one row for each match with its rank and name; `'row'` puts the matches side by side in one row, without either.
   * @default 'list'
   */
  layout?: 'list' | 'row';
  /**
   * Whether the match scores are shown.
   * @default true
   */
  showScore?: boolean;
  /**
   * Called with the match the voter activated.
   */
  onOpenEntity: (entity: MaybeWrappedEntityVariant) => void;
  /**
   * Replaces the text below the score in the `'row'` layout, by default the short name of an entity shown by its image.
   */
  caption?: Snippet<[MaybeWrappedEntityVariant]>;
};
