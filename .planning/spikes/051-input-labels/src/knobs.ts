/** Every option of the test bed. The first value of each is the one it starts with. */
export type View = 'signin' | 'candidate' | 'party' | 'other' | 'admin' | 'lists' | 'kinds';
export type Knob = { id: string; name: string; options: Array<[value: string, label: string]> };
export const KNOBS: Array<{ title: string; views: Array<View>; knobs: Array<Knob> }> = [
  {
    title: 'Label above the field',
    views: ['signin', 'candidate', 'party', 'other', 'admin', 'lists', 'kinds'],
    knobs: [
      { id: 'look', name: 'Look of the label', options: [['grey', 'Grey, indented (as above text areas today)'], ['admin', 'Dark, at the edge (as other Admin App fields)']] }
    ]
  },
  {
    title: 'Hidden labels',
    views: ['signin', 'other', 'admin'],
    knobs: [
      { id: 'hidden', name: 'Hide the label in', options: [['all', 'Sign-in email, registration code, every password'], ['signin', 'Sign-in email and password only'], ['none', 'No field']] },
      { id: 'typed', name: 'Once something is typed', options: [['gone', 'The label is gone'], ['shrink', 'It shrinks into the top of the field']] }
    ]
  },
  {
    title: 'Short multilingual fields',
    views: ['candidate', 'party', 'admin', 'lists', 'kinds'],
    knobs: [
      { id: 'height', name: 'Height of the field', options: [['slight', '52 px (today 44)'], ['roomy', '60 px']] },
      { id: 'languages', name: 'Languages in the project', options: [['3', '3'], ['2', '2'], ['1', '1']] },
      { id: 'open', name: 'To try: translations', options: [['shown', 'Shown at first'], ['hidden', 'Hidden at first']] }
    ]
  },
  {
    title: 'Fields that sit together',
    views: ['candidate', 'party', 'admin', 'kinds'],
    knobs: [
      { id: 'group', name: 'First and last name', options: [['stack', 'One below the other'], ['pair', 'Side by side when there is room']] }
    ]
  },
  {
    title: 'Lists',
    views: ['lists', 'candidate', 'kinds'],
    knobs: [
      { id: 'add', name: 'Choosing several: where to add', options: [['below', 'A field below the chosen ones'], ['above', 'A field above them (as today)'], ['list', 'The remaining choices listed below, as in the ranking']] },
      { id: 'clear', name: 'Ranking where every choice is needed', options: [['remove', '✕ on each row takes it back'], ['none', 'No ✕: rows only move']] }
    ]
  }
];
