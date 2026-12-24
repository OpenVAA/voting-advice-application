import type { HTMLAttributes } from 'svelte/elements';
import type { PartnerLogo } from '#lib/contexts/app/appCustomization.type.ts';

export type PartnerLogoStripProps = HTMLAttributes<HTMLUListElement> & {
  /**
   * The partner logos in their order, already resolved for the current locale.
   */
  logos: Array<PartnerLogo>;
};
