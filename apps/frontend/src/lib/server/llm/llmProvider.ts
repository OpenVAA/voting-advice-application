import { LLMProvider } from '@openvaa/llm';
import { constants } from '#lib/server/constants.ts';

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
      primary: 'gpt-4o-mini',
      useCachedInput: false
    }
  });
}
