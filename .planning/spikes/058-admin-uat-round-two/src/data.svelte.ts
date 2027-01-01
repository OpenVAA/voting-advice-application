import { LESS_TO_MORE, SETS, UNEVEN } from './sets';
import type { Scale } from './types';

export type Category = { id: string; name: string; type: 'Opinion' | 'Information'; draft: boolean } & Limits;
/** What a category or question is limited to. An empty list is no limit. */
export type Limits = { elections: Array<string>; districts: Array<string>; entities: Array<string> };
export type Question = {
  id: string;
  name: string;
  category: string;
  type: string;
  candidates: number;
  parties: number;
  draft: boolean;
  missing?: string;
  /** What the question is limited to; an empty list is no limit. */
  elections: Array<string>;
  districts: Array<string>;
  entities: Array<string>;
  /** The choices of a scale. */
  scale?: Scale;
};
export type Status = 'visible' | 'draft' | 'hidden';

const CATEGORIES: Array<[string, string, Category['type'], boolean]> = [
  ['economy', 'Economy and taxation', 'Opinion', false],
  ['climate', 'Climate and environment', 'Opinion', false],
  ['school', 'Schools and young people', 'Opinion', false],
  ['health', 'Health and social services', 'Opinion', true],
  ['basic', 'Basic information', 'Information', false]
];
const QUESTIONS: Record<string, Array<[string, string?, string?]>> = {
  economy: [
    ['Taxes on earned income should be cut, even if public services shrink.'],
    ['The state should take on more debt to fund investments.'],
    ['The retirement age should rise with life expectancy.'],
    ['Which taxes would you raise first?', 'Several choices'],
    ['Municipalities should be free to set their own business tax.', 'Scale', 'Finnish'],
    ['Put these areas of spending in order of importance.', 'Preference order']
  ],
  climate: [
    ['Building a new nuclear power plant is good for the climate.'],
    ['Petrol cars should be banned from city centres by 2035.'],
    ['Forests should be felled less than today.'],
    ['Meat should be taxed by its emissions.', 'Scale', 'Swedish'],
    ['How should the national parks be funded?', 'One choice']
  ],
  school: [
    ['Upper secondary education should stay free of charge.'],
    ['Phones should be banned during the school day.'],
    ['The voting age should be lowered to 16 in all elections.'],
    ['Every pupil should learn both national languages.'],
    ['How many pupils should a class have at most?', 'Number'],
    ['Small village schools should be kept open.', 'Scale', 'Finnish and Swedish']
  ],
  health: [
    ['Everybody should see a doctor within a week.'],
    ['Private clinics should provide more of the public care.'],
    ['Therapy should be free for those under 25.'],
    ['The number of hospitals on call should be cut.']
  ],
  basic: [
    ['Year of birth', 'Number'],
    ['Profession', 'Text'],
    ['Languages you speak', 'Several choices'],
    ['Why are you standing for election?', 'Text'],
    ['Link to your campaign page', 'Text']
  ]
};

export const NO_LIMIT: Limits = { elections: [], districts: [], entities: [] };
/** The limits of a few categories. */
const CATEGORY_LIMITS: Record<string, Limits> = {
  climate: { ...NO_LIMIT, districts: ['North', 'East', 'Lakeland'] },
  basic: { ...NO_LIMIT, entities: ['Candidates'] }
};
const categories = () => CATEGORIES.map(([id, name, type, draft]): Category => ({ id, name, type, draft, ...(CATEGORY_LIMITS[id] ?? NO_LIMIT) }));
/** The limits of a few questions, by their number. */
const LIMITS: Record<number, Limits> = {
  5: { ...NO_LIMIT, elections: ['Municipal'] },
  8: { ...NO_LIMIT, elections: ['Municipal'], districts: ['North', 'East'] },
  9: { ...NO_LIMIT, districts: ['North'] },
  17: { ...NO_LIMIT, elections: ['Municipal'], districts: ['North', 'East', 'West'] },
  18: { ...NO_LIMIT, elections: ['Regional'] },
  21: { ...NO_LIMIT, elections: ['Regional'], districts: ['South'] },
  22: { ...NO_LIMIT, entities: ['Candidates'] },
  23: { ...NO_LIMIT, entities: ['Candidates'] },
  24: { ...NO_LIMIT, entities: ['Candidates'] },
  25: { ...NO_LIMIT, entities: ['Candidates'] }
};

/** The scales that are not the usual five steps, by the question's number. */
const SCALES: Record<number, Scale> = { 2: LESS_TO_MORE, 7: SETS[1].choices, 8: SETS[1].choices, 9: SETS[1].choices, 19: LESS_TO_MORE, 21: UNEVEN };
const scaleKey = (scale: Scale) => JSON.stringify(scale.map((c) => [c.label, c.value]));

