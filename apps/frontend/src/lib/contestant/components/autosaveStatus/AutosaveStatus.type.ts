import type { HTMLAttributes } from 'svelte/elements';
import type { AutosaveState } from '#lib/contestant/utils/answerAutosave.svelte.ts';

export type AutosaveStatusProps = HTMLAttributes<HTMLParagraphElement> & {
  /**
   * Where the autosave of the field stands. Nothing is said while it is `'idle'`.
   */
  status: AutosaveState;
  /**
   * Store the field's text again. While `status` is `'changed'` a button that calls it follows the line.
   */
  onSaveAgain?: () => void;
};
