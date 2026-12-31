export type Knob = { id: string; name: string; options: Array<[value: string, label: string]> };
export type KnobGroup = { title: string; knobs: Array<Knob> };

/** Every option of the test bed. The first value of each is the default. */
export const KNOBS: Array<KnobGroup> = [
  {
    title: 'The list',
    knobs: [
      { id: 'list', name: 'List', options: [['flat', 'Fixed, one list'], ['paged', 'Fixed, in pages of 50'], ['today', 'As today']] },
      { id: 'duration', name: 'Time of a move', options: [['450', '450 ms, as the quick results'], ['350', '350 ms, as set today'], ['600', '600 ms'], ['800', '800 ms']] },
      { id: 'enter', name: 'Cards that enter or leave those shown', options: [['bottom', 'Over the bottom of the screen'], ['fade', 'Fade'], ['none', 'At once']] },
      { id: 'animate', name: 'Cards that move', options: [['view', 'Those in view before or after'], ['all', 'All shown']] },
      { id: 'count', name: 'Candidates', options: [['80', '80'], ['640', '640'], ['30', '30']] }
    ]
  }
];
