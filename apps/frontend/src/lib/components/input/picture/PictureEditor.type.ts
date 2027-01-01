import type { PictureEdits } from './picture';

export type PictureEditorProps = {
  /**
   * The address of the picture as it was chosen, which every edit is drawn from.
   */
  source: string;
  /**
   * What is done to the picture so far.
   */
  edits: PictureEdits;
  /**
   * Whether the background can be taken away, which suits a logo and not a photograph. @default false
   */
  background?: boolean;
  /**
   * Called with the edits when they are taken into use.
   */
  onDone: (edits: PictureEdits) => void;
};
