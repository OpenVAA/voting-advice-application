export type Knob = { id: string; name: string; options: Array<[value: string, label: string]> };

/** Every option of the test bed. The first value of each is the default. */
export const KNOBS: Array<Knob> = [
  { id: 'show', name: 'Show', options: [['both', 'Today and new'], ['new', 'New only'], ['today', 'Today only']] },
  { id: 'app', name: 'App', options: [['all', 'All'], ['voter', 'Voter'], ['contestant', 'Contestant'], ['admin', 'Admin'], ['states', 'Variants']] },
  { id: 'background', name: 'With a background', options: [['edge', 'Icon at the edge, text centred'], ['beside', 'Icon beside the text']] },
  { id: 'textOnly', name: 'No background, no icon', options: [['fit', 'As wide as the text'], ['full', 'Full width, as today']] },
  { id: 'align', name: 'No background: stands', options: [['parent', 'Where the page puts it'], ['centre', 'In the centre']] },
  { id: 'edits', name: 'Pages', options: [['edited', 'With the edits they need'], ['asis', 'Unedited']] },
  { id: 'width', name: 'Width', options: [['390', '390, phone'], ['320', '320, small phone'], ['476', '476, column'], ['640', '640, wide']] },
  { id: 'area', name: 'Press area', options: [['off', 'Hidden'], ['on', 'Outlined']] },
  { id: 'dir', name: 'Direction', options: [['ltr', 'Left to right'], ['rtl', 'Right to left']] },
  { id: 'theme', name: 'Colours', options: [['light', 'Light'], ['dark', 'Dark']] }
];
