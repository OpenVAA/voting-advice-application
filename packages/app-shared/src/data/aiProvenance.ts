import type { AiProvenance } from './customData.type';

/**
 * Whether a stored item is a language model's draft that no administrator has approved. Such an item is never part of the published data.
 * @param item - An argument group, an info section or a term definition, as stored.
 */
export function isAiDraft(item: unknown): boolean {
  const ai = aiProvenanceOf(item);
  return ai !== undefined && ai.approved !== true;
}

/**
 * The provenance an item carries, or `undefined` for an item a person wrote. An `ai` value that is not an object counts as provenance with no approval, so a malformed mark never publishes a text.
 * @param item - An argument group, an info section or a term definition, as stored.
 */
export function aiProvenanceOf(item: unknown): Partial<AiProvenance> | undefined {
  if (typeof item !== 'object' || item === null || !('ai' in item)) return undefined;
  const { ai } = item as { ai: unknown };
  if (ai === undefined || ai === null) return undefined;
  return typeof ai === 'object' ? (ai as Partial<AiProvenance>) : {};
}
