import { getDefaultLocale } from '#lib/i18n/index.ts';
import { isBlankText, missingRequiredLocale } from '#lib/utils/localizedText.ts';
import type { UserEntity } from '#lib/api/base/dataWriter.type.ts';
import type { IdentityFieldDescriptor } from './entityDescriptor';

/**
 * Why a name field is or is not editable: `editable`, `locked-act-as` while an administrator acts as the entity, `locked-confirmed` for a confirmed entity, and `locked-answers` for an unconfirmed entity while answers are locked and for an entity that is not known.
 */
export type NameState = 'editable' | 'locked-act-as' | 'locked-confirmed' | 'locked-answers';

/**
 * Whether the name fields of an entity can be edited: only for an entity known to be unconfirmed, while answers are not locked. This decides what a page offers; the database refuses a changed name of a confirmed entity whatever the page showed.
 * @param entity - The listed entity, or `undefined` when it is not known.
 * @param answersLocked - Whether answers are locked.
 * @param actAs - Whether an administrator acts as the entity, who edits its names in the Admin App. Default: `false`
 * @returns `true` when the name fields are editable.
 */
export function isNameEditable(
  entity: Pick<UserEntity, 'confirmed'> | undefined,
  answersLocked: boolean,
  actAs = false
): boolean {
  return nameState(entity, answersLocked, actAs) === 'editable';
}

/**
 * The state of every name field of an entity: its first name, last name, name and short name alike. An administrator acting as the entity wins over everything, since the names and the confirmation are edited in the Admin App; then confirmation wins over the answers lock, so a confirmed entity is `locked-confirmed` whether answers are locked or not.
 * @param entity - The listed entity, or `undefined` when it is not known.
 * @param answersLocked - Whether answers are locked.
 * @param actAs - Whether an administrator acts as the entity. Default: `false`
 * @returns The name state.
 */
export function nameState(
  entity: Pick<UserEntity, 'confirmed'> | undefined,
  answersLocked: boolean,
  actAs = false
): NameState {
  if (actAs) return 'locked-act-as';
  if (entity?.confirmed) return 'locked-confirmed';
  if (entity === undefined || answersLocked) return 'locked-answers';
  return 'editable';
}

/**
 * The values of an entity's name fields, by the property each field edits: those held as one text, and those held as an entry for each locale.
 */
export type NameFieldValues = {
  text: Partial<Record<IdentityFieldDescriptor['property'], unknown>>;
  byLocale: Partial<Record<IdentityFieldDescriptor['property'], LocalizedString | null>>;
};

/**
 * Whether a name field lacks the value its rule requires: a blank text for a field that is always required, no entry in the required locale for a field that requires that locale alone. A field that is never required lacks nothing. Whether the rule applies at all is the caller's to decide: a locked name is never required.
 * @param field - The field's property and its rule.
 * @param values - The values of the entity's name fields.
 * @returns `true` when the field's required value is missing.
 */
export function isRequiredNameMissing(
  { property, required }: Pick<IdentityFieldDescriptor, 'property' | 'required'>,
  values: NameFieldValues
): boolean {
  switch (required) {
    case 'always':
      return isBlankText(values.text[property]);
    case 'requiredLocale':
      return missingRequiredLocale(values.byLocale[property], requiredNameLocale());
    case 'never':
      return false;
  }
}

/**
 * The locale a required locale-keyed name must have an entry in: the project's default locale, as `#lib/i18n/index.ts` holds it.
 * @returns The locale code.
 */
export function requiredNameLocale(): string {
  return getDefaultLocale();
}
