import type { SvelteHTMLElements } from 'svelte/elements';
import type { VoterVisibility } from '#lib/api/adminWriter.ts';

export type VisibilityNoteProps = Omit<SvelteHTMLElements['div'], 'children' | 'role'> & {
  /**
   * The name of the entity.
   */
  name: string;
  /**
   * What decides, besides its confirmation, whether voters see the entity.
   */
  visibility: VoterVisibility;
  /**
   * Whether the entity is confirmed, or would be after the change that the note is shown with.
   */
  confirmed: boolean;
  /**
   * Whether the note tells what a change leads to rather than what holds now. @default false
   */
  prospective?: boolean;
};
