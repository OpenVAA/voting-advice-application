import { DISTRICTS } from './data.svelte';

export type District = { id: string; name: string; short: string; group: string; parent?: string; candidates: number; parties: number; missing?: string };
/** A heading row: one constituency group, or two of which one's constituencies lie inside the other's. `levels`: what one and many of each are called. */
export type Band = { id: string; name: string; held: string; levels: Array<[one: string, many: string]> };

const AREAS: Record<string, string> = {
  Northmark: 'Ashford,Birkdale,Coldwater,Elmsund,Frostby',
  Highland: 'Greyfield,Hartsea,Isthmus,Juniper Bay',
  Eastshore: 'Kingsmoor,Larkhaven,Millbrook,Norrby,Oakstead,Pinewater',
  Capital: 'Queensport,Riverton,Stonebridge',
  Southdale: 'Thornwick,Ulmsted,Valley Cross,Westerby,Yarrow'
};
const bands = (): Array<Band> => [
  { id: 'areas', name: 'Regions & Municipalities', held: 'Regional 2027 in regions, Municipal 2027 in municipalities', levels: [['region', 'regions'], ['municipality', 'municipalities']] },
  { id: 'districts', name: 'Electoral districts', held: 'Parliamentary 2027', levels: [['district', 'districts']] }
];
function rows(): Array<District> {
  let n = 0;
  const make = (name: string, group: string, parent?: string): District => {
    n++;
    return { id: `d${n}`, name, short: name.slice(0, 3).toUpperCase(), group, parent, candidates: (n * 37) % 90, parties: 2 + (n % 5), missing: n % 11 === 0 ? 'Swedish' : undefined };
  };
  const areas = Object.entries(AREAS).flatMap(([region, towns]) => {
    const parent = make(region, 'areas');
    return [parent, ...towns.split(',').map((t) => make(t, 'areas', parent.id))];
  });
  return [...areas, ...DISTRICTS.map((d) => make(d, 'districts'))];
}

const isBand = (key?: string) => key === undefined || key.startsWith('cat:');

class Districts {
  bands = $state(bands());
  rows = $state(rows());
  find(id?: string) {
    return this.rows.find((r) => r.id === id);
  }
  parents(group: string) {
    return this.rows.filter((r) => r.group === group && !r.parent);
  }
  nested(id: string) {
    return this.bands.find((b) => b.id === id)!.levels.length > 1;
  }
  /** Whether the entry `id` may stand before the entry at `gap` of the list of headings and rows. A constituency stays in its group: a larger one moves among the larger ones, with those inside it, and a smaller one to any place under a larger one. */
  allows(id: string, gap: number, entries: Array<string>): boolean {
    if (id.startsWith('cat:')) return isBand(entries[gap]) && entries[gap] !== id;
    const row = this.find(id)!;
    const heading = entries.slice(0, gap).findLast(isBand);
    if (heading !== `cat:${row.group}`) return false;
    if (row.parent) return !isBand(entries[gap - 1]);
    if (!this.nested(row.group)) return true;
    const tops = entries.filter((e) => this.find(e)?.group === row.group && !this.find(e)?.parent);
    const next = entries[gap];
    return (isBand(next) || tops.includes(next)) && (isBand(next) ? undefined : next) !== tops[tops.indexOf(id) + 1];
  }
  drop(id: string, gap: number, entries: Array<string>) {
    const before = entries.slice(0, gap).filter((e) => e !== id);
    if (id.startsWith('cat:')) {
      const moved = this.bands.find((b) => `cat:${b.id}` === id)!;
      const rest = this.bands.filter((b) => b !== moved);
      rest.splice(before.filter(isBand).length, 0, moved);
      this.bands = rest;
      return;
    }
    const row = this.find(id)!;
    if (row.parent) row.parent = before.findLast((e) => !isBand(e) && !this.find(e)?.parent)!;
    const order = [...before, id, ...entries.slice(gap).filter((e) => e !== id)].filter((e) => !isBand(e));
    this.rows = order.map((e) => this.find(e)!);
  }
  /** Those among which a row has its place. */
  peers(row: District) {
    return this.rows.filter((r) => r.group === row.group && r.parent === row.parent);
  }
  step(row: District, by: 1 | -1) {
    const peers = this.peers(row);
    const other = peers[peers.indexOf(row) + by];
    const [a, b] = [this.rows.indexOf(row), this.rows.indexOf(other)];
    [this.rows[a], this.rows[b]] = [other, row];
  }
  move(ids: Array<string>, parent: string) {
    for (const id of ids) this.find(id)!.parent = parent;
  }
  reset() {
    this.bands = bands();
    this.rows = rows();
  }
}
export const districts = new Districts();
