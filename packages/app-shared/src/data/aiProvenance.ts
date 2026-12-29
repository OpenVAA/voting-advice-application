import type { AiProvenance } from './customData.type';

/** The lists of a question's `custom_data` a language model may write. An item of them that is an unapproved draft is reviewed by an administrator and is not published. `private.ai_text_items` in the database names the same lists. */
export const AI_WRITTEN_LISTS = ['arguments', 'infoSections', 'terms'] as const;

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
