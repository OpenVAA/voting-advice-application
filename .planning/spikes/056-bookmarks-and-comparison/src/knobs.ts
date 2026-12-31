export type Knob = { id: string; name: string; options: Array<[value: string, label: string]> };

/** Every option of the test bed. The first value of each is the default, which is what the operator chose. */
export const KNOBS: Array<Knob> = [
  { id: 'saved', name: 'Bookmarks', options: [['some', '4 candidates and 2 parties, 3 and 1'], ['none', 'None'], ['one', 'One candidate in each election'], ['many', '9 candidates and 4 parties, 5 and 1']] },
  { id: 'colours', name: 'Colours', options: [['inverted', 'Intro tinted, list white with tinted cards'], ['app', 'Intro white, list tinted']] },
  { id: 'card', name: 'Cards to compare', options: [['vertical', 'Small and vertical, no portrait or score'], ['row', 'In a row, with portrait and score']] },
  { id: 'box', name: 'Box around the cards', options: [['tinted', 'Tinted'], ['outline', 'Outline'], ['none', 'None']] },
  { id: 'chosen', name: 'Card in the comparison', options: [['white', 'White, left out tinted'], ['shade', 'Tinted, left out white'], ['primary', 'Primary colour, left out white']] },
  { id: 'add', name: 'Card "Add more"', options: [['ghost', 'No frame'], ['dashed', 'Dashed frame']] },
  { id: 'added', name: 'When added in the popup', options: [['leave', 'Leaves the list'], ['stay', 'Stays, checked, until the popup closes']] },
  { id: 'menu', name: 'Sort button opens', options: [['own', 'A menu of the app'], ['device', "The device's own picker"]] },
  { id: 'list', name: 'Order of the list', options: [['match', 'Best match first, as in the results'], ['saved', 'As bookmarked, as today']] }
];
