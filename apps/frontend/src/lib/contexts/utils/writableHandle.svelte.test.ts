/**
 * `writableHandle`: a handle that holds its own value, replaces it through `set` and is followed by an effect reading `current`.
 */

import { flushSync } from 'svelte';
import { describe, expect, it } from 'vitest';
import { writableHandle } from './writableHandle.svelte';

describe('writableHandle', () => {
  it('answers the initial value until one is set', () => {
    const handle = writableHandle<string | undefined>(undefined);

    expect(handle.current).toBeUndefined();
    handle.set('a');
    expect(handle.current).toBe('a');
  });

  it('is followed by an effect that reads it, also through a spread copy of its owner', () => {
    const owner = { handle: writableHandle('a') };
    const copy = { ...owner };
    const seen = new Array<string>();
    const cleanup = $effect.root(() => {
      $effect(() => {
        seen.push(copy.handle.current);
      });
    });
    flushSync();

    owner.handle.set('b');
    flushSync();

    expect(seen).toEqual(['a', 'b']);
    cleanup();
  });

  it('returns a function it holds as it was given', () => {
    function opener(): void {}
    const handle = writableHandle<(() => void) | undefined>(undefined);

    handle.set(opener);
    expect(handle.current).toBe(opener);
  });
});
