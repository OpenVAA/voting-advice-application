import type { AnyEntityVariant } from '@openvaa/data';

/** An entity with only what the components read of whose answer they show. */
export function entityStub(name: string, shortName = name): AnyEntityVariant {
  return { id: name, name, shortName } as AnyEntityVariant;
}
