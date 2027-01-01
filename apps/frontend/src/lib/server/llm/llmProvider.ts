import { log } from '@openvaa/app-shared';
import { LLMProvider } from '@openvaa/llm';
import { constants } from '#lib/server/constants.ts';
import type { AiProvenance } from '@openvaa/app-shared';
import type { LLMCallRecord, ProviderLimits } from '@openvaa/llm';

/**
 * Get an LLMProvider instance for one job, based on env settings. Amazon Bedrock is called with the server's own AWS credentials, OpenAI with `LLM_OPENAI_API_KEY`.
 *
 * The instance stops at the job's token budget, and each of its calls to a model writes one `llm-call` log line with the job, the project, the model, the token counts, the latency and the outcome, and never a text.
 *
 * @param job - The ids the log lines carry.
 */
export function getLLMProvider(job: { jobId: string; projectId?: string }): LLMProvider {
  const { provider, model } = selectLlm();
  const modelConfig = { primary: model, useCachedInput: false };
  const limits: ProviderLimits = { tokenBudget: selectJobTokenBudget() };
  function onCall(record: LLMCallRecord): void {
    log.info('llm-call', { ...job, provider, ...record });
  }
  if (provider === 'bedrock')
    return new LLMProvider({
      provider,
      region: constants.LLM_BEDROCK_REGION.trim() || DEFAULT_LLM_BEDROCK_REGION,
      modelConfig,
      limits,
      onCall
    });
  const apiKey = constants.LLM_OPENAI_API_KEY;
  if (!apiKey) {
    throw new Error('Missing LLM_OPENAI_API_KEY in environment');
  }
  return new LLMProvider({ provider, apiKey, modelConfig, limits, onCall });
}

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

/**
 * Read a job's token budget from the server's environment.
 *
 * @param value - The value of `LLM_JOB_TOKEN_BUDGET`; an empty value counts as unset.
 * @throws When the value is not a positive whole number.
 */
export function selectJobTokenBudget(value: string = constants.LLM_JOB_TOKEN_BUDGET): number {
  const trimmed = value.trim();
  if (!trimmed) return DEFAULT_LLM_JOB_TOKEN_BUDGET;
  if (!/^[1-9][0-9]{0,11}$/.test(trimmed)) throw new Error('LLM_JOB_TOKEN_BUDGET must be a positive whole number');
  return Number(trimmed);
}

/** The tokens, input and output together, one job may use when `LLM_JOB_TOKEN_BUDGET` is unset. */
export const DEFAULT_LLM_JOB_TOKEN_BUDGET = 2_000_000;

/** The AWS Region Bedrock requests are sent to when `LLM_BEDROCK_REGION` is unset. */
export const DEFAULT_LLM_BEDROCK_REGION = 'eu-north-1';

/**
 * The provenance stamped on a text the model wrote now: a draft until an administrator approves it.
 */
export function newAiProvenance(): AiProvenance {
  return { model: selectLlm().model, generatedAt: new Date().toISOString(), approved: false };
}
