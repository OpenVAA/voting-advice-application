import { unwrapEntity } from './entities';
import type { AppContext } from '#lib/contexts/app/index.ts';

/**
 * Write the header of an `EntityCard` as one line of plain text: the entity's name, its party, its election symbol and, when it is matched, its score. Every text that lists entities outside the app uses this.
 * @param entity - The entity, possibly with its nomination and match.
 * @param t - The translation function.
 */
export function entityText(entity: MaybeWrappedEntityVariant, t: AppContext['t']): string {
  const { entity: naked, nomination, match } = unwrapEntity(entity);
  const { electionSymbol, parentNomination } = nomination ?? {};
  return [
    naked.name,
    parentNomination?.name,
    electionSymbol &&
      t('common.labelAndValue', { label: t(`common.electionSymbol.${naked.type}`), value: electionSymbol }),
    match && t('components.matchScore.scoreAndLabel', { score: match.score })
  ]
    .filter(Boolean)
    .join(', ');
}
