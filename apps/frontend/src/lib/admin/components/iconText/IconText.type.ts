import type { SvelteHTMLElements } from 'svelte/elements';
import type { IconName } from '#lib/components/icon/index.ts';

export type IconTextProps = SvelteHTMLElements['span'] & {
  /**
   * The icon that stands for the text.
   */
  icon: IconName;
  /**
   * The text, always the name of the icon.
   */
  text: string;
  /**
   * More about the text, in the tooltip and to a screen reader only.
   */
  description?: string;
  /**
   * When the text is hidden: `auto` in a narrow table, `icon` always, `full` never. @default 'auto'
   */
  mode?: 'auto' | 'icon' | 'full';
  /**
   * The colour. @default 'secondary'
   */
  tone?: 'secondary' | 'primary' | 'success' | 'warning';
};
