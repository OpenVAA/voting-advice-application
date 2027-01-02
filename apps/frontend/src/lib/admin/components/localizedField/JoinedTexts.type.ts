import type { LocalizedFieldLocale } from './LocalizedField.type';

export type JoinedTextsProps = {
  /**
   * The base of the ids: each input's is `{id}-{locale code}`.
   */
  id: string;
  /**
   * What the texts are of, in every input's name.
   */
  label: string;
  /**
   * The form name the inputs are named after: each is `{name}.{locale code}`.
   */
  name: string;
  /**
   * The locales, one input each, in the order shown.
   */
  locales: ReadonlyArray<LocalizedFieldLocale>;
  /**
   * The text of each locale's input, by locale code.
   */
  values: Partial<Record<string, string>>;
  /**
   * How many of the locales are shown. The inputs of the others are hidden, and posted. @default all
   */
  shown?: number;
  /**
   * Whether each input is a `textarea`. @default false
   */
  multiline?: boolean;
  /**
   * Whether a header row above names the languages while they are side by side, so that the inputs need not. @default false
   */
  hasHeaderRow?: boolean;
  /**
   * Whether the first locale's input must be filled. @default false
   */
  required?: boolean;
  /**
   * Whether the texts can be read but not changed. @default false
   */
  readonly?: boolean;
  /**
   * Whether the inputs are marked invalid, for an error shown elsewhere. @default false
   */
  invalid?: boolean;
  /**
   * The maximum length of each text.
   */
  maxlength?: number;
  /**
   * The text shown in each input while it is empty.
   */
  placeholder?: string;
  /**
   * The ids of the texts that describe the inputs.
   */
  describedBy?: string;
  /**
   * The prefix of each input's `data-testid`, `{testIdPrefix}-{locale code}`.
   */
  testIdPrefix?: string;
  /**
   * Called on every input with the locale's code and its new text.
   */
  onInput?: (code: string, text: string) => void;
  /**
   * Called when a key is pressed in a single-line input, with the index of its locale.
   */
  onKeydown?: (event: KeyboardEvent, index: number) => void;
  /**
   * Called when something is pasted into a single-line input, with the index of its locale.
   */
  onPaste?: (event: ClipboardEvent, index: number) => void;
  /**
   * Called when an input is clicked.
   */
  onclick?: () => void;
};
