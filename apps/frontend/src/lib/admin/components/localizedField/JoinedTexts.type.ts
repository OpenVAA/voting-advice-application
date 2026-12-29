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
  headed?: boolean;
  /**
   * Whether the first locale's input must be filled. @default false
   */
  required?: boolean;
  readonly?: boolean;
  invalid?: boolean;
  maxlength?: number;
  placeholder?: string;
  /**
   * The ids of the texts that describe the inputs.
   */
  describedBy?: string;
  /**
   * The prefix of each input's `data-testid`, `{testIdPrefix}-{locale code}`.
   */
  testIdPrefix?: string;
  onInput?: (code: string, text: string) => void;
  onKeydown?: (event: KeyboardEvent, index: number) => void;
  onPaste?: (event: ClipboardEvent, index: number) => void;
  onclick?: () => void;
};
