import type { HTMLAttributes } from 'svelte/elements';
import type { AutosaveState } from '#lib/contestant/utils/answerAutosave.svelte.ts';

export type AutosaveStatusProps = HTMLAttributes<HTMLParagraphElement> & {
  /**
   * Where the autosave of the field stands. Nothing is said while it is `'idle'`. A `'saving'` is shown for at least `MIN_SAVING_MS`, so a quick save is seen, and the state that follows it is shown after that.
   */
  status: AutosaveState;
  /**
   * The name of the question the field answers. The line gives it while `status` is `'answerOutsideLimit'`.
   */
  questionName: string;
  /**
   * Store the field's text again. While `status` is `'failed'` or `'changed'` a button that calls it follows the line.
   */
  onSaveAgain?: () => void;
  /**
   * Whether the line takes no room while it says that the text is being saved or is saved: it is aligned to the end and hangs below the place it is rendered in, over the space that follows, so that nothing around it moves when it appears, changes or disappears. A sentence that the text was not saved takes its room. Use it only where the space below holds no content, such as the gap between two items of a list. @default false
   */
  floating?: boolean;
};
