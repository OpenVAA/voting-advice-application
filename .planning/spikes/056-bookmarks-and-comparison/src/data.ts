import { DataRoot } from '@openvaa/data';
import type { AnyQuestionVariant } from '@openvaa/data';

const portraits = Object.values(
  import.meta.glob('../../048-answer-table-test-bed/src/portraits/*.jpg', { eager: true, import: 'default', query: '?inline' })
) as Array<string>;

/** Seeded, so that everyone sees the same candidates. */
let seed = 7;
const rnd = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;

const PARTIES = [
  ['Harbour Party', 'HP', '#1c5d99', -0.7, 0.2],
  ['Green Commons', 'GC', '#2b7a3d', -0.4, 0.9],
  ['Free Enterprise', 'FE', '#8a5a00', 0.9, 0.3],
  ['Old Town Alliance', 'OTA', '#7a2048', 0.4, -0.7],
  ['Workers’ League', 'WL', '#b3261e', -0.9, -0.2],
  ['Centre Forum', 'CF', '#5b3f9e', 0.1, 0.1]
] as const;

const NAMES =
  'Aino Berg,Emil Lund,Sara Koski,Oskar Vale,Mira Holm,Leo Aalto,Nora Strand,Elias Rowe,Ida Marsh,Hugo Lind,Alma Frost,Noel Dahl,Vera Stone,Otto Hill,Ella Moor,Isak North,Lina Brook,Max Heath,Tilda Reed,Axel Ford,Eva Snow,Aron Beck,Maja Glen,Ivar West,Sofia Lake,Anton Birch,Edith Cove,Nils Shore,Astrid Dale,Aaron Bell'.split(
    ','
  );

const LIKERT = ['Strongly disagree', 'Disagree', 'Neutral', 'Agree', 'Strongly agree'];
const ordinal = (labels: Array<string>) =>
  labels.map((label, i) => ({ id: String(i + 1), label, normalizableValue: i + 1 }));
const nominal = (labels: Array<string>) => labels.map((label, i) => ({ id: String(i + 1), label }));

