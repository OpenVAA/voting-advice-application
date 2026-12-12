import type { SvelteHTMLElements } from 'svelte/elements';

export type PosterImageProps = Omit<SvelteHTMLElements['img'], 'src' | 'alt'> & {
  /**
   * The address of the poster.
   */
  src: string;
  /**
   * The address of the poster in the dark colour scheme. When it is not given, `src` is shown in both.
   */
  srcDark?: string | null;
};
