import { createAmazonBedrock } from '@ai-sdk/amazon-bedrock';
import { createGoogle } from '@ai-sdk/google';
import { createOpenAI } from '@ai-sdk/openai';
import { fromNodeProviderChain } from '@aws-sdk/credential-providers';
import { generateObject, NoObjectGeneratedError, streamText } from 'ai';
import { DEFAULT_MAX_OUTPUT_TOKENS, LLMBudgetExceededError } from './provider.types';
import { getFallbackModel } from '../fallbackModels';
import { calculateLLMCost, getModelPricing } from '../utils/costCalculation';
import type { Controller } from '@openvaa/core';
import type { LanguageModelUsage as TokenUsage, Provider, ToolSet } from 'ai';
import type {
  LLMCallRecord,
  LLMObjectGenerationOptions,
  LLMObjectGenerationResult,
  LLMStreamOptions,
  LLMStreamResult,
  ProviderConfig
} from './provider.types';

// TODO: add internal rate limit parsing (parse "Try again in ... etc." from error messages).
// TODO: middleware for centralized rate limiting & usage throttling: track TPM across models & providers, gating users, etc.
// TODO: implement fallback model usage.
// TODO: sending abort request to model provider for long-running calls (e.g. pdf processing etc.).
// TODO: if an error occurs due to object generation failure, we can retry by giving the model the error message.

/** Orchestrates LLM calls with cost calculation, latency tracking, error handling and validation retries */
export class LLMProvider {
  private provider: Provider;
  public config: ProviderConfig;
  public cumulativeCosts: number = 0;
  /** The tokens, input and output together, the calls of this instance have used. */
  public cumulativeTokens: number = 0;

  constructor(config: ProviderConfig) {
    this.config = config;
    this.provider = this.initProvider(config);
  }

  private initProvider(config: ProviderConfig): Provider {
    switch (config.provider) {
      case 'openai':
        return createOpenAI({ apiKey: config.apiKey });
      case 'google':
        return createGoogle({ apiKey: config.apiKey });
      case 'bedrock':
        return createAmazonBedrock({ region: config.region, credentialProvider: fromNodeProviderChain() });
      // Add other providers as needed and update the provider config to support them
      default:
        throw new Error(`Unsupported provider: ${(config as { provider: string }).provider}`);
    }
  }

  /**
   * Generate an object from the LLM
   * @param options - The options for the generate object
   * @returns The generate object result
   *
   * @example
   * ```typescript
   * const result = llmProvider.generateObject({
   *   modelConfig: { primary: 'gpt-4o-mini' },
   *   schema: z.object({ name: z.string() }),
   *   messages: [{ role: 'user', content: 'What is the capital of France?' }]
   * });
   * ```
   */
  async generateObject<TType>(options: LLMObjectGenerationOptions<TType>): Promise<LLMObjectGenerationResult<TType>> {
    const startTime = performance.now();
    const validationRetries = options.validationRetries ?? 1;
    let lastError: unknown; // Throw this if all validation retries fail

    // Loop through validation retries
    for (let attempt = 1; attempt <= validationRetries; attempt++) {
      try {
        // Check if an abort has been requested. Throws AbortError if so.
        options.controller?.checkAbort();
        const model = options.modelConfig?.primary ?? this.config.modelConfig.primary; // TODO: add fallback selection & osv.
        this.refuseOverBudget(model);
        const callStart = performance.now();

        // Generation call which throws on validation failures
        const result = await generateObject({
          model: this.provider.languageModel(model),
          schema: options.schema,
          // Forward every prompt field the options type admits: `system` is the SDK's deprecated alias of `instructions`, and `prompt` and `messages` are mutually exclusive.
          instructions: options.instructions ?? options.system,
          ...(options.prompt !== undefined ? { prompt: options.prompt } : { messages: options.messages ?? [] }),
          // The SDK rejects `role: 'system'` entries in `messages` unless this is set. Keep that safe default and let each caller opt in explicitly, so a caller that forwards a client-supplied message array never inherits the opt-in.
          allowSystemInMessages: options.allowSystemInMessages ?? false,
          temperature: this.temperatureFor(options.temperature),
          maxOutputTokens: options.maxOutputTokens ?? this.config.limits?.maxOutputTokens ?? DEFAULT_MAX_OUTPUT_TOKENS,
          maxRetries: options.maxRetries ?? 3 // Retries for network errors
        }).catch((error) => {
          this.settle(model, 'error', NoObjectGeneratedError.isInstance(error) ? error.usage : undefined, callStart);
          throw error;
        });

        this.settle(model, 'success', result.usage, callStart);

        const costs = this.calculateCosts(model, result.usage);
        this.cumulativeCosts += costs.total; // GenerateMultipleParallel calls this method internally so this tracks its costs as well

        return {
          ...result,
          latencyMs: performance.now() - startTime,
          attempts: attempt,
          costs,
          model,
          fallbackUsed: false
        };
      } catch (error) {
        lastError = error;

        if (error instanceof LLMBudgetExceededError) throw error;

        // Retry on validation failure
        if (NoObjectGeneratedError.isInstance(error)) {
          if (attempt < validationRetries) {
            continue; // Try again
          }
        } else {
          // For other errors (e.g. network, auth), throw immediately. TODO: Handle these errors better.
          throw error;
        }
      }
    }

    // If all validation retries fail, throw an error
    throw new Error(
      `Failed to generate object after ${validationRetries} validation attempts. Last error: ${
        lastError instanceof Error ? lastError.message : String(lastError)
      }`
    );
  }
  /** Generate multiple objects in parallel with validation retries.
   *  Requests are processed in batches of maxConcurrent. Batches are processed in order sequentially, so each batch is as slow as the slowest request in the batch.
   * @param requests - The requests to make
   * @param maxConcurrent - The maximum number of concurrent requests to make
   * @returns The generated objects
   *
   * @example
   * ```typescript
   * const results = await llmProvider.generateObjectParallel({ requests: [{ modelConfig: { primary: 'gpt-4o-mini' }, schema: z.object({ name: z.string() }), messages: [{ role: 'user', content: 'What is the capital of France?' }] }], maxConcurrent: 5 });
   * ```
   */
  async generateObjectParallel<TType>({
    requests,
    maxConcurrent = 5,
    controller
  }: {
    requests: Array<LLMObjectGenerationOptions<TType>>;
    maxConcurrent?: number;
    controller?: Controller;
  }): Promise<Array<LLMObjectGenerationResult<TType>>> {
    // Handle empty input
    if (requests.length === 0) {
      return [];
    }

    const results: Array<LLMObjectGenerationResult<TType>> = [];
    const totalBatches = Math.ceil(requests.length / maxConcurrent);
    let completedBatches = 0;

    for (let i = 0; i < requests.length; i += maxConcurrent) {
      // Take a batch of requests (up to maxConcurrent)
      const batch = requests.slice(i, i + maxConcurrent);

      // Check if an abort has been requested. Throws AbortError if so.
      controller?.checkAbort();

      // Process the batch in parallel
      const batchResults = await Promise.all(batch.map((request) => this.generateObject(request)));
      results.push(...batchResults);

      // Update progress after each batch completes
      completedBatches++;
      if (controller) {
        controller.progress(completedBatches / totalBatches);
      }
    }

    // Check if an abort has been requested. Throws AbortError if so.
    controller?.checkAbort();

    return results;
  }