const term = (title: string, trigger: string, content: string) => ({ title, triggers: [trigger], content });
/** The definitions of terms used in the questions' texts, by question. */
const TERMS: Record<string, Array<ReturnType<typeof term>>> = {
  l1: [
    term(
      'Property tax',
      'Property tax',
      'A yearly tax on land and buildings, set by the city within limits given in law.'
    )
  ],
  l4: [term('Minimum wage', 'minimum wage', 'The lowest hourly pay that an employer may pay.')],
  l7: [
    term(
      'Carbon neutral',
      'carbon neutral',
      'Putting no more carbon dioxide in the air than is taken out of it, for example by forests.'
    )
  ],
  o4: [term('City-owned housing', 'city-owned', 'Rental homes owned by the city or by a company of the city.')]
};
/** Background texts of some of the questions, by question. */
const INFO: Record<string, { info: string; infoSections?: Array<{ title: string; content: string }> }> = {
  l0: {
    info: '<p>The city’s costs grow faster than its income. The gap can be closed by borrowing, by cutting services or by raising taxes.</p>',
    infoSections: [
      {
        title: 'How much does the city owe now?',
        content: '<p>About 3,200 euros for each resident, close to the average of cities of the same size.</p>'
      },
      {
        title: 'What happens if the city borrows more?',
        content:
          '<p>Services stay as they are, and a larger share of later budgets goes to interest and repayments.</p>'
      }
    ]
  },
  l1: {
    info: '<p>Property tax brings the city a tenth of its income. Fees are paid for day care, water and waste, among others.</p>'
  },
  l5: {
    info: '<p>The proposal covers the streets inside the old city walls. Deliveries, buses and disabled parking would still be allowed.</p>'
  },
  l10: {
    info: '<p>Five schools with fewer than 80 pupils are up for review.</p>',
    infoSections: [
      {
        title: 'What would happen to the pupils?',
        content:
          '<p>They would move to the nearest larger school. The longest trip would be nine kilometres, with a school bus.</p>'
      }
    ]
  },
  o3: { info: '<p>Next year’s budget has four million euros that have not been given to any service yet.</p>' },
  o5: { info: '<p>The city can start only one of these projects during the next council’s term.</p>' }
};
const CATEGORIES = ['Economy', 'Environment', 'Services', 'Society'];
/** Text, category, and the weights of the two background dimensions. */
const LIKERT_QUESTIONS: Array<[string, number, number, number]> = [
  ['The city should borrow money rather than cut services.', 0, -1, 0.2],
  ['Property tax should be lowered even if fees go up.', 0, 1, -0.2],
  ['Private companies should run more of the city’s services.', 0, 1, 0.1],
  ['Shops should be allowed to stay open all night.', 0, 0.7, 0.4],
  ['The city should pay all its staff a higher minimum wage.', 0, -0.9, 0],
  ['Cars should be kept out of the city centre.', 1, -0.3, 1],
  ['New housing may be built on parkland.', 1, 0.5, -0.7],
  ['The city should be carbon neutral by 2030 whatever it costs.', 1, -0.4, 1],
  ['School meals should be vegetarian on most days.', 1, -0.2, 0.9],
  ['Parking in residential streets should be free.', 1, 0.3, -0.9],
  ['Small neighbourhood schools should be kept open.', 2, -0.6, -0.4],
  ['Day care should be free for everyone.', 2, -0.9, 0.2],
  ['Public transport should be free of charge.', 2, -0.8, 0.5],
  ['Libraries should open on Sundays even if other services are cut.', 2, -0.2, 0.4],
  ['Older people should have a right to a place in a care home.', 2, -0.6, -0.2],
  ['The city should take in more refugees.', 3, -0.4, 0.9],
  ['Security cameras should be added in public places.', 3, 0.4, -0.8],
  ['Voting age in city elections should be lowered to 16.', 3, -0.3, 0.8],
  ['The city should give more money to culture.', 3, -0.5, 0.6],
  ['Alcohol should be allowed in public parks.', 3, 0.3, 0.5]
];
const OTHER_QUESTIONS = [
  { type: 'boolean', text: 'Should the old harbour be opened for building?', cat: 0, w: [0.8, -0.3] },
  {
    type: 'singleChoiceOrdinal',
    text: 'How much should the city spend on cycling routes?',
    cat: 1,
    w: [-0.3, 0.9],
    choices: ordinal(['Less', 'As now', 'More', 'Much more'])
  },
  {
    type: 'singleChoiceCategorical',
    text: 'Where should the new hospital be built?',
    cat: 2,
    choices: nominal(['City centre', 'By the ring road', 'Next to the university', 'It should not be built'])
  },
  {
    type: 'multipleChoiceCategorical',
    text: 'Which of these should get more money next year?',
    cat: 2,
    choices: nominal(['Schools', 'Health centres', 'Parks', 'Streets', 'Sports'])
  },
  {
    type: 'number',
    text: 'What share of new housing should be city-owned, in per cent?',
    cat: 0,
    w: [-1, 0],
    min: 0,
    max: 50
  },
  {
    type: 'preferenceOrder',
    text: 'Put these projects in order of importance.',
    cat: 3,
    choices: nominal(['New tram line', 'Concert hall', 'Swimming hall', 'Skate park'])
  },
  { type: 'boolean', text: 'Should the city host the national games?', cat: 3, w: [0.3, 0.2] },
  {
    type: 'singleChoiceOrdinal',
    text: 'How often should street cleaning be done?',
    cat: 1,
    w: [-0.2, 0.2],
    choices: ordinal(['Never', 'Once a year', 'Monthly', 'Weekly', 'Every other day', 'Daily', 'Twice a day'])
  }
] as Array<{
  type: string;
  text: string;
  cat: number;
  w?: [number, number];
  choices?: Array<{ id: string; label: string }>;
  min?: number;
  max?: number;
}>;

