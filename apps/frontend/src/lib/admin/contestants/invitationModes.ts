import { isRegistrationModeAllowed, REGISTRATION_MODE } from '@openvaa/app-shared';
import { contestantAppClosed } from '#lib/contestant/utils/registrationOffer.ts';
import type { ContestantAppSettingsInput, ContestantInvitationInput, ServedEntityType } from '@openvaa/app-shared';

/** A way of inviting somebody to edit a contestant: by an address or by a registration code. */
export type InvitationMode = ContestantInvitationInput['mode'];

const INVITATION_MODES: ReadonlyArray<InvitationMode> = [REGISTRATION_MODE.Email, REGISTRATION_MODE.Code];

/**
 * The ways of inviting that a project's settings honour for a type of contestant: none while its Contestant App is closed or contestant editing is locked. The database states the same rule and decides.
 * @param settings - The project's settings.
 * @param type - The contestant's type.
 */
export function invitationModes(settings: ContestantAppSettingsInput, type: ServedEntityType): Array<InvitationMode> {
  if (contestantAppClosed(settings)) return [];
  return INVITATION_MODES.filter((mode) => isRegistrationModeAllowed(settings, type, mode));
}
