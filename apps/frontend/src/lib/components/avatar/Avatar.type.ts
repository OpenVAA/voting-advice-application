import type { Colors, Image } from '@openvaa/data';
import type { SvelteHTMLElements } from 'svelte/elements';

export type AvatarProps = SvelteHTMLElements['figure'] & {
  /**
   * The entity for which to display the avatar, or what of one the avatar shows.
   */
  entity: MaybeWrappedEntityVariant | AvatarSubject;
  /**
   * The size of the avatar. @default 'md'
   */
  size?: 'sm' | 'md';
  /**
   * Whether to link the thumbnail to the full image. @default false
   */
  linkFullImage?: boolean;
};

/**
 * What an avatar shows of an entity, for a page that holds no entity object.
 */
export type AvatarSubject = {
  name: string;
  shortName?: string;
  image?: Image | null;
  color?: Colors | null;
};
