import type { HTMLAttributes } from 'svelte/elements';

export type OpenAnswerFieldProps = Omit<HTMLAttributes<HTMLDivElement>, 'id' | 'onchange'> & {
  /**
   * The id of the full field, as `Input` takes it. The compact field carries `{id}-compact`.
   */
  id: string;
  /**
   * The label of the field, which the compact field shows as its placeholder.
   */
  label: string;
  /**
   * The open answer: a `LocalizedString`, or a plain string where the field is not multilingual. While it holds no text the compact field is shown.
   */
  value?: LocalizedString | string | null;
  /**
   * Whether the full field holds a text for each locale. @default true
   */
  multilingual?: boolean;
  /**
   * Whether the field is disabled. @default false
   */
  disabled?: boolean;
  /**
   * Set to `true` if using the component on a dark (`base-300`) background. @default false
   */
  onShadedBg?: boolean;
  /**
   * Called with the whole open answer: once with the first text typed into the compact field, and then as the full field reports it, once typing pauses and when the field is left.
   */
  onChange: (value: LocalizedString | string) => void;
  /**
   * The test id of the full field; the compact field's is this followed by `-compact`. @default 'open-answer-field'
   */
  testId?: string;
};
