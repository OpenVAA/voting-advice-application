import { untrack } from 'svelte';
import type { Id } from '@openvaa/core';

/** When to mount a question's input anew, for an input that keeps its own selection. */
export interface InputEpoch {
  /** The number to key the input with. */
  readonly current: number;
  /** Tell of a value the input itself gives, `undefined` for a deletion, just before it is written. Not to be called when nothing is written. */
  sending: (value: unknown) => void;
  /** Mount the input anew. */
  raise: () => void;
}

/**
 * Mounts a question's input anew when the stored answer changes to a value the input did not give, such as one edited where the question is shown elsewhere. A change of the question alone leaves the input mounted. Call it once, at component init.
 * @param getQuestionId - Returns the id of the question shown, if any.
 * @param getValue - Returns the value of the stored answer.
 * @param onRaise - Called whenever the input is to be mounted anew.
 */
export function inputEpoch(
  getQuestionId: () => Id | undefined,
  getValue: () => unknown,
  onRaise?: () => void
): InputEpoch {
  let current = $state(0);
  /** The values given and not yet stored, as JSON, because the stored arrays get a new identity on every change. */
  const sent = new Set<string | undefined>();
  let lastId: Id | undefined;
  let lastValue: string | undefined;

  function raise(): void {
    current += 1;
    onRaise?.();
  }

  $effect(() => {
    const id = getQuestionId();
    const value = JSON.stringify(getValue());
    const isSameQuestion = id === lastId;
    const hasChanged = value !== lastValue;
    lastId = id;
    lastValue = value;
    if (!isSameQuestion) sent.clear();
    else if (hasChanged && !sent.delete(value)) untrack(raise);
  });

  return {
    get current() {
      return current;
    },
    sending: (value) => void sent.add(JSON.stringify(value)),
    raise
  };
}
