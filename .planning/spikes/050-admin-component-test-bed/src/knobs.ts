/** Every option of the test bed. The first value of each is the one it starts with. */
export type View = 'questions' | 'contestants' | 'edit' | 'components';
export type Knob = { id: string; name: string; options: Array<[value: string, label: string]> };
const TABLES: Array<View> = ['questions', 'contestants', 'components'];
export const KNOBS: Array<{ title: string; views: Array<View>; knobs: Array<Knob> }> = [
  {
    title: 'Questions and categories',
    views: ['questions'],
    knobs: [
      {
        id: 'categories',
        name: 'Categories in the one table',
        options: [
          ['bands', 'Heading rows that fold'],
          ['column', 'A column'],
          ['tabs', 'Tabs above the table']
        ]
      }
    ]
  },
  {
    title: 'Tables',
    views: TABLES,
    knobs: [
      {
        id: 'header',
        name: 'Clicking a column header',
        options: [
          ['menu', 'Opens sorting and filters'],
          ['sort', 'Sorts; filter has its own icon']
        ]
      },
      {
        id: 'indicators',
        name: 'Status and other indicators',
        options: [
          ['auto', 'Icon alone when space is short'],
          ['icon', 'Always icon alone'],
          ['full', 'Always with text']
        ]
      },
      {
        id: 'bulk',
        name: 'Actions on selected rows',
        options: [
          ['swap', 'In place of the toolbar'],
          ['float', 'Floating at the bottom']
        ]
      },
      {
        id: 'density',
        name: 'Row height',
        options: [
          ['compact', 'Compact'],
          ['roomy', 'Roomy']
        ]
      },
      {
        id: 'lines',
        name: 'Rows separated by',
        options: [
          ['lines', 'Thin lines'],
          ['zebra', 'Every other row shaded'],
          ['none', 'Nothing']
        ]
      }
    ]
  },
  {
    title: 'Multilingual fields',
    views: ['edit'],
    knobs: [
      {
        id: 'translations',
        name: 'Translations shown at first',
        options: [
          ['expected', 'Where all are expected'],
          ['all', 'In every field'],
          ['none', 'In none']
        ]
      },
      {
        id: 'field',
        name: 'Look of the field',
        options: [
          ['joined', 'As in the Candidate App'],
          ['columns', 'Languages side by side'],
          ['today', 'As today']
        ]
      },
      {
        id: 'languages',
        name: 'Languages in the project',
        options: [
          ['3', '3'],
          ['2', '2'],
          ['5', '5']
        ]
      }
    ]
  },
  {
    title: 'Choices',
    views: ['edit'],
    knobs: [
      {
        id: 'choices',
        name: 'How choices are edited',
        options: [
          ['grid', 'A table, languages as columns'],
          ['fold', 'One line each, opens to edit'],
          ['cards', 'Compact cards'],
          ['today', 'As today']
        ]
      },
      {
        id: 'scaleValues',
        name: 'Values of a scale',
        options: [
          ['shown', 'Automatic, by hand if needed'],
          ['hidden', 'Automatic, hidden']
        ]
      }
    ]
  },
  {
    title: 'Save bar',
    views: ['edit'],
    knobs: [
      {
        id: 'save',
        name: 'Place',
        options: [
          ['full', 'Bottom, full width'],
          ['float', 'Floating card'],
          ['top', 'Top, beside the title'],
          ['today', 'As today']
        ]
      },
      {
        id: 'saveShown',
        name: 'Shown',
        options: [
          ['changed', 'When there is something to save'],
          ['always', 'Always']
        ]
      },
      {
        id: 'errors',
        name: 'Things to fix',
        options: [
          ['count', 'One line, opens the list'],
          ['list', 'Whole list at once']
        ]
      },
      {
        id: 'result',
        name: 'To try: what saving leads to',
        options: [
          ['ok', 'Saved'],
          ['conflict', 'Somebody else saved first'],
          ['fail', 'No connection']
        ]
      }
    ]
  },
  {
    title: 'Page layout',
    views: ['questions', 'contestants', 'edit', 'components'],
    knobs: [
      {
        id: 'title',
        name: 'Title and introduction',
        options: [
          ['start', 'Left, actions on the same row'],
          ['center', 'Centred, as on the home page']
        ]
      },
      {
        id: 'width',
        name: 'Width of texts and forms',
        options: [
          ['read', 'Home page’s width'],
          ['wide', 'A little wider']
        ]
      },
      {
        id: 'place',
        name: 'Texts and forms on a wide screen',
        options: [
          ['start', 'At the left edge'],
          ['center', 'In the middle']
        ]
      }
    ]
  }
];
