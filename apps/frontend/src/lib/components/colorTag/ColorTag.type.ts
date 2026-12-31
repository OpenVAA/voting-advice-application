import type { Colors } from '@openvaa/data';
import type { SvelteHTMLElements } from 'svelte/elements';

export type ColorTagProps = Omit<SvelteHTMLElements['span'], 'color'> & {
  /**
   * The text of the tag.
   */
  text: string;
  /**
   * The colour of the tag's text, or `null` for the default colour. @default undefined
   */
  color?: Colors | null;
  /**
   * An optional suffix to add after the text, e.g. '1/3'. @default undefined
   */
  suffix?: string;
  /**
   * The size of the tag. Use `'sm'` in compact lists. @default 'md'
   */
  size?: 'sm' | 'md';
  /**
   * Set to `true` if using the component on a dark (`base-300`) background. @default false
   */
  onShadedBg?: boolean;
};
