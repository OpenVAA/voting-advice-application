import { describe, expect, it } from 'vitest';
import { termParts } from './termParts';
import type { AppContext } from '#lib/contexts/app/index.ts';

const t = ((key: string, params: object) => `${key}|${Object.values(params).join('|')}`) as unknown as AppContext['t'];

describe('termParts', () => {
  it('splits the text at the triggers, the longest first', () => {
    const terms = [
      { triggers: ['tax'], title: 'Tax', content: 'A payment' },
      { triggers: ['tax cut (all)'], title: '', content: 'A lower payment' }
    ];
    expect(termParts('A tax and a tax cut (all).', terms, t)).toEqual([
      { text: 'A ' },
      { text: 'tax', definition: 'common.labelAndValue|Tax|A payment' },
      { text: ' and a ' },
      { text: 'tax cut (all)', definition: 'A lower payment' },
      { text: '.' }
    ]);
  });

  it('marks the definition a language model wrote', () => {
    const terms = [{ triggers: ['tax'], title: '', content: 'A payment', ai: { approved: true } }] as never;
    expect(termParts('tax', terms, t)).toContainEqual({ text: 'tax', definition: 'A payment', isAiGenerated: true });
  });

  it('keeps the text whole without terms', () => {
    expect(termParts('A tax', undefined, t)).toEqual([{ text: 'A tax' }]);
    expect(termParts('A tax', [], t)).toEqual([{ text: 'A tax' }]);
  });
});
