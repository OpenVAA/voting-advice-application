export type Category = { id: string; name: string; type: 'Opinion' | 'Information'; draft: boolean };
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

type Limits = Pick<Question, 'elections' | 'districts' | 'entities'>;
const NO_LIMIT: Limits = { elections: [], districts: [], entities: [] };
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

function questions(): Array<Question> {
  let n = 0;
  return Object.entries(QUESTIONS).flatMap(([category, list]) =>
    list.map(([name, type = 'Scale', missing]) => {
      n++;
      return { id: `q${n}`, name, category, type, candidates: missing ? 0 : 60 + ((n * 37) % 90), parties: missing ? 0 : (n * 5) % 9, draft: !!missing, missing, ...(LIMITS[n] ?? NO_LIMIT) };
    })
  );
}

const FIRST = 'Aino Elias Helmi Leo Sofia Oliver Venla Onni Linnea Axel Iida Emil Saga Hugo Elsa Nils Kerttu Arvo Signe Otto'.split(' ');
const LAST = 'Korpela Lindholm Mäkinen Sandberg Rantala Nyholm Virta Ekström Salo Forsman Heikkilä Berg Laine'.split(' ');
export const PARTIES = ['Harbour Party', 'Rural Union', 'New Left', 'Civic Alliance', 'Green Future', 'Independents'];
export const DISTRICTS = ['North', 'South', 'East', 'West'];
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
};
function contestants(): Array<Contestant> {
  return Array.from({ length: 84 }, (_, i) => {
    const first = FIRST[(i * 7) % FIRST.length];
    const last = LAST[(i * 5 + Math.floor(i / 13)) % LAST.length];
    const account = i % 5 === 0 ? 'none' : i % 3 === 0 ? 'invited' : 'in';
    return {
      id: `c${i}`,
      name: `${last}, ${first}`,
      party: PARTIES[(i * 11) % PARTIES.length],
      district: DISTRICTS[(i * 3) % 4],
      number: 2 + i,
      account,
      confirmed: i % 7 !== 0,
      answered: account === 'in' ? (i * 17) % 27 : 0,
      email: `${first}.${last}@example.org`.toLowerCase().normalize('NFD').replace(/[^a-z.@]/g, '')
    } as Contestant;
  });
}

class Data {
  categories = $state<Array<Category>>(CATEGORIES.map(([id, name, type, draft]) => ({ id, name, type, draft })));
  questions = $state<Array<Question>>(questions());
  contestants = $state<Array<Contestant>>(contestants());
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
  reset() {
    this.categories = CATEGORIES.map(([id, name, type, draft]) => ({ id, name, type, draft }));
    this.questions = questions();
    this.contestants = contestants();
  }
}
export const data = new Data();
