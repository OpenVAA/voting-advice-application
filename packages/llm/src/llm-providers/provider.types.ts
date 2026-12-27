import type { Controller } from '@openvaa/core';
import type {
  GenerateObjectResult,
  LanguageModelCallOptions,
  Prompt,
  RequestOptions,
  StopCondition,
  StreamTextResult,
  ToolSet
} from 'ai';
import type { z } from 'zod';
import type { LLMCosts, ModelPricing } from '../utils/costCalculation.type';

// Vercel AI SDK defines their types similarly with Prompt and the call settings (LanguageModelCallOptions and RequestOptions) as base types.
// For streamText, for example, they define its params as Prompt & CallSetting & 20-ish other params that are defined explicitly, not inside any type. We do the same here by cherry-picking the explicit params from Vercel's StreamText. In addition to copying their existing params to our own LLMStreamOptions type, we also add our own params that are not in Vercel's type.
// These types are here to facilitate LLM-related functionality that is not supported by Vercel's AI SDK. Namely, cost calculation, latency tracking and validation failure retries.

// ------------------------------------------------------------
// COMMON
// ------------------------------------------------------------

// TODO: check that model pricing is internally handled and that it is required only if we don't have up-to-date info on the specific model. Also we need separate config for fallback model.
export interface LLMModelConfig {
  primary: string;
  fallback?: string;
  tpmLimit?: number;
  pricing?: ModelPricing;
  useCachedInput?: boolean;
}

/** A provider called with an API key of the deployment's own account with it. */
export interface KeyedProviderConfig {
  provider: 'openai' | 'google';
  apiKey: string;
  modelConfig: LLMModelConfig;
}

/** Amazon Bedrock, called with the AWS credentials of the environment (a task role, a profile or the standard variables) and never with a key held here. */
export interface BedrockProviderConfig {
  provider: 'bedrock';
  /** The AWS Region the requests are sent to. With a geographic inference profile as the model, such as `eu.anthropic.claude-haiku-5-5`, the request is processed in a Region of that geography. */
  region: string;
  modelConfig: LLMModelConfig;
}

/** An LLM provider orchestrates LLM calls. This configures how the LLM provider will be used. */
export type ProviderConfig = KeyedProviderConfig | BedrockProviderConfig;

export interface LLMCallMetadata {
  latencyMs: number;
  attempts: number;
  costs: LLMCosts;
  model: string;
  fallbackUsed?: boolean;
  // nånting annat som behövs?
}

/** The model-facing and transport call settings shared by the SDK's generation functions. */
type CallSettings = LanguageModelCallOptions & Omit<RequestOptions, 'timeout'>;

// ------------------------------------------------------------
// OBJECT GENERATION
// ------------------------------------------------------------

export type LLMObjectGenerationOptions<TType> = Prompt &
  Omit<CallSettings, 'stopSequences'> & {
    schema: z.ZodSchema<TType>; // Support only Zod schemas for now
    /** Validation retries are not internally handled by the Vercel AI SDK, so we need to handle it here. Defaults to 1. */
    validationRetries?: number;
    controller?: Controller;
    modelConfig?: LLMModelConfig;
  };

export type LLMObjectGenerationResult<TType> = GenerateObjectResult<TType> & LLMCallMetadata;
// ------------------------------------------------------------
// STREAM
// ------------------------------------------------------------

export type LLMStreamOptions<TOOLS extends ToolSet | undefined = undefined> = Prompt &
  Partial<CallSettings> & {
    tools?: TOOLS;
    modelConfig?: LLMModelConfig;
    controller?: Controller;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    stopWhen?: StopCondition<any>; // Vercel doesn't support typing this, so we won't either
  };

export interface LLMStreamResult<TOOLS extends ToolSet | undefined = undefined>
  extends StreamTextResult<NonNullable<TOOLS>, Record<string, unknown>, never>, Omit<LLMCallMetadata, 'costs'> {
  // Override costs to be a Promise since stream results are immediately available
  costs: Promise<LLMCosts>;
}
