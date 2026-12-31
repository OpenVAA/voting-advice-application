import { unwrapEntity } from '#lib/utils/entities.ts';
import type { MaybeWrappedEntity } from '@openvaa/core';
import type { AnyEntityVariant, Colors } from '@openvaa/data';

/**
 * An entity whose answer is shown beside the voter's.
 */
export type Answerer = {
  /**
   * The entity, which names the answerer.
   */
  entity: AnyEntityVariant;
  /**
   * The colour of the answerer's marker, dark enough for white text. The entity's own colour is used without it. @default undefined
   */
  color?: Colors;
  /**
   * Whether the answerer has commented on the answer, which a dot beside the marker shows. @default false
   */
  commented?: boolean;
};

/**
 * An entity as an answerer, in its own colour or else in that of the nearest nomination it was nominated under, such as a candidate's party.
 */
export function entityAnswerer(maybeWrapped: MaybeWrappedEntity<AnyEntityVariant>): Answerer {
  const { entity, nomination } = unwrapEntity(maybeWrapped);
  const color = nomination ? nomination.nearestColor : entity.color;
  return { entity, color: color ?? undefined };
}
