import type { AnyQuestionVariant } from '@openvaa/data';
import type { SvelteHTMLElements } from 'svelte/elements';

export type EntityInfoTableProps = Omit<SvelteHTMLElements['div'], 'children'> & {
  /**
   * The entities to compare, each possibly wrapped in its nomination or match.
   */
  entities: Array<MaybeWrappedEntityVariant>;
  /**
   * The info questions whose answers to show. Those none of the entities has answered are left out. @default []
   */
  questions?: Array<AnyQuestionVariant>;
  /**
   * `'info'` shows the basic information. `'scores'` shows how well each entity matches the user, as a whole and by category. @default 'info'
   */
  content?: 'info' | 'scores';
};
