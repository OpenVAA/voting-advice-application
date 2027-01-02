import { REGISTRATION_MODES, SERVED_ENTITY_TYPES } from '@openvaa/app-shared';
import { z } from 'zod';
import { servedTypesOf } from '#lib/admin/settings/settingsForm.ts';
import type { RegistrationMode, ServedEntityType } from '@openvaa/app-shared';
import type { RegistrationValue, SettingValues } from '#lib/admin/settings/settingsForm.ts';

/**
 * The step of getting started that asks who answers the questions, read in the browser and on the server by the same rules. It decides who uses the Contestant App and how they register, among the entity types that some election nominates.
 */

/** Who answers and how each of them registers; `null` for nobody, and no entity type while nothing is chosen. */
export const RegistrationAnswerSchema = z
  .partialRecord(
    z.enum(SERVED_ENTITY_TYPES),
    z.strictObject({ registrationModes: z.array(z.enum(REGISTRATION_MODES)) })
  )
  .nullable();

/** See {@link RegistrationAnswerSchema}. */
export type RegistrationAnswer = RegistrationValue | null;

/** What the answer is chosen from: the entity types some election nominates, and the ways of registering this deployment has. */
export type RegistrationOffer = { types: ReadonlyArray<ServedEntityType>; modes: ReadonlyArray<RegistrationMode> };

/** What is missing of an answer: who answers, or how an entity type registers. */
export type RegistrationError = 'answer' | ServedEntityType;

/**
 * An answer without the entity types and the ways of registering that are not offered.
 * @param answer - The answer.
 * @param offer - See {@link RegistrationOffer}.
 */
export function effectiveRegistration(
  answer: RegistrationAnswer,
  { types, modes }: RegistrationOffer
): RegistrationAnswer {
  if (!answer) return null;
  return Object.fromEntries(
    servedTypesOf(answer)
      .filter((type) => types.includes(type))
      .map((type) => [
        type,
        { registrationModes: modes.filter((mode) => answer[type]!.registrationModes.includes(mode)) }
      ])
  );
}

/**
 * Tell what is missing of an answer, in the order it is asked. While no election nominates anybody, there is nobody to choose.
 * @param answer - The answer.
 * @param offer - See {@link RegistrationOffer}.
 */
export function registrationErrors(answer: RegistrationAnswer, offer: RegistrationOffer): Array<RegistrationError> {
  if (offer.types.length === 0) return ['answer'];
  const effective = effectiveRegistration(answer, offer);
  if (!effective) return [];
  const types = servedTypesOf(effective);
  return types.length === 0 ? ['answer'] : types.filter((type) => effective[type]!.registrationModes.length === 0);
}

/**
 * The app settings the answer decides, by the key of their field. Nobody closes the Contestant App and leaves no way of registering, by which {@link storedRegistration} knows the answer. Somebody does not open a closed app.
 * @param answer - The answer, without errors.
 * @param offer - See {@link RegistrationOffer}.
 * @param stored - Who uses the Contestant App by the settings in effect.
 */
export function registrationSettings(
  answer: RegistrationAnswer,
  offer: RegistrationOffer,
  stored: RegistrationValue | null
): SettingValues {
  if (answer) return { 'contestantApp.servedEntityTypes': effectiveRegistration(answer, offer) };
  const served = servedTypesOf(stored).filter((type) => offer.types.includes(type));
  // The settings take at least one entity type.
  const kept = served.length > 0 ? served : offer.types.slice(0, 1);
  return {
    'access.contestantApp': false,
    'contestantApp.servedEntityTypes': Object.fromEntries(kept.map((type) => [type, { registrationModes: [] }]))
  };
}

/**
 * The answer the settings in effect hold.
 * @param stored - Who uses the Contestant App by the settings in effect.
 * @param saved - Whether the step has been saved. Without it, settings that let nobody register are no answer.
 * @param offer - See {@link RegistrationOffer}.
 */
export function storedRegistration(
  stored: RegistrationValue | null,
  saved: boolean,
  offer: RegistrationOffer
): RegistrationAnswer {
  const answered = servedTypesOf(stored).some((type) => stored![type]!.registrationModes.length > 0);
  if (!answered) return saved ? null : {};
  return effectiveRegistration(stored, offer);
}

/**
 * Whether two answers say the same.
 * @param a - One answer.
 * @param b - The other.
 * @param offer - See {@link RegistrationOffer}.
 */
export function sameRegistration(a: RegistrationAnswer, b: RegistrationAnswer, offer: RegistrationOffer): boolean {
  return JSON.stringify(effectiveRegistration(a, offer)) === JSON.stringify(effectiveRegistration(b, offer));
}