function questions(): Array<Question> {
  let n = 0;
  return Object.entries(QUESTIONS).flatMap(([category, list]) =>
    list.map(([name, type = 'Scale', missing]) => {
      n++;
      return { id: `q${n}`, name, category, type, candidates: missing ? 0 : 60 + ((n * 37) % 90), parties: missing ? 0 : (n * 5) % 9, draft: !!missing, missing, ...(LIMITS[n] ?? NO_LIMIT), scale: type === 'Scale' ? (SCALES[n] ?? SETS[0].choices) : undefined };
    })
  );
}

const FIRST = 'Aino Elias Helmi Leo Sofia Oliver Venla Onni Linnea Axel Iida Emil Saga Hugo Elsa Nils Kerttu Arvo Signe Otto'.split(' ');
const LAST = 'Korpela Lindholm Mäkinen Sandberg Rantala Nyholm Virta Ekström Salo Forsman Heikkilä Berg Laine'.split(' ');
export const PARTIES = ['Harbour Party', 'Rural Union', 'New Left', 'Civic Alliance', 'Green Future', 'Independents'];
export const DISTRICTS = ['North', 'South', 'East', 'West', 'Capital', 'Coast', 'Harbour', 'Islands', 'Lakeland', 'Lower Valley', 'Midlands', 'Upper Valley'];
export const ENTITIES = ['Candidates', 'Parties'];
export type Contestant = {
  id: string;
  name: string;
  party: string;
  district: string;
  number: number;
  account: 'in' | 'invited' | 'none';
  confirmed: boolean;
  answered: number;
  email: string;
  symbol: string;
  nominationConfirmed: boolean;
  /** The colour of the drawn portrait, or none. */
  portrait?: string;
  /** The address of the chosen picture. */
  picture?: string;
  /** Made up for trying the apps. */
  test?: boolean;
};
export type Party = { id: string; name: string; short: string; color: string; candidates: number; answered: number; account: Contestant['account']; confirmed: boolean; /** The address of the logo. */ picture?: string; /** Made up for trying the apps. */ test?: boolean };
const COLORS = ['#2f6f8f', '#8a5a2b', '#a33b4f', '#5b5f97', '#3c7a4e', '#6b6b6b'];
const parties = (): Array<Party> =>
  PARTIES.map((name, i) => ({ id: `p${i}`, name, short: name.split(' ').map((w) => w[0]).join(''), color: COLORS[i], candidates: 14, answered: (i * 7) % 27, account: i % 3 === 2 ? 'invited' : 'in', confirmed: i !== 4 }));
function contestants(): Array<Contestant> {
  return Array.from({ length: 84 }, (_, i) => {
    const first = FIRST[(i * 7) % FIRST.length];
    const last = LAST[(i * 5 + Math.floor(i / 13)) % LAST.length];
    const account = i % 5 === 0 ? 'none' : i % 3 === 0 ? 'invited' : 'in';
    return {
      id: `c${i}`,
      name: `${last}, ${first}`,
      party: PARTIES[(i * 11) % PARTIES.length],
      district: DISTRICTS[(i * 5) % 12],
      number: 2 + i,
      account,
      confirmed: i % 7 !== 0,
      answered: account === 'in' ? (i * 17) % 27 : 0,
      symbol: String(2 + i),
      nominationConfirmed: i % 7 !== 0,
      portrait: i % 6 === 4 ? undefined : COLORS[(i * 5 + 1) % COLORS.length],
      email: `${first}.${last}@example.org`.toLowerCase().normalize('NFD').replace(/[^a-z.@]/g, '')
    } as Contestant;
  });
}

const some = (n: number, one: string, many: string) => (n ? [`${n} ${n === 1 ? one : many}`] : []);
export const testWords = (parties: number, candidates: number) => [...some(parties, 'test party', 'test parties'), ...some(candidates, 'test candidate', 'test candidates')].join(' and ');

/** How far a test candidate or party is filled in: each holds what those before it do. */
export const FILLED = ['nothing', 'basic', 'nominations', 'most', 'all'] as const;
export type Filled = (typeof FILLED)[number];

