import type { CueNode } from './captions/cue.type';

/**
 * The properties of `CueText`.
 */
export type CueTextProps = {
  /**
   * The cue's node tree, as parsed by `parseCueText`.
   */
  nodes: ReadonlyArray<CueNode>;
};
