import { LLMProvider } from '@openvaa/llm';
import { constants } from '#lib/server/constants.ts';
import type { AiProvenance } from '@openvaa/app-shared';

/** The providers the AI features of the Admin App can call. */
export const LLM_PROVIDERS = ['bedrock', 'openai'] as const;

/** One of {@link LLM_PROVIDERS}. */
export type LlmProviderName = (typeof LLM_PROVIDERS)[number];

/** The provider used when `LLM_PROVIDER` is unset: Amazon Bedrock, whose requests an EU inference profile keeps in the EU. */
export const DEFAULT_LLM_PROVIDER: LlmProviderName = 'bedrock';

/** The model used when `LLM_MODEL` is unset, as each provider names it. Bedrock's is an EU inference profile, which processes a request in an AWS Region of the EU only. */
export const DEFAULT_LLM_MODELS: Record<LlmProviderName, string> = {
  bedrock: 'eu.anthropic.claude-haiku-5-5',
  openai: 'gpt-4o-mini'
};

/** The AWS Region Bedrock requests are sent to when `LLM_BEDROCK_REGION` is unset. */
export const DEFAULT_LLM_BEDROCK_REGION = 'eu-north-1';

/** The provider and the model the environment selects. */
export type LlmSelection = { provider: LlmProviderName; model: string };

/**
 * Read the provider and the model from the server's environment.
 *
 * @param env - The values of `LLM_PROVIDER` and `LLM_MODEL`; an empty value counts as unset.
 * @throws When `LLM_PROVIDER` names a provider outside {@link LLM_PROVIDERS}.
 */
export function selectLlm(env: { LLM_PROVIDER: string; LLM_MODEL: string } = constants): LlmSelection {
  const name = env.LLM_PROVIDER.trim().toLowerCase() || DEFAULT_LLM_PROVIDER;
  const provider = LLM_PROVIDERS.find((known) => known === name);
  if (!provider) throw new Error(`LLM_PROVIDER must be one of ${LLM_PROVIDERS.join(', ')}`);
  return { provider, model: env.LLM_MODEL.trim() || DEFAULT_LLM_MODELS[provider] };
}

/**
 * The provenance stamped on a text the model wrote now: a draft until an administrator approves it.
 */
export function newAiProvenance(): AiProvenance {
  return { model: selectLlm().model, generatedAt: new Date().toISOString(), approved: false };
}

/**
 * Get an LLMProvider instance based on env settings. Amazon Bedrock is called with the server's own AWS credentials, OpenAI with `LLM_OPENAI_API_KEY`.
 */
export function getLLMProvider(): LLMProvider {
  const { provider, model } = selectLlm();
  const modelConfig = { primary: model, useCachedInput: false };
  if (provider === 'bedrock')
    return new LLMProvider({
      provider,
      region: constants.LLM_BEDROCK_REGION.trim() || DEFAULT_LLM_BEDROCK_REGION,
      modelConfig
    });
  const apiKey = constants.LLM_OPENAI_API_KEY;
  if (!apiKey) {
    throw new Error('Missing LLM_OPENAI_API_KEY in environment');
  }
  return new LLMProvider({ provider, apiKey, modelConfig });
}
