import { aiProvenanceOf } from '@openvaa/app-shared';
import { escapeRegExp } from '#lib/utils/regexp.ts';
import type { TermDefinition } from '@openvaa/app-shared';
import type { AppContext } from '#lib/contexts/app/index.ts';

/**
 * Split a text at the triggers of the terms defined for it.
 * @param text - The text
 * @param terms - The term definitions, if any
 * @param t - The translation function, which joins a term's title to its definition
 * @returns The parts in order, those that are a term's trigger with its definition and whether a language model wrote it. Joined, their texts are the original one.
 */
export function termParts(
  text: string,
  terms: ReadonlyArray<TermDefinition> | undefined,
  t: AppContext['t']
): Array<{ text: string; definition?: string; isAiGenerated?: boolean }> {
  if (!terms?.length) return [{ text }];
  const triggers = terms
    .flatMap((term) => term.triggers ?? [])
    .sort((a, b) => b.length - a.length)
    .map(escapeRegExp);
  if (!triggers.length) return [{ text }];
  return text.split(new RegExp(`(${triggers.join('|')})`)).map((part) => {
    const term = terms.find((term) => term.triggers?.includes(part));
    if (!term?.content) return { text: part };
    return {
      text: part,
      definition: term.title ? t('common.labelAndValue', { label: term.title, value: term.content }) : term.content,
      ...(aiProvenanceOf(term) && { isAiGenerated: true })
    };
  });
}
