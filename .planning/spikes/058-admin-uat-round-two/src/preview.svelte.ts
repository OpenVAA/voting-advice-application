import type { Contestant, Party } from './data.svelte';

/** Where the Preview button rests: a side, and a share of the height. Kept for the visit. */
export const place = $state<{ side: 'start' | 'end'; height: number; top: number }>({ side: 'end', height: 0.7, top: 56 });
/** The test candidate or party the Candidate App is previewed as. */
export const as = $state<{ name: string }>({ name: '' });

export type PreviewLink = { id: number; name: string; /** The candidate or party it signs in as; none for the Voter App. */ whom?: string; until: Date; opened: number };
class Links {
  all = $state<Array<PreviewLink>>([]);
  #made = 0;
  add(name: string, days: number, whom?: string) {
    const until = new Date(2027, 0, 1 + days);
    this.all.unshift({ id: ++this.#made, name, whom, until, opened: 0 });
  }
  withdraw(id: number) {
    this.all = this.all.filter((l) => l.id !== id);
  }
  /** A test candidate's links go with them. */
  withdrawTests() {
    this.all = this.all.filter((l) => !l.whom);
  }
}
export const links = new Links();
export const day = (d: Date) => d.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
export const named = (r: Contestant | Party) => ('short' in r ? r.name : r.name.split(', ').reverse().join(' '));
