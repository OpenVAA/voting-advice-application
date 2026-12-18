import { error } from '@sveltejs/kit';
import { createContext } from 'svelte';

/**
 * The `get` and `init` pair of one Svelte context, guarded against use before init and against a second init.
 */
export interface DefinedContext<TContext> {
  /**
   * Return the context set by an ancestor (or the calling component). Must be called during component initialisation.
   * @throws A status-500 error if `init` has not been called above the calling component.
   */
  get(): TContext;
  /**
   * Build the context with `create` and set it for the calling component and its descendants, then return it. Must be called during component initialisation. `create` runs only after the guard, so a second init builds nothing.
   * @param create - Builds the context value.
   * @throws A status-500 error if the context has already been set above or in the calling component.
   */
  init(create: () => TContext): TContext;
}

/**
 * Define a context with a private key and the guarded `get`/`init` pair the context modules expose as `get<Name>Context()` and `init<Name>Context()`.
 * @param name - The context's name as it appears in those function names, e.g. `'App'` for `getAppContext()`. The error messages name both functions.
 */
export function defineContext<TContext>(name: string): DefinedContext<TContext> {
  const [getContext, setContext, hasContext] = createContext<TContext>();
  return {
    get() {
      if (!hasContext()) error(500, `get${name}Context() called before init${name}Context()`);
      return getContext();
    },
    init(create) {
      if (hasContext()) error(500, `init${name}Context() called for a second time`);
      return setContext(create());
    }
  };
}