const questions = [
  ...LIKERT_QUESTIONS.map(([text, cat, a, b], i) => ({
    id: `l${i}`,
    type: 'singleChoiceOrdinal',
    text,
    cat,
    w: [a, b],
    choices: ordinal(LIKERT)
  })),
  ...OTHER_QUESTIONS.map((q, i) => ({ id: `o${i}`, ...q }))
];

/** What candidates say of their answers, by question: first those who are against or answer low, then the others. */
const COMMENTS: Record<string, [string, string]> = {
  l0: [
    'We already pay more in interest than we spend on libraries. New debt only moves the cuts to those who are now at school.',
    'A loan for schools and health centres is an investment. The cuts of the last ten years have cost us more than the interest would have.'
  ],
  l1: [
    'Fees hit families with small children hardest. A tax on property is fairer, since it follows wealth.',
    'Yes, but only if day care fees are left out.'
  ],
  l2: [
    'Outsourcing has not brought the savings that were promised. When the cleaning of schools was put out to tender, the price went up at the second round, the staff changed three times in two years, and the city had no one left who could take the work back. I would rather keep the know-how in the city’s own hands, pay people properly and measure the results in public every year.',
    'Small local firms should have a chance to compete. The city must still set the quality and check it.'
  ],
  l3: ['People who live above the shops need to sleep.', 'Let the shopkeepers decide.'],
  l5: ['Closing the centre would empty it. Not everyone can cycle.', 'With exceptions for deliveries and for people who need a car to get around.'],
  l8: ['Children eat what they like. Offer both.', 'It is good for the climate and for the budget.'],
  l12: ['Someone always pays. I would lower the price for students and pensioners first.', 'Free trams would do more for air quality than any campaign.'],
  o0: ['The harbour is the last open shore in the city.', 'Homes by the water, and a public path along the whole shore.'],
  o3: ['Prevention is always the cheapest.', 'Prevention is always the cheapest.'],
  o4: ['A mixed city needs city-owned homes in every district.', 'A mixed city needs city-owned homes in every district.'],
  o5: ['The tram has to come first, because the other projects depend on how people get there.', 'The tram has to come first, because the other projects depend on how people get there.']
};
const ENDINGS = ['', ' I have said so in the council since 2021.', '', ' Ask me about this at the market square on Saturdays.', ' My party sees it the same way.'];
/** Not drawn from the seed, so that the opinions stay as they are. */
function comment(id: string, value: unknown, candidate: number): string | undefined {
  const at = Object.keys(COMMENTS).indexOf(id);
  if (at < 0 || (candidate + at) % 4 === 2) return undefined;
  return COMMENTS[id][value === true || Number(value) > 2 ? 1 : 0] + ENDINGS[candidate % ENDINGS.length];
}

const clamp = (x: number) => Math.min(1, Math.max(0, x));
function answer(q: (typeof questions)[number], pos: [number, number], tilt: number) {
  const x = clamp(0.5 + ((q.w?.[0] ?? 0) * pos[0] + (q.w?.[1] ?? 0) * pos[1]) * 0.55 + (rnd() - 0.5) * 0.45);
  const n = q.choices?.length ?? 0;
  const ids = (q.choices ?? []).map((c) => c.id);
  const mixed = ids
    .map((id, i) => ({ id, k: Math.sin(tilt * (i + 2)) + rnd() }))
    .toSorted((a, b) => a.k - b.k)
    .map((c) => c.id);
  switch (q.type) {
    case 'boolean':
      return x > 0.5;
    case 'number':
      return Math.round((x * 50) / 5) * 5;
    case 'singleChoiceOrdinal':
      return String(Math.min(n, 1 + Math.floor(x * n)));
    case 'singleChoiceCategorical':
      return mixed[0];
    case 'multipleChoiceCategorical':
      return mixed.slice(0, 1 + Math.floor(rnd() * 3));
    default:
      return mixed;
  }
}

