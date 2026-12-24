import type { HTMLAttributes } from 'svelte/elements';
import type { PartnerLogo } from '#lib/contexts/app/appCustomization.type.ts';

export type PartnerLogoStripProps = HTMLAttributes<HTMLUListElement> & {
  /**
   * The partner logos in their order, already resolved for the current locale. Nothing is rendered when the list is empty or absent.
   */
  logos?: Array<PartnerLogo>;
};
