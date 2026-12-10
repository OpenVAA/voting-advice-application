import type { Id } from '@openvaa/core';

/**
 * The selection and ordering logic shared by the `select-multiple` kind of `Input` and `RankingInput`: a pool of items not yet chosen and the chosen ones, kept in the order the user gives them or in the items' own order.
 *
 * Controlled: it holds no state of its own. `value` is read through a getter and every change goes out through `onChange`, so the owner keeps `value` in a `$state`, a `$bindable` prop or a store.
 */
export class MultiSelection<TItem extends { id: Id }> {
  readonly #items: () => ReadonlyArray<TItem>;
  readonly #value: () => ReadonlyArray<Id> | undefined;
  readonly #onChange: (value: Array<Id>) => void;
  readonly #rules: () => MultiSelectionRules;

  constructor({ items, value, onChange, rules = () => ({}) }: MultiSelectionInit<TItem>) {
    this.#items = items;
    this.#value = value;
    this.#onChange = onChange;
    this.#rules = rules;
  }

  /** The chosen items, in the order of `value` when `ordered`, else in the order of `items`. Ids not among `items` are dropped. */
  readonly selected: Array<TItem> = $derived.by(() => {
    const ids = this.#value() ?? [];
    if (!this.ordered) return this.#items().filter((item) => ids.includes(item.id));
    const byId = new Map(this.#items().map((item) => [item.id, item]));
    return ids.flatMap((id) => byId.get(id) ?? []);
  });

  /** The items not yet chosen, in the order of `items`. */
  readonly pool: Array<TItem> = $derived.by(() => {
    const chosen = new Set(this.#value() ?? []);
    return this.#items().filter((item) => !chosen.has(item.id));
  });

  /** Whether the user gives the order of the chosen items. */
  get ordered(): boolean {
    return !!this.#rules().ordered;
  }

  /** Whether a chosen item can be removed and returned to the pool. */
  get removable(): boolean {
    return this.#rules().removable ?? true;
  }

  /** Whether every item is chosen, so the pool is empty. */
  get complete(): boolean {
    return this.pool.length === 0;
  }

  /** Whether `max` is set and that many items are chosen, so nothing more can be added. */
  get full(): boolean {
    const { max } = this.#rules();
    return max != null && this.selected.length >= max;
  }

  /** The 0-based position of a chosen item, or -1. */
  indexOf(id: Id): number {
    return this.selected.findIndex((item) => item.id === id);
  }

  /**
   * Choose an item from the pool: last when `ordered`, at `index` if given, else in the order of `items`.
   * @returns The position it took, or -1 if it is not in the pool or the selection is `full`.
   */
  add(id: Id, index?: number): number {
    if (!this.pool.some((item) => item.id === id)) return -1;
    if (this.full) return -1;
    const ids = this.selected.map((item) => item.id);
    if (!this.ordered) {
      ids.push(id);
      const sorted = this.#items()
        .map((item) => item.id)
        .filter((itemId) => ids.includes(itemId));
      this.#onChange(sorted);
      return sorted.indexOf(id);
    }
    const at = clamp(index ?? ids.length, 0, ids.length);
    ids.splice(at, 0, id);
    this.#onChange(ids);
    return at;
  }

  /** Return every chosen item to the pool, regardless of `removable`: starting over is allowed where single items cannot be removed. */
  clear(): void {
    if (this.selected.length === 0) return;
    this.#onChange([]);
  }

  /**
   * Return a chosen item to the pool. Does nothing unless `removable`.
   * @returns Whether it was removed.
   */
  remove(id: Id): boolean {
    if (!this.removable || this.indexOf(id) < 0) return false;
    this.#onChange(this.selected.filter((item) => item.id !== id).map((item) => item.id));
    return true;
  }

  /**
   * Move a chosen item to `index`, shifting the others. Does nothing unless `ordered`.
   * @returns The position it took, or -1 if it did not move.
   */
  move(id: Id, index: number): number {
    const from = this.indexOf(id);
    if (!this.ordered || from < 0) return -1;
    const ids = this.selected.map((item) => item.id);
    const to = clamp(index, 0, ids.length - 1);
    if (to === from) return -1;
    ids.splice(from, 1);
    ids.splice(to, 0, id);
    this.#onChange(ids);
    return to;
  }

  /** Move a chosen item by `delta` places: -1 is up. */
  moveBy(id: Id, delta: number): number {
    const from = this.indexOf(id);
    return from < 0 ? -1 : this.move(id, from + delta);
  }
}

/** How a `MultiSelection` behaves. */
export type MultiSelectionRules = {
  /** Whether the user gives the order. Otherwise the chosen items follow `items`. @default false */
  ordered?: boolean;
  /** Whether a chosen item can be returned to the pool. @default true */
  removable?: boolean;
  /** The most items that can be chosen; `add` stops there. @default undefined, no limit */
  max?: number;
};

/** The constructor argument of `MultiSelection`. */
export type MultiSelectionInit<TItem> = {
  /** Every item, in their own order. */
  items: () => ReadonlyArray<TItem>;
  /** The chosen ids, read on every access. */
  value: () => ReadonlyArray<Id> | undefined;
  /** Called with the new chosen ids; the owner stores them. */
  onChange: (value: Array<Id>) => void;
  /** How the selection behaves, read on every access. @default no rules: unordered, removable, no limit */
  rules?: () => MultiSelectionRules;
};

function clamp(n: number, min: number, max: number): number {
  return Math.min(Math.max(n, min), max);
}