const INFO_QUESTIONS = [
  { id: 'i0', type: 'number', text: 'Age', min: 18, max: 110 },
  { id: 'i1', type: 'text', text: 'Occupation' },
  {
    id: 'i2',
    type: 'singleChoiceCategorical',
    text: 'Education',
    choices: nominal(['Vocational school', 'Upper secondary school', 'University degree', 'Doctorate'])
  },
  { id: 'i3', type: 'multipleText', text: 'Languages' },
  { id: 'i4', type: 'text', text: 'Why should people vote for you?' },
  { id: 'i5', type: 'text', subtype: 'link', text: 'Website' }
];
const JOBS = ['Teacher', 'Bus driver', 'Paediatric nurse', 'Entrepreneur', 'Software developer', 'Retired', 'Student'];
const REASONS = [
  'I have lived in Westport all my life and I know its schools from the inside. The next council has to stop cutting special needs teaching, because each year of savings costs us more later. I also want the city to publish its budget in a form that anyone can read, and to ask residents before a decision is made and not after it.',
  'I listen first.',
  'The harbour has stood half empty for ten years. I want homes, workshops and a public beach there, planned together with the people who already live next to it. In my work I have run projects of this size, on time and within budget, and I would bring the same habit of counting twice to the council.'
];
/** Nothing here is drawn from the seed, so that the opinions stay as they are. */
const info = (i: number) => ({
  i0: { value: 22 + ((i * 17) % 53) },
  i1: { value: JOBS[i % JOBS.length] },
  ...(i % 5 !== 3 && { i2: { value: String(1 + (i % 4)) } }),
  i3: {
    value: ['Finnish', 'Swedish', 'English', 'Estonian', 'Arabic', 'Somali'].filter(
      (_, j) => j === 0 || (i + j) % 3 === 0
    )
  },
  ...(i % 6 !== 5 && { i4: { value: REASONS[i % REASONS.length] } }),
  ...(i % 2 === 1 && { i5: { value: 'https://example.org' } })
});