class Data {
  categories = $state<Array<Category>>(categories());
  questions = $state<Array<Question>>(questions());
  contestants = $state<Array<Contestant>>(contestants());
  parties = $state<Array<Party>>(parties());
  tests = $derived([...this.parties, ...this.contestants].filter((c) => c.test));
  /** What there is for trying the apps, in words. */
  testText = $derived(testWords(this.parties.filter((p) => p.test).length, this.contestants.filter((c) => c.test).length));
  #made = 0;
  #testParty(answered: number, filled = true): Party {
    const n = ++this.#made;
    return { id: `tp${n}`, name: `Test Party ${this.parties.filter((p) => p.test).length + 1}`, short: `T${n}`, color: filled ? COLORS[(n + 2) % COLORS.length] : COLORS[5], candidates: 0, answered, account: 'none', confirmed: true, test: true };
  }
  #testCandidate(answered: number, filled = true, nominated?: { party: Party; district: string }): Contestant {
    const n = ++this.#made;
    if (nominated?.party.test) nominated.party.candidates++;
    return { id: `tc${n}`, name: `${LAST[(n * 3 + 1) % LAST.length]}, ${FIRST[(n * 3) % FIRST.length]}`, party: nominated?.party.name ?? '', district: nominated?.district ?? '', number: 900 + n, account: 'none', confirmed: true, answered, symbol: String(900 + n), nominationConfirmed: !!nominated, portrait: filled ? COLORS[n % COLORS.length] : undefined, email: '', test: true };
  }
  /** Add parties and, in each constituency, candidates for trying the apps. */
  addTests(parties: number, each: number, answers: 'some' | 'all' | 'none') {
    const answered = (i: number) => (answers === 'all' ? 26 : answers === 'none' ? 0 : i % 3 === 2 ? 9 : 26);
    for (let i = 0; i < parties; i++) this.parties.unshift(this.#testParty(answered(i)));
    const from = parties ? this.parties.slice(0, parties) : this.parties.filter((p) => !p.test);
    const people = Array.from({ length: each * DISTRICTS.length }, (_, i) => this.#testCandidate(answered(i), true, { party: from[(i + Math.floor(i / each)) % from.length], district: DISTRICTS[Math.floor(i / each)] }));
    this.contestants = [...people, ...this.contestants];
  }
  /** Add one candidate or party for trying the Candidate App, filled in up to `filled`. */
  addTest(kind: 'candidate' | 'party', filled: Filled): Contestant | Party {
    const upTo = FILLED.indexOf(filled);
    const answered = [0, 0, 0, 20, 26][upTo];
    if (kind === 'party') {
      this.parties.unshift(this.#testParty(answered, upTo > 0));
      return this.parties[0];
    }
    const party = this.parties.find((p) => p.test) ?? this.parties[0];
    this.contestants.unshift(this.#testCandidate(answered, upTo > 0, upTo > 1 ? { party, district: DISTRICTS[0] } : undefined));
    return this.contestants[0];
  }
  removeTests() {
    this.parties = this.parties.filter((p) => !p.test);
    this.contestants = this.contestants.filter((c) => !c.test);
  }
  status(q: Question): Status {
    return q.draft ? 'draft' : this.categories.find((c) => c.id === q.category)?.draft ? 'hidden' : 'visible';
  }
  /** Put the row or category `id` before the entry at `gap` of the list of heading rows and questions, `cat:` marking a heading. */
  drop(id: string, gap: number, entries: Array<string>) {
    const before = entries.slice(0, gap).filter((e) => e !== id);
    const after = entries.slice(gap).filter((e) => e !== id);
    if (id.startsWith('cat:')) {
      const moved = this.categories.find((c) => `cat:${c.id}` === id)!;
      const at = before.filter((e) => e.startsWith('cat:')).length;
      const rest = this.categories.filter((c) => c !== moved);
      this.categories = [...rest.slice(0, at), moved, ...rest.slice(at)];
      return;
    }
    const heading = before.findLast((e) => e.startsWith('cat:')) ?? entries.find((e) => e.startsWith('cat:'));
    const order = [...before, id, ...after].filter((e) => !e.startsWith('cat:'));
    const byId = new Map(this.questions.map((q) => [q.id, q]));
    if (heading) byId.get(id)!.category = heading.slice(4);
    this.questions = [...order.map((e) => byId.get(e)!), ...this.questions.filter((q) => !order.includes(q.id))];
  }
  /** Move a question one step among those of its category. */
  step(id: string, by: 1 | -1) {
    const q = this.questions.find((x) => x.id === id)!;
    const peers = this.questions.filter((x) => x.category === q.category);
    const other = peers[peers.indexOf(q) + by];
    if (!other) return;
    const a = this.questions.indexOf(q);
    const b = this.questions.indexOf(other);
    [this.questions[a], this.questions[b]] = [other, q];
  }
  /** Every scale in use, the commonest first, with the questions that have it. */
  scales(exceptId = ''): Array<{ choices: Scale; questions: Array<Question> }> {
    const found = new Map<string, { choices: Scale; questions: Array<Question> }>();
    for (const q of this.questions) {
      if (!q.scale || q.id === exceptId) continue;
      const key = scaleKey(q.scale);
      if (!found.has(key)) found.set(key, { choices: q.scale, questions: [] });
      found.get(key)!.questions.push(q);
    }
    return [...found.values()].sort((a, b) => b.questions.length - a.questions.length);
  }
  /** The other questions that have the same scale. */
  peers(id: string, scale: Scale): Array<Question> {
    const key = scaleKey(scale);
    return this.questions.filter((q) => q.id !== id && q.scale && scaleKey(q.scale) === key);
  }
  /** Put a draft copy of a question, without its answers, below it. */
  duplicate(id: string): Question {
    const at = this.questions.findIndex((q) => q.id === id);
    const copy = { ...$state.snapshot(this.questions[at]), id: `${id}-copy${Date.now()}`, name: `${this.questions[at].name} (copy)`, candidates: 0, parties: 0, draft: true };
    this.questions.splice(at + 1, 0, copy);
    return copy;
  }
  reset() {
    this.categories = categories();
    this.questions = questions();
    this.contestants = contestants();
    this.parties = parties();
  }
}
export const data = new Data();
