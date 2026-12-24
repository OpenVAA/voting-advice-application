import type { CustomizationValidationIssue } from '@openvaa/app-shared';
import type { Attachment } from 'svelte/attachments';
import type { HTMLAttributes } from 'svelte/elements';
import type { FormStatus } from '#lib/admin/components/formActions/index.ts';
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
   * The outcome of the latest save or action of one partner logo, by its id or `new`: shown above Save while its form is open, else under its buttons. The caller announces it from a live region of its own.
   */
  statusOf?: (id: string) => FormStatus | undefined;
  /**
   * The validation issues of the latest refused save of one partner logo, by its id or `new`, shown in its form while that is open.
   */
  issuesOf?: (id: string) => ReadonlyArray<CustomizationValidationIssue> | undefined;
  /**
   * An attachment of the `<fieldset>` of the open form, attached each time a form opens.
   */
  formAttachment?: Attachment<HTMLFieldSetElement>;
  /**
   * The most partner logos a project may have. Add is disabled, with the reason shown, once the list holds this many.
   */
  max: number;
};
