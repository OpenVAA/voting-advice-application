import type { EntityRef } from './views';

/**
 * What the controller decides on. Each member is a value its caller has already read; a member left `undefined` has not been read yet, and the controller then decides as far as the other facts reach.
 */
export type ContestantFacts = {
  /** Whether the caller has a session. */
  readonly signedIn: boolean;
  /** Which registration the project offers. */
  readonly registration?: { readonly any: boolean; readonly code: boolean };
  /** What the entry flow holds in the browser's memory. Never known to the server. */
  readonly entry?: { readonly code: 'none' | 'valid' | 'used'; readonly linkRequest: boolean };
  /** The caller as an administrator of the project: not one, one with nothing to edit here, one serving an entity, or one refused that. */
  readonly admin?:
    | { readonly kind: 'none' }
    | { readonly kind: 'only' }
    | { readonly kind: 'actsAs'; readonly entity: EntityRef }
    | { readonly kind: 'refused'; readonly entity: EntityRef };
  /** The first gate the user must pass, as the gate list answers, or `null`. */
  readonly gate?: string | null;
  /** The entities the user edits; `null` when the list could not be read. */
  readonly entities?: ReadonlyArray<EntityRef> | null;
  /** The entity that has been read. */
  readonly entity?: EntityFacts;
};

export type EntityFacts = {
  readonly ref: EntityRef;
  /** Whether the entity's data was read, could not be read, or does not exist. */
  readonly read: 'ok' | 'failed' | 'missing';
  readonly hasNomination?: boolean;
  /** Whether the nomination editor lets the entity in. */
  readonly editorOpen?: boolean;
  /** Whether every required answer is given. */
  readonly previewOpen?: boolean;
};

export function sameEntity(a: EntityRef | undefined, b: EntityRef | undefined): boolean {
  return !!a && !!b && a.type === b.type && a.id === b.id;
}
