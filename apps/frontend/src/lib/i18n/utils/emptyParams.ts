/**
 * Wraps message parameters so that reading a parameter that is missing, `null` or `undefined` yields an empty string.
 *
 * The key `then` and symbol keys are read through unchanged, so the wrapped object is never mistaken for a thenable and its iteration behaves as the original's.
 *
 * @param params - The parameters given to a message, if any
 * @returns A read-through proxy over `params` that answers `''` for every absent string key
 */
export function withEmptyDefaults(params?: Record<string, unknown>): Record<string, unknown> {
  return new Proxy(params ?? {}, {
    get(target, key, receiver) {
      const value = Reflect.get(target, key, receiver);
      if (typeof key !== 'string' || key === 'then') return value;
      return value ?? '';
    }
  });
}
