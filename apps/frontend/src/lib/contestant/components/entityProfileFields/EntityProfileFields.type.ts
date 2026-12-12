import type { ServedEntityType } from '@openvaa/app-shared';
import type { Image } from '@openvaa/data';
import type { Snippet } from 'svelte';
import type { SvelteHTMLElements } from 'svelte/elements';
import type { IdentityFieldDescriptor } from '#lib/contestant/utils/entityDescriptor.ts';

/**
 * The values of an entity's name fields: a candidate's first and last name as text, an organization's name and short name by locale.
 */
export type EntityProfileFieldValues = {
  text: { firstName?: string; lastName?: string };
  byLocale: { name?: LocalizedString; shortName?: LocalizedString };
};

/**
 * The props of `EntityProfileFields`. The `color` attribute of a `<div>` is left out: the prop of that name is the colour field.
 */
export type EntityProfileFieldsProps = Omit<SvelteHTMLElements['div'], 'color'> & {
  /**
   * The entity type whose fields are rendered, which selects its descriptor: a candidate's first and last name, or an organization's name and short name by locale, its logo and its colour.
   */
  type: ServedEntityType;
  /**
   * The values the name fields show.
   */
  values: EntityProfileFieldValues;
  /**
   * Whether the name fields can be edited. Locked fields are disabled, show no help line and are never marked as required.
   */
  nameEditable: boolean;
  /**
   * The locale a required name that is held by locale must have an entry in, while the names are editable. @default the project's default locale
   */
  requiredLocale?: string;
  /**
   * The id of the element that describes the name fields, such as a sentence saying why they are locked. @default undefined
   */
  nameNoteId?: string;
  /**
   * Called with the edited field's property and its new value when a name field changes. A multilingual field hands over the object it edits in place.
   */
  onNameChange: (property: IdentityFieldDescriptor['property'], value: unknown) => void;
  /**
   * The colour field: its stored value, its change callback, whether it is locked, and a callback told the field's inline error whenever it changes: set while the field holds an entry it refused, which `onChange` is not given, and `undefined` otherwise. Rendered only when given and the type is offered a colour. @default undefined
   */
  color?: {
    value: string | null | undefined;
    onChange: (value: unknown) => void;
    locked?: boolean;
    onErrorChange?: (error: string | undefined) => void;
  };
  /**
   * The image field: its value, its change callback, whether it is locked and a control rendered before its upload button. Rendered only when given. @default undefined
   */
  image?: { value: Image | null | undefined; onChange: (value: unknown) => void; locked?: boolean; action?: Snippet };
  /**
   * Further rows of the group the single-line name fields are in, such as locked info questions. Pass it only when it renders rows: a group is rendered for it even when the type has no single-line name field. @default undefined
   */
  lockedRows?: Snippet;
  /**
   * The element around the name fields, which renders the snippet it is given. Without it, the fields are rendered in the component's own `<div>`. @default undefined
   */
  identityFrame?: Snippet<[Snippet]>;
  /**
   * The element around the image and colour fields, which renders the snippet it is given. Given together with `identityFrame`. @default undefined
   */
  editableFrame?: Snippet<[Snippet]>;
  /**
   * A prefix added to every test id the fields carry, so that two instances on one page do not share them. @default ''
   */
  testIdPrefix?: string;
};
