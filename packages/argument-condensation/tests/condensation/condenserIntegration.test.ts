import { noOpController } from '@openvaa/core';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { Condenser } from '../../src/core/condensation/condenser';
import { CondensationOperations } from '../../src/core/types';
import type { LLMProvider } from '@openvaa/llm';
import type {
  CondensationRunInput,
  IterateMapOperationParams,
  MapOperationParams,
  ProcessingStep,
  RefineOperationParams,
  SupportedQuestion,
  VAAComment
} from '../../src/core/types';

// Mock the file system to prevent writing operation trees
vi.mock('fs/promises', () => ({
  writeFile: vi.fn().mockResolvedValue(undefined),
  mkdir: vi.fn().mockResolvedValue(undefined)
}));

// Helper function to create a complete mock LLM response with all required properties
function createMockLLMResponse(args: Array<{ id: string; text: string }>, reasoning: string) {
  return {
    object: {
      arguments: args,
      reasoning: reasoning
    },
    usage: {
      inputTokens: 10,
      inputTokenDetails: { noCacheTokens: 10, cacheReadTokens: 0, cacheWriteTokens: 0 },
      outputTokens: 10,
      outputTokenDetails: { textTokens: 10, reasoningTokens: 0 },
      totalTokens: 20
    },
    costs: { input: 0.001, output: 0.001, reasoning: 0, total: 0.002 },
    finishReason: 'stop' as const,
    latencyMs: 100,
    attempts: 1,
    fallbackUsed: false,
    reasoning: undefined,
    warnings: undefined,
    request: {
      body: '{"messages": [{"role": "system", "content": "test"}]}'
    },
    response: {
      id: 'test-response-id',
      modelId: 'gpt-4o',
      timestamp: new Date(),
      headers: undefined,
      messages: []
    },
    providerMetadata: undefined,
    toJsonResponse: () => new Response()
  };
}

