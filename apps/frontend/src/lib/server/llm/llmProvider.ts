import { LLMProvider } from '@openvaa/llm';
import { constants } from '#lib/server/constants.ts';
import type { AiProvenance } from '@openvaa/app-shared';

/** The model every AI feature of the Admin App calls, as its provider names it. */
export const LLM_MODEL = 'gpt-4o-mini';

/**
 * The provenance stamped on a text the model wrote now: a draft until an administrator approves it.
 */
export function newAiProvenance(): AiProvenance {
  return { model: LLM_MODEL, generatedAt: new Date().toISOString(), approved: false };
}

/**
 * Get an LLMProvider instance based on env settings.
 */
export function getLLMProvider(): LLMProvider {
  const apiKey = constants.LLM_OPENAI_API_KEY;
  if (!apiKey) {
    throw new Error('Missing LLM_OPENAI_API_KEY in environment');
  }
  return new LLMProvider({
    provider: 'openai',
    apiKey,
    modelConfig: {
      primary: LLM_MODEL,
      useCachedInput: false
    }
  });
}
