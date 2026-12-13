import type { CanUpdate, HasId, Id } from '../internal';

/**
 * Used to contain `DataObject`s The basic collection type is just an array.
 */
export type Collection<TObject extends Collectable = Collectable> = Array<TObject>;

/**
 * Used to contain `DataObject`s. The mapped collection type is a `Map` where the keys are the ids of the objects.
 */
export type MappedCollection<TObject extends Collectable = Collectable> = Map<Id, TObject>;

/**
 * Any valid child of a `Collection`.
 */
export type Collectable = CanUpdate & HasId;