export const root = new DataRoot();
/** A party answers as most of its candidates do. */
function partyAnswers(party: number) {
  const own = people.filter((p) => p.party === party);
  return Object.fromEntries(
    questions.flatMap(({ id }) => {
      const values = own.map(({ answers }) => (answers as any)[id]?.value).filter((value) => value != null);
      const count = (value: unknown) => values.filter((v) => JSON.stringify(v) === JSON.stringify(value)).length;
      const value = values.toSorted((a, b) => count(b) - count(a))[0];
      return value == null ? [] : [[id, { value }]];
    })
  );
}
const people = NAMES.map((name, i) => {
  const p = i % PARTIES.length;
  const party = PARTIES[p];
  const pos: [number, number] = [party[3] + (rnd() - 0.5) * 0.7, party[4] + (rnd() - 0.5) * 0.7];
  const [firstName, lastName] = name.split(' ');
  // Every seventh candidate has given no portrait, and one answer in twenty is missing.
  const image = i % 7 === 3 ? undefined : { url: portraits[i] };
  return {
    type: 'candidate',
    id: `c${i}`,
    firstName,
    lastName,
    image,
    party: p,
    answers: {
      ...Object.fromEntries(questions.filter(() => rnd() > 0.05).map((q) => {
        const value = answer(q, pos, p + 1);
        return [q.id, { value, info: comment(q.id, value, i) }];
      })),
      ...info(i)
    }
  };
});
root.update(() => {
  root.provideElectionData([
    {
      id: 'e',
      name: 'City elections',
      shortName: 'City',
      date: '2030-04-14',
      constituencyGroupIds: ['g'],
      subtype: 'municipal'
    },
    {
      id: 'r',
      name: 'Regional elections',
      shortName: 'Region',
      date: '2030-04-14',
      constituencyGroupIds: ['rg'],
      subtype: 'regional'
    }
  ]);
  root.provideConstituencyData({
    groups: [
      { id: 'g', name: 'Cities', constituencyIds: ['k', 'k2'] },
      { id: 'rg', name: 'Regions', constituencyIds: ['rk', 'rk2'] }
    ],
    constituencies: [
      { id: 'k', name: 'Westport' },
      { id: 'k2', name: 'Eastport' },
      { id: 'rk', name: 'Coast Region' },
      { id: 'rk2', name: 'Lake Region' }
    ]
  });
  root.provideQuestionData({
    categories: [
      ...CATEGORIES.map((name, i) => ({ id: `cat${i}`, name, type: 'opinion' })),
      { id: 'info', name: 'Basic information', type: 'info' }
    ],
    questions: [
      ...questions.map(({ id, type, text, cat, choices, ...q }) => ({
        id,
        type,
        name: text,
        text,
        categoryId: `cat${cat}`,
        choices,
        min: q.min,
        max: q.max,
        info: INFO[id]?.info,
        customData: { terms: TERMS[id], infoSections: INFO[id]?.infoSections }
      })),
      ...INFO_QUESTIONS.map((q) => ({ ...q, name: q.text, categoryId: 'info' }))
    ]
  } as never);
  root.provideEntityData([
    ...PARTIES.map(([name, shortName, normal], i) => ({
      type: 'organization',
      id: `p${i}`,
      name,
      shortName,
      color: { normal, dark: `color-mix(in srgb, ${normal} 55%, white)` },
      answers: partyAnswers(i)
    })),
    ...people.map(({ party: _, ...c }) => c)
  ] as never);
  root.provideNominationData([
    ...PARTIES.map((_, i) => ({
      id: `np${i}`,
      entityType: 'organization',
      entityId: `p${i}`,
      electionId: 'e',
      constituencyId: 'k'
    })),
    ...people.map((c, i) => ({
      id: `n${i}`,
      entityType: 'candidate',
      entityId: c.id,
      electionId: 'e',
      constituencyId: 'k',
      electionSymbol: String(i + 2),
      parentNominationId: `np${c.party}`,
      parentNominationType: 'organization'
    })),
    // The region: all the parties, and every other candidate
    ...PARTIES.map((_, i) => ({ id: `rp${i}`, entityType: 'organization', entityId: `p${i}`, electionId: 'r', constituencyId: 'rk' })),
    ...people
      .map((c, i) => ({
        id: `rn${i}`,
        entityType: 'candidate',
        entityId: c.id,
        electionId: 'r',
        constituencyId: 'rk',
        electionSymbol: String(200 + i),
        parentNominationId: `rp${c.party}`,
        parentNominationType: 'organization'
      }))
      .filter((_, i) => i % 2 === 0)
  ] as never);
});

const byId = Object.fromEntries((root.questions as Array<AnyQuestionVariant>).map((q) => [q.id, q]));
export const infoQuestions = INFO_QUESTIONS.map((q) => byId[q.id]);

/** How the question sets differ: the share of agree/disagree questions, by the ids each holds in the order of its categories. */
const mix = (likert: number, other: number) =>
  [
    ...Array.from({ length: likert }, (_, i) => questions[Math.floor((i * 20) / likert)]),
    ...questions.slice(20, 20 + other)
  ]
    .toSorted((a, b) => a.cat - b.cat)
    .map((q) => byId[q.id]);
export const QUESTION_SETS: Record<string, Array<AnyQuestionVariant>> = {
  most: mix(20, 6),
  some: mix(12, 8),
  few: mix(5, 8)
};
/** The parties' colours by candidate id. */
export const partyColor = (candidateId: string) => PARTIES[Number(candidateId.slice(1)) % PARTIES.length][2];
export const partyShortName = (candidateId: string) => PARTIES[Number(candidateId.slice(1)) % PARTIES.length][1];
