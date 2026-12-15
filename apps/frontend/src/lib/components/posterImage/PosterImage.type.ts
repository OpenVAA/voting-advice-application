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
  /**
   * The description of the poster, for a poster that carries content. When it is absent or empty, the poster is decorative.
   */
  alt?: string | null;
};
