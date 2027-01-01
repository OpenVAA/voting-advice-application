import type { PictureTool } from '#lib/components/input/index.ts';

export type ImageFieldProps = {
  /**
   * The text of the field's visible label.
   */
  label: string;
  /**
   * The name the chosen file is posted under. A removal is posted as `<name>.remove`.
   */
  name: string;
  /**
   * The address of the stored image, if there is one.
   */
  url?: string | null;
  /**
   * A sentence that helps to choose, shown below the control before the largest size.
   */
  hint?: string;
  /**
   * The field's error.
   */
  error?: string;
  /**
   * The tools offered for the picture. `background` suits a logo. @default ['rotate', 'crop']
   */
  tools?: ReadonlyArray<PictureTool>;
  /**
   * The id of the file input. The button that opens the file dialog has the id `<id>-image-label`, which a link that moves focus to the field names.
   */
  id?: string;
  /**
   * Called when the stored image is removed or a chosen one is dropped. A chosen file fires the form's own `change` event.
   */
  onChange?: () => void;
  'data-testid'?: string;
};
