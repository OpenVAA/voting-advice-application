/**
 * The same state with some of its methods replaced: everything else, its reactive getters included, is read from the state itself.
 * @param state - The state, which the caller keeps for those who may change it directly.
 * @param acts - The methods in their place, such as ones that call a Command.
 */
export function actingThrough<TState extends object>(state: TState, acts: Partial<TState>): TState {
  return new Proxy(state, {
    get: (target, key) => (Object.hasOwn(acts, key) ? Reflect.get(acts, key) : Reflect.get(target, key))
  });
}
