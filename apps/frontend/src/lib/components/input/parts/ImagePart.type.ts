import type { Snippet } from 'svelte';
import type { ImageEdits, ImageTools } from '../imageEditor/imageEdits';

/**
 * Props for the `ImagePart` component — the hidden file input, its trigger button, the preview and the image's tools that `Input` renders for its `image` kind.
 *
 * The part owns the hidden input's element reference and the modal that shows the image large, because neither is observable outside this branch. Reading the file and validating it stays with `Input`, which is where the error state and the loading flag live.
 */
export type ImagePartProps = {
  /**
   * The id of the owning `Input`, used as the file input's id and to derive the ids that name it: of the label, the button that opens the file dialog and the preview.
   */
  id: string;
  /**
   * The input's label, used as the large image's alternative text.
   */
  label: string;
  /**
   * The current value. An `Image`-shaped object in practice; typed loosely because `Input`'s own `value` is the union across every kind and is narrowed by the branch that renders this part.
   * @default undefined
   */
  value?: unknown;
  /**
   * Whether the file is being read, which replaces the preview with a spinner. @default false
   */
  isLoading?: boolean;
  /**
   * Whether the input is disabled, which leaves only the image. @default false
   */
  disabled?: boolean;
  /**
   * The ids of the elements that describe the input — the info line and the inline error `Input` renders, and any the caller passed — set as the `aria-describedby` of the button that opens the file dialog and of the file input. @default undefined
   */
  describedBy?: string;
  /**
   * Whether `Input` is showing an error for the chosen file, which marks the file input `aria-invalid`. @default false
   */
  invalid?: boolean;
  /**
   * A control of the caller's, rendered after the button that opens the file dialog, as that button's sibling. @default undefined
   */
  action?: Snippet;
  /**
   * The tools offered for the image: a button that turns it a quarter to the left, and one that opens the dialog where it is cropped and, with `crop-background`, freed of its background colour. Without it, there are none. @default undefined
   */
  tools?: ImageTools;
  /**
   * Called with the image as a tool has drawn it, or as it was chosen when every edit is taken back. Without a `file`, the image is the stored one. `edits` is what was done to it, and is not passed when every edit is taken back.
   */
  onEdited?: (image: { url: string; file?: File }, edits?: ImageEdits) => void;
  /**
   * Called when a tool could not draw the image.
   */
  onEditFailed?: () => void;
  /** The `accept` attribute of the file input. @default 'image/jpeg, image/png, image/gif' */
  accept?: string;
  /** How the preview fits its square. @default 'cover' */
  fit?: 'cover' | 'contain';
  /** The name the chosen file is posted under. */
  name?: string;
  /** The id of the form the file input belongs to. */
  form?: string;
  /**
   * Event handler triggered when a file is chosen.
   * @param event - The originating change event, whose target carries the selected file.
   */
  onChange?: (event: { currentTarget: HTMLInputElement }) => void;
};
