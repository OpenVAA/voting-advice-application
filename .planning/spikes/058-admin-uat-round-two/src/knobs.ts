/** Every option of the test bed. The first value of each is the one it starts with. */
export type View = 'home' | 'start' | 'districts' | 'questions' | 'question' | 'category' | 'contestants' | 'contestant' | 'party' | 'alliances';
export type Knob = { id: string; name: string; options: Array<[value: string, label: string]> };
export const KNOBS: Array<{ title: string; views: Array<View>; knobs: Array<Knob> }> = [
  {
    title: 'Setup and getting started',
    views: ['home', 'start'],
    knobs: [
      { id: 'setup', name: 'The setup is', options: [['card', 'Inside the first step'], ['page', 'A page of its own before the steps']] },
      { id: 'stage', name: 'To try: the project is', options: [['running', 'Under way'], ['new', 'Not set up yet'], ['set', 'Just set up'], ['imported', 'Set up from a file']] },
      { id: 'access', name: 'To try: the project is open to', options: [['candidates', 'Candidates'], ['both', 'Candidates and voters'], ['voters', 'Voters'], ['closed', 'Nobody yet'], ['suspended', 'Nobody, suspended']] }
    ]
  },
  {
    title: 'Tabs of a page',
    views: ['question', 'category', 'contestant'],
    knobs: [
      { id: 'sections', name: 'A tab', options: [['one', 'Shows its own part only'], ['scroll', 'Scrolls to its part of the page']] }
    ]
  },
  {
    title: 'Unsaved changes',
    views: ['question', 'category', 'contestant'],
    knobs: [
      { id: 'leaving', name: 'The warning offers', options: [['3', 'Save and leave, leave, stay'], ['2', 'Leave or stay']] },
      { id: 'result', name: 'To try: what saving leads to', options: [['ok', 'Saved'], ['conflict', 'Somebody else saved first'], ['fail', 'No connection']] }
    ]
  },
  {
    title: 'Pictures',
    views: ['contestant', 'party'],
    knobs: [{ id: 'portrait', name: 'A portrait can be', options: [['rotate', 'Turned'], ['crop', 'Turned and cropped']] }]
  },
  {
    title: 'Tables',
    views: ['contestants'],
    knobs: [
      { id: 'pager', name: 'Pages', options: [['numbers', 'Page numbers'], ['arrows', 'Arrows only']] },
      { id: 'sticky', name: 'The row of pages', options: [['yes', 'Always at the bottom of the window'], ['no', 'Below the table']] },
      { id: 'waiting', name: 'While data loads', options: [['old', 'The old rows fade under the spinner'], ['empty', 'The spinner alone']] },
      { id: 'speed', name: 'To try: loading takes', options: [['1500', '1.5 s'], ['200', '0.2 s, so no spinner'], ['5000', '5 s']] }
    ]
  },
  {
    title: 'The project',
    views: ['questions', 'question', 'category'],
    knobs: [
      { id: 'languages', name: 'Languages', options: [['3', '3'], ['2', '2'], ['5', '5']] },
      { id: 'elections', name: 'Elections', options: [['1', '1'], ['2', '2']] }
    ]
  }
];
