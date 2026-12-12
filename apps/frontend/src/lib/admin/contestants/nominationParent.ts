import { requestedParentName } from '@openvaa/app-shared';
import { translate } from '#lib/i18n/index.ts';
import type { NominationPanelElement } from '@openvaa/app-shared';

/**
 * The name of a nomination's parent as the contestant page shows it: the parent's name, or the name the contestant asked for while the parent is requested.
 * @param nomination - The nomination, as the nominations panel reads it.
 * @param locale - The locale the parent's name is shown in.
 * @returns The name, or an empty text when there is none.
 */
export function parentName(nomination: NominationPanelElement, locale: string | null | undefined): string {
  if (nomination.parent) return translate(nomination.parent.name, locale);
  return nomination.parent_status === 'requested' ? requestedParentName(nomination.custom_data) : '';
}
