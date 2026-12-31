export type View = 'results' | 'question' | 'compare';
export type Knob = { id: string; name: string; note?: string; options: Array<[value: string, label: string]> };
export type KnobGroup = { title: string; views: Array<View>; knobs: Array<Knob> };

const ALL: Array<View> = ['results', 'question', 'compare'];

/** Every option of the test bed. The first value of each is the default. */
export const KNOBS: Array<KnobGroup> = [
  {
    title: 'Results',
    views: ['results'],
    knobs: [
      {
        id: 'empty',
        name: 'Beside the list when nothing is open',
        options: [
          ['centre', 'Nothing: the list is in the centre'],
          ['answers', 'Your answers, at the left'],
          ['hint', 'A short hint'],
          ['first', 'The best match']
        ]
      },
      {
        id: 'cards',
        name: 'Cards beside an open column',
        options: [
          ['full', 'As now'],
          ['slim', 'Without the topics'],
          ['names', 'Name and match only']
        ]
      },
      {
        id: 'mark',
        name: 'The card that is open',
        options: [
          ['outline', 'Outline'],
          ['bar', 'Bar at the side'],
          ['fade', 'Others faded'],
          ['none', 'Not marked']
        ]
      },
      {
        id: 'resort',
        name: 'When the order changes',
        options: [
          ['stay', 'The list stays where it is'],
          ['hold', 'The open card holds still']
        ]
      }
    ]
  },
  {
    title: 'The two columns',
    views: ALL,
    knobs: [
      {
        id: 'room',
        name: 'Two columns from a width of',
        options: [
          ['900', '900'],
          ['960', '960'],
          ['1024', '1024'],
          ['9999', 'Never']
        ]
      },
      {
        id: 'equal',
        name: 'Equal widths from (the list is narrower below)',
        options: [
          ['1024', '1024'],
          ['1152', '1152'],
          ['1280', '1280'],
          ['900', 'The start']
        ]
      },
      {
        id: 'scroll',
        name: 'Scrolling',
        options: [
          ['sticky', 'The page scrolls, the column stays in view'],
          ['areas', 'Each side by itself, under a fixed header'],
          ['one', 'Everything together']
        ]
      },
      {
        id: 'swap',
        name: 'Opening another candidate in the column',
        options: [
          ['keep', 'Stays at the same place'],
          ['top', 'Starts from the top']
        ]
      }
    ]
  }
];
