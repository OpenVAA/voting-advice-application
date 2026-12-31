export type Knob = { id: string; name: string; options: Array<[value: string, label: string]> };
export type KnobGroup = { title: string; knobs: Array<Knob> };

/** Every option of the test bed. The first value of each is the default. */
export const KNOBS: Array<KnobGroup> = [
  {
    title: 'The score',
    knobs: [
      { id: 'look', name: 'Digits', options: [['wheel', 'On a wheel'], ['strip', 'On a flat strip'], ['none', 'Change at once, as today']] },
      { id: 'path', name: 'A digit goes', options: [['step', 'Straight to the new one'], ['digits', 'On through its own digits'], ['count', 'Through every number between']] },
      { id: 'turn', name: 'Time of a turn', options: [['450', '450 ms, with the cards'], ['700', '700 ms, lands after the cards'], ['1000', '1 second'], ['after', '450 ms, once the cards have landed']] }
    ]
  },
  {
    title: 'The page',
    knobs: [
      { id: 'shown', name: 'Shown', options: [['all', 'All places'], ['list', 'Results list'], ['quick', 'Quick results'], ['details', "A candidate's page"]] },
      { id: 'count', name: 'Candidates', options: [['80', '80'], ['640', '640'], ['30', '30']] }
    ]
  }
];
