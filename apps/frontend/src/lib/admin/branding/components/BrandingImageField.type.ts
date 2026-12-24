import type { SubmitFunction } from '$app/forms';

export type BrandingImageFieldProps = {
  /**
   * The scheme the image is for, in which its box is painted.
   */
  scheme: 'light' | 'dark';
  /**
   * The label of the image input.
   */
  label: string;
  /**
   * The id of the image input. Its button, which takes focus, has it with `-image-label` appended.
   */
  id: string;
  /**
   * The name the chosen file is posted under.
   */
  name: string;
  /**
   * The id of the save form the file input belongs to.
   */
  form: string;
  /**
   * The address of the stored image, or `null` when none is stored.
   */
  url: string | null;
  /**
   * The file types the input takes, as its `accept` attribute.
   */
  accept: string;
  /**
   * The largest file the input takes, in bytes.
   */
  maxFilesize: number;
  /**
   * The sentence on the size limits, shown under the input and describing it.
   */
  sizeText: string;
  /**
   * Whether an image must be chosen. @default false
   */
  required?: boolean;
  /**
   * The sentence naming the image that has to be added first. While given, the input is disabled, and says so before `sizeText`. @default undefined
   */
  needsImage?: string;
  /**
   * The id of the visible box that says why the image cannot be removed. While given, Remove is blocked and described by that box.
   */
  blockedReasonId?: string;
  /**
   * The error shown at the input, cleared when another image is chosen.
   */
  error?: string;
  /**
   * The ids of further texts that describe the input.
   */
  describedBy?: string;
  /**
   * Called with the chosen image when a file is chosen.
   */
  onChange?: (value: unknown) => void;
  /**
   * The test id of the image input's container.
   */
  testId: string;
  /**
   * The removal of the stored image. While given, a stored image has a Remove. @default undefined
   */
  removal?: BrandingImageRemoval;
};

/**
 * How a branding image is removed: the form that is posted, and what its Remove says and asks.
 */
export type BrandingImageRemoval = {
  /**
   * The form action the removal posts to.
   */
  action: string;
  /**
   * The names and values of the hidden fields the removal posts.
   */
  fields: Record<string, string>;
  /**
   * The text of the Remove button.
   */
  text: string;
  /**
   * The question asked before the removal.
   */
  question: string;
  /**
   * The label of the button that confirms the removal.
   */
  confirmLabel: string;
  /**
   * The test id of the Remove button.
   */
  testId: string;
  /**
   * The enhance callback of the removal form.
   */
  submit: SubmitFunction;
};
