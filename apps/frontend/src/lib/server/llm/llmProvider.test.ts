import { describe, expect, it } from 'vitest';
import { selectLlm } from './llmProvider';

describe('selectLlm', () => {
  it('defaults to Amazon Bedrock with the EU inference profile', () => {
    expect(selectLlm({ LLM_PROVIDER: '', LLM_MODEL: '' })).toEqual({
      provider: 'bedrock',
      model: 'eu.anthropic.claude-haiku-5-5'
    });
  });

  it("takes the named provider with that provider's default model", () => {
    expect(selectLlm({ LLM_PROVIDER: ' OpenAI ', LLM_MODEL: '' })).toEqual({
      provider: 'openai',
      model: 'gpt-4o-mini'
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
