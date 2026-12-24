import type { SvelteHTMLElements } from 'svelte/elements';
import type { ResolvedPageHero } from '#lib/contexts/app/appCustomization.type.ts';

export type PageHeroProps = SvelteHTMLElements['figure'] & {
  /**
   * The page's resolved hero. An absent hero shows the emoji. @default undefined
   */
  hero?: ResolvedPageHero;
  /**
   * The page's emoji, from its translation key.
   */
  emoji: string;
};