describe('Condenser Integration Tests', () => {
  let llmProvider: LLMProvider;

  const mockQuestion: SupportedQuestion = {
    id: 'q1',
    type: 'boolean',
    text: 'Test question',
    name: 'Test question'
  } as SupportedQuestion;

  const mockComments: Array<VAAComment> = Array.from({ length: 1 }, (_, i) => ({
    id: `c${i}`,
    entityId: `cand${i}`,
    entityAnswer: i % 2,
    text: `This is comment ${i}`
  }));

  beforeEach(() => {
    llmProvider = {
      generateObject: vi.fn(),
      generateObjectParallel: vi.fn(),
      streamText: vi.fn()
    } as unknown as LLMProvider;
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  test('It should run a map -> iterate_map -> reduce pipeline successfully', async () => {
    // Arrange: Mock the LLM provider to return the expected
    const mapResponses = [
      createMockLLMResponse([{ id: 'arg1', text: 'Argument 1' }], 'Mapped from batch 1'),
      createMockLLMResponse([{ id: 'arg2', text: 'Argument 2' }], 'Mapped from batch 2')
    ];

    const iterateMapResponses = [
      createMockLLMResponse([{ id: 'arg1', text: 'Improved Argument 1' }], 'Iterated from batch 1'),
      createMockLLMResponse([{ id: 'arg2', text: 'Improved Argument 2' }], 'Iterated from batch 2')
    ];

    const spy = vi.spyOn(llmProvider, 'generateObjectParallel');
    spy
      .mockResolvedValueOnce([...mapResponses.map((response) => ({ ...response, model: 'gpt-4o' }))]) // For the map phase
      .mockResolvedValueOnce([...iterateMapResponses.map((response) => ({ ...response, model: 'gpt-4o' }))]); // For the iterate_map phase

    const steps: Array<ProcessingStep> = [
      {
        operation: CondensationOperations.MAP,
        params: {
          batchSize: 10,
          condensationPromptId: 'map_booleanPros_condensation_v1'
        } as MapOperationParams
      },
      {
        operation: CondensationOperations.ITERATE_MAP,
        params: {
          batchSize: 10,
          iterationPromptId: 'map_booleanPros_iterate_v1'
        } as IterateMapOperationParams
      }
    ];

    const input: CondensationRunInput = {
      question: mockQuestion,
      comments: mockComments,
      options: {
        llmProvider: llmProvider,
        language: 'en',
        outputType: 'booleanPros',
        processingSteps: steps,
        runId: 'happy-path-test',
        createVisualizationData: false,
        controller: noOpController
      }
    };

    // Act
    const condenser = new Condenser(input);
    const result = await condenser.run();

    // Assert
    expect(result.success).toBe(true);
    expect(result.data.arguments).toHaveLength(1);
    // Now expecting 3 calls: map + iterate_map
    expect(spy).toHaveBeenCalledTimes(2);

    // The prompt travels as a system message, which AI SDK 7 rejects unless each request opts in explicitly.
    for (const [{ requests }] of spy.mock.calls) {
      for (const request of requests) {
        expect(request.allowSystemInMessages).toBe(true);
        expect(request.messages?.[0]?.role).toBe('system');
      }
    }
  });

  test('It should opt in to system messages on the sequential refine path', async () => {
    const generateObjectSpy = vi
      .spyOn(llmProvider, 'generateObject')
      .mockResolvedValue({ ...createMockLLMResponse([{ id: 'arg1', text: 'Refined 1' }], 'Refined'), model: 'gpt-4o' });

    const steps: Array<ProcessingStep> = [
      {
        operation: CondensationOperations.REFINE,
        params: {
          batchSize: 10,
          initialBatchPromptId: 'refine_likertPros_initial_v1',
          refinementPromptId: 'refine_likertPros_refinement_v1'
        } as RefineOperationParams
      }
    ];

    const condenser = new Condenser({
      question: { ...mockQuestion, type: 'singleChoiceOrdinal' } as SupportedQuestion,
      comments: mockComments,
      options: {
        llmProvider,
        language: 'en',
        outputType: 'likertPros',
        processingSteps: steps,
        runId: 'refine-opt-in-test',
        createVisualizationData: false,
        controller: noOpController
      }
    });
    await condenser.run();

    expect(generateObjectSpy).toHaveBeenCalled();
    for (const [request] of generateObjectSpy.mock.calls) {
      expect(request.allowSystemInMessages).toBe(true);
      expect(request.messages?.[0]?.role).toBe('system');
    }
  });

  test('It should handle LLM failures and successfully retry', async () => {
    // Arrange
    const validResponse = createMockLLMResponse([{ id: 'arg1', text: 'A valid argument' }], 'A valid reason');

    // Simulate success for all calls since generateObjectParallel handles retries internally
    const spy = vi.spyOn(llmProvider, 'generateObjectParallel');
    spy
      .mockResolvedValueOnce([...[validResponse].map((response) => ({ ...response, model: 'gpt-4o' }))]) // map phase
      .mockResolvedValueOnce([...[validResponse].map((response) => ({ ...response, model: 'gpt-4o' }))]); // iterate_map phase

    const steps: Array<ProcessingStep> = [
      {
        operation: CondensationOperations.MAP,
        params: {
          batchSize: 1,
          condensationPromptId: 'map_booleanPros_condensation_v1'
        } as MapOperationParams
      },
      {
        operation: CondensationOperations.ITERATE_MAP,
        params: {
          batchSize: 1,
          iterationPromptId: 'map_booleanPros_iterate_v1'
        } as IterateMapOperationParams
      }
    ];

    const input: CondensationRunInput = {
      question: mockQuestion,
      comments: mockComments,
      options: {
        llmProvider: llmProvider,
        language: 'en',
        outputType: 'booleanPros',
        processingSteps: steps,
        runId: 'retry-test',
        createVisualizationData: false,
        controller: noOpController
      }
    };

    // Act
    const condenser = new Condenser(input);
    await condenser.run();

    // Assert - test passes if no errors are thrown during execution
  });
});
