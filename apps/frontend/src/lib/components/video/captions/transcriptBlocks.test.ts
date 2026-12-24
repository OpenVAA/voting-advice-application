import { describe, expect, it } from 'vitest';
import { cueNodesToText } from './cueText';
import { buildTranscriptBlocks } from './transcriptBlocks';
import type { Cue, CueNode } from './cue.type';

/**
 * Specification for the transcript built from cues: one block per paragraph, a cue ending in a dash continuing into the next.
 */
function cue(start: number, nodes: Array<CueNode>): Cue {
  return { start, end: start + 1, nodes, placement: 'bottom' };
}

function text(value: string): CueNode {
  return { type: 'text', text: value };
}

function blockTexts(cues: Array<Cue>): Array<string> {
  return buildTranscriptBlocks(cues).map(cueNodesToText);
}

describe('buildTranscriptBlocks', () => {
  it('returns no blocks for no cues', () => {
    expect(buildTranscriptBlocks([])).toEqual([]);
  });

  it('gives one block per cue', () => {
    expect(blockTexts([cue(1, [text('One')]), cue(2, [text('Two')])])).toEqual(['One', 'Two']);
  });

  it('joins a cue ending in a dash with the next one', () => {
    expect(blockTexts([cue(1, [text('Hello -')]), cue(2, [text('world')])])).toEqual(['Hello world']);
  });

  it.each(['-', '–', '—'])('treats %s as a continuation dash', (dash) => {
    expect(blockTexts([cue(1, [text(`a${dash}`)]), cue(2, [text('b')]), cue(3, [text('c')])])).toEqual(['a b', 'c']);
  });

  it('chains several continuations into one block', () => {
    expect(blockTexts([cue(1, [text('a -')]), cue(2, [text('b -')]), cue(3, [text('c')])])).toEqual(['a b c']);
  });

  it('emits an unfinished continuation', () => {
    expect(blockTexts([cue(1, [text('One')]), cue(2, [text('Unfinished -')])])).toEqual(['One', 'Unfinished']);
  });

  it('keeps markup nodes in the block', () => {
    const blocks = buildTranscriptBlocks([
      cue(1, [text('Hello '), { type: 'i', children: [text('dear -')] }]),
      cue(2, [{ type: 'b', children: [text('world')] }])
    ]);
    expect(blocks).toHaveLength(1);
    expect(blocks[0]).toEqual([
      text('Hello '),
      { type: 'i', children: [text('dear')] },
      text(' '),
      { type: 'b', children: [text('world')] }
    ]);
  });

  it('does not change the cues it reads', () => {
    const cues = [cue(1, [text('Hello -')]), cue(2, [text('world')])];
    const copy = structuredClone(cues);
    buildTranscriptBlocks(cues);
    expect(cues).toEqual(copy);
  });
});
