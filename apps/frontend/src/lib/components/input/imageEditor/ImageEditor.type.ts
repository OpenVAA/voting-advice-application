import type { ImageEdits } from './imageEdits';

export type ImageEditorProps = {
  /**
   * The address of the image as it was chosen, which every edit is drawn from.
   */
  source: string;
  /**
   * What is done to the image so far.
   */
  edits: ImageEdits;
  /**
   * Whether the background can be taken away, which suits a logo and not a photograph. @default false
   */
  background?: boolean;
  /**
   * Called with the edits when they are taken into use.
   */
  onDone: (edits: ImageEdits) => void;
};
