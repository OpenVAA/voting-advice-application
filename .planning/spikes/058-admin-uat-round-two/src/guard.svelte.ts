import { SvelteSet } from 'svelte/reactivity';
import { bed } from './bed.svelte';
import type { View } from './knobs';

export type Go = (view: View, id?: string) => void;
export type Outcome = 'saved' | 'conflict' | 'fail';
export type Problem = { fieldId: string; message: string; tab?: string };

/** Every form on screen. The warning about unsaved changes asks this, so no page has a check of its own. */
const open = new SvelteSet<Form<never>>();
export const guard = {
  get dirty() {
    return [...open].some((f) => f.dirty);
  },
  /** Saves every form with changes, and says whether all went well. */
  async save(): Promise<boolean> {
    for (const f of open) if (f.dirty) await f.save();
    return !guard.dirty;
  }
};

/** The one draft of a page: all its fields write here, and the save panel and the warning read it. */
export class Form<T extends object> {
  stored = $state.raw() as T;
  draft = $state() as T;
  saving = $state(false);
  tried = $state(false);
  outcome = $state<Outcome>();
  /** Changes when the draft is replaced, for fields that keep a state of their own. */
  version = $state(0);
  dirty = $derived.by(() => JSON.stringify(this.draft) !== JSON.stringify(this.stored));
  problems = $derived.by((): Array<Problem> => (this.tried ? this.check(this.draft) : []));

  constructor(initial: T, private write: (draft: T) => void, private check: (draft: T) => Array<Problem> = () => []) {
    this.stored = initial;
    this.draft = structuredClone(initial);
    $effect(() => {
      open.add(this as never);
      return () => void open.delete(this as never);
    });
    // A new change takes the place of what the last saving led to.
    $effect(() => {
      if (this.dirty && this.outcome === 'saved') this.outcome = undefined;
    });
  }
  changed(...keys: Array<keyof T>): boolean {
    return keys.some((k) => JSON.stringify(this.draft[k]) !== JSON.stringify(this.stored[k]));
  }
  async save(force = false) {
    this.tried = true;
    this.outcome = undefined;
    if (this.problems.length) return;
    this.saving = true;
    await new Promise((r) => setTimeout(r, 600));
    this.saving = false;
    if (bed.knobs.result !== 'ok' && !force) {
      this.outcome = bed.knobs.result as Outcome;
      return;
    }
    this.stored = $state.snapshot(this.draft) as T;
    this.write($state.snapshot(this.draft) as T);
    this.tried = false;
    this.outcome = 'saved';
  }
  revert() {
    this.draft = structuredClone(this.stored);
    this.tried = false;
    this.outcome = undefined;
    this.version++;
  }
}
