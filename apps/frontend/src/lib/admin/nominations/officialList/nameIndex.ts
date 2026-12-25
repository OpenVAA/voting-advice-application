import { nameWords } from './normalize';

/** How alike two names are from which they are taken for likely the same person's. */
const LIKELY = 0.5;

/** The shortest word two spellings of which are taken for one. */
const MIN_FUZZY_LENGTH = 4;

export type NameHit = {
  id: string;
  /** From 0 to 1: the share of words the names have in common, a word one letter apart counting less. */
  score: number;
  /** Whether the names have the same words, whatever their order. */
  exact: boolean;
  /** Whether every word of one name, two at least, is in the other: a list that gives all the given names, or a candidate who does. */
  contained: boolean;
};

/**
 * Names found by their words, in any order and with a letter's difference in a word.
 */
export class NameIndex {
  readonly #words = new Map<string, Array<string>>();
  readonly #byForm = new Map<string, Map<string, boolean>>();

  constructor(names: Iterable<{ id: string; name: string }>) {
    for (const { id, name } of names) {
      const words = nameWords(name);
      this.#words.set(id, words);
      for (const word of words)
        for (const form of formsOf(word)) {
          const ids = this.#byForm.get(form);
          if (ids) ids.set(id, ids.get(id) || form === word);
          else this.#byForm.set(form, new Map([[id, form === word]]));
        }
    }
  }

  /** The likely names, the most alike first. */
  find(name: string): Array<NameHit> {
    const words = nameWords(name);
    if (!words.length) return [];
    const scores = new Map<string, { same: number; near: number }>();
    for (const word of words) {
      const hits = new Map<string, boolean>();
      for (const form of formsOf(word))
        for (const [id, whole] of this.#byForm.get(form) ?? []) hits.set(id, hits.get(id) || (whole && form === word));
      for (const [id, same] of hits) {
        const score = scores.get(id) ?? { same: 0, near: 0 };
        score[same ? 'same' : 'near']++;
        scores.set(id, score);
      }
    }
    return [...scores]
      .flatMap(([id, { same, near }]) => {
        const stored = this.#words.get(id)?.length ?? 0;
        const contained = same >= 2 && same === Math.min(stored, words.length);
        const exact = same === words.length && stored === words.length;
        const score = contained || exact ? 1 : (same + near * 0.8) / Math.max(stored, words.length);
        return score >= LIKELY ? [{ id, score, exact, contained }] : [];
      })
      .sort((a, b) => Number(b.exact) - Number(a.exact) || b.score - a.score);
  }

  /** Whether a name and a stored one share a word, allowing a letter's difference. */
  shares(name: string, id: string): boolean {
    return nameWords(name).some((word) => formsOf(word).some((form) => this.#byForm.get(form)?.has(id)));
  }
}

/** A word and, for one long enough, the word without each of its letters: two words with a form in common are at most a letter's change apart, or a swap of two letters. */
function formsOf(word: string): Array<string> {
  if (word.length < MIN_FUZZY_LENGTH) return [word];
  return [...new Set([word, ...Array.from(word, (_, index) => word.slice(0, index) + word.slice(index + 1))])];
}
