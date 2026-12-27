import { afterEach, describe, expect, it, vi } from 'vitest';
import { readTabItem, removeTabItem, writeTabItem } from './tabStorage';

afterEach(() => {
  vi.unstubAllGlobals();
  sessionStorage.clear();
});

describe('tab storage', () => {
  it('reads what was written until it is removed', () => {
    expect(readTabItem('key')).toBeNull();
    writeTabItem('key', 'value');
    expect(readTabItem('key')).toBe('value');
    removeTabItem('key');
    expect(readTabItem('key')).toBeNull();
  });

  function refuse(): never {
    throw new DOMException('Refused', 'SecurityError');
  }

  it.each([
    ['is missing', undefined],
    ['refuses', { getItem: refuse, setItem: refuse, removeItem: refuse }]
  ])('answers null and does nothing where the storage %s', (_case, storage) => {
    vi.stubGlobal('sessionStorage', storage);
    expect(() => writeTabItem('key', 'value')).not.toThrow();
    expect(readTabItem('key')).toBeNull();
    expect(() => removeTabItem('key')).not.toThrow();
  });
});
