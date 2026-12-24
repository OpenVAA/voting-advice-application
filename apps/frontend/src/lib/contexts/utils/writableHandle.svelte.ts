import type { WritableHandle } from './reactiveHandle.type';

/**
 * Create a rune-shaped read+write handle over a value it holds itself.
 * @param initial - The value `current` answers until the first `set`.
 * @returns The handle; reading `current` inside a tracking scope follows each `set`.
 */
export function writableHandle<TValue>(initial: TValue): WritableHandle<TValue> {
  let value = $state(initial);
  return {
    get current() {
      return value;
    },
    set(v) {
      value = v;
    }
  };
}
