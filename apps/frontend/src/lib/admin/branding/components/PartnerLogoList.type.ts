import type { HTMLAttributes } from 'svelte/elements';
import type { SubmitFunction } from '$app/forms';
import type { BrandingPartnerLogoSummary } from '../brandingAction.type';

export type PartnerLogoListProps = HTMLAttributes<HTMLDivElement> & {
  /**
   * The stored partner logos, in their order.
   */
  entries: Array<BrandingPartnerLogoSummary>;
  /**
   * The version of the settings row the list was loaded on, posted as `expectedVersion` by every form.
   */
  version: string | null;
  /**
   * The form being submitted, as the page names it: `savePartnerLogo:<id or new>`, `movePartnerLogo:<id>` or `removePartnerLogo:<id>`. Only that entry's control shows it is busy.
   */
  submitting: string | null;
  /**
   * The id of the visible box that says why the partner logos cannot be saved. While given, every control that writes is blocked and described by that box.
   */
  blockedReasonId?: string;
  /**
   * The enhance callback of every form of the list.
   */
  submit: SubmitFunction;
  /**
   * The most partner logos a project may have. Add is disabled, with the reason shown, once the list holds this many.
   */
  max: number;
};
