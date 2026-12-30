import { describe, expect, it } from 'vitest';
import { DEFAULT_LLM_JOB_TOKEN_BUDGET, DEFAULT_LLM_MODELS, selectJobTokenBudget, selectLlm } from './llmProvider';

describe('selectLlm', () => {
  it('defaults to Amazon Bedrock with the EU inference profile', () => {
    expect(selectLlm({ LLM_PROVIDER: '', LLM_MODEL: '' })).toEqual({
      provider: 'bedrock',
      model: DEFAULT_LLM_MODELS.bedrock
    });
    expect(DEFAULT_LLM_MODELS.bedrock).toMatch(/^eu\./);
  });

  it("takes the named provider with that provider's default model", () => {
    expect(selectLlm({ LLM_PROVIDER: ' OpenAI ', LLM_MODEL: '' })).toEqual({
      provider: 'openai',
      model: DEFAULT_LLM_MODELS.openai
    });
  });

  it('takes the named model', () => {
    expect(selectLlm({ LLM_PROVIDER: 'bedrock', LLM_MODEL: 'eu.anthropic.claude-sonnet-5-6' }).model).toBe(
      'eu.anthropic.claude-sonnet-5-6'
    );
  });

  it('refuses a provider it does not know', () => {
    expect(() => selectLlm({ LLM_PROVIDER: 'mistral', LLM_MODEL: '' })).toThrow('LLM_PROVIDER');
  });
});

describe('selectJobTokenBudget', () => {
  it('answers the default for an unset value', () => {
    expect(selectJobTokenBudget(' ')).toBe(DEFAULT_LLM_JOB_TOKEN_BUDGET);
  });

  it('reads a positive whole number', () => {
    expect(selectJobTokenBudget(' 50000 ')).toBe(50000);
  });

  it.each(['0', '-5', '1.5', 'many'])('refuses %s, naming the variable', (value) => {
    expect(() => selectJobTokenBudget(value)).toThrow('LLM_JOB_TOKEN_BUDGET');
  });
});