  // TODO: aborting logic for streaming
  /**
   * Stream text from the LLM
   * @param options - The options for the stream text
   * @returns The stream text result
   *
   * @example
   * ```typescript
   * const result = llmProvider.streamText({
   *   modelConfig: {
   *     primary: 'gpt-4o-mini'
   *   },
   *   messages: [{ role: 'user', content: 'Whats yar favorite meal?' }]
   * });
   * ```
   */
  streamText<TOOLS extends ToolSet | undefined = undefined>(options: LLMStreamOptions<TOOLS>): LLMStreamResult<TOOLS> {
    const startTime = performance.now();
    const model =
      options.modelConfig?.primary ?? getFallbackModel(this.config.provider, options.modelConfig?.primary ?? 'unknown');
    this.refuseOverBudget(model);

    const result = streamText({
      instructions: options.instructions ?? options.system,
      model: this.provider.languageModel(model),
      messages: options.messages ?? [],
      temperature: this.temperatureFor(options.temperature),
      maxOutputTokens: options.maxOutputTokens ?? this.config.limits?.maxOutputTokens ?? DEFAULT_MAX_OUTPUT_TOKENS,
      tools: options.tools,
      stopWhen: options.stopWhen
    });

    // Count and report the call when its usage is known, without blocking the return. The caller meets a failed stream on the result itself, so the rejection is only reported here.
    result.usage.then(
      (usage) => this.settle(model, 'success', usage, startTime),
      () => this.settle(model, 'error', undefined, startTime)
    );

    // Calculate costs asynchronously without blocking the return.
    const costs = result.usage.then((usage) => {
      const callCosts = this.calculateCosts(model, usage);
      this.cumulativeCosts += callCosts.total;
      return callCosts;
    });

    const enhancedResult = Object.assign(result, {
      latencyMs: performance.now() - startTime,
      attempts: 1,
      costs,
      fallbackUsed: false // TODO: add fallback used logic
    });

    return enhancedResult as unknown as LLMStreamResult<TOOLS>; // it is this type, even if TS doesn't believe
  }

  /**
   * Refuse a call that would start with the token budget used up, and report the refusal.
   * @throws {LLMBudgetExceededError} When the instance has a budget and has reached it.
   */
  private refuseOverBudget(model: string): void {
    const budget = this.config.limits?.tokenBudget;
    if (budget === undefined || this.cumulativeTokens < budget) return;
    this.settle(model, 'refused-budget');
    throw new LLMBudgetExceededError(this.cumulativeTokens, budget);
  }

  /**
   * Close one call: count its tokens and hand its record to the configured listener, whose failure never fails the call.
   * @param usage - The tokens the call used, when the provider reported them.
   * @param callStart - When the call was sent. Left out for a call that was never sent.
   */
  private settle(model: string, outcome: LLMCallRecord['outcome'], usage?: TokenUsage, callStart?: number): void {
    const inputTokens = usage?.inputTokens ?? 0;
    const outputTokens = usage?.outputTokens ?? 0;
    this.cumulativeTokens += inputTokens + outputTokens;
    try {
      this.config.onCall?.({
        model,
        outcome,
        inputTokens,
        outputTokens,
        latencyMs: callStart === undefined ? 0 : performance.now() - callStart
      });
    } catch {
      // A listener that throws must not turn a finished call into a failed one.
    }
  }

  /** The temperature sent with a call. The Claude models served through Amazon Bedrock refuse a request that sets a sampling parameter, so none is sent there. */
  private temperatureFor(temperature: number | undefined): number | undefined {
    return this.config.provider === 'bedrock' ? undefined : temperature;
  }

  private calculateCosts(model: string, usage: TokenUsage) {
    const pricing = getModelPricing(this.config.provider, model);
    return calculateLLMCost({
      pricing: pricing ?? { input: 0, output: 0 }, // fallback to zero (TODO: should we do this inside the util?)
      usage: usage,
      useCachedInput: this.config.modelConfig.useCachedInput
    });
  }
}
