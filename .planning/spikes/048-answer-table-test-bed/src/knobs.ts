/** Every option of the test bed. The first value of each is the one it starts with. */
export type Knob = { id: string; name: string; options: Array<[value: string, label: string]> };
export type View = 'results' | 'candidate' | 'compare';
export const KNOBS: Array<{ title: string; views: Array<View>; knobs: Array<Knob> }> = [
  {
    title: 'Questions in the results',
    views: ['results'],
    knobs: [
      {
        id: 'others',
        name: 'Other question types',
        options: [
          ['open', 'Always open'],
          ['folded', 'Folded, tap to answer']
        ]
      },
      {
        id: 'weights',
        name: 'Importance',
        options: [
          ['step', 'One small button'],
          ['full', 'App’s buttons'],
          ['off', 'Hidden']
        ]
      },
      {
        id: 'tools',
        name: 'Info, importance and delete buttons',
        options: [
          ['below', 'Below the choices, larger'],
          ['beside', 'Beside the question']
        ]
      }
    ]
  },
  {
    title: 'Questions in every view',
    views: ['results', 'candidate', 'compare'],
    knobs: [
      {
        id: 'labels',
        name: 'Choice names',
        options: [
          ['top', 'Sticky, top'],
          ['bottom', 'Sticky, bottom'],
          ['each', 'At each question']
        ]
      },
      {
        id: 'cutoff',
        name: 'Sticky names from this share of one type',
        options: [
          ['50', '50 %'],
          ['65', '65 %'],
          ['80', '80 %']
        ]
      },
      {
        id: 'set',
        name: 'Agree/disagree questions in the sample',
        options: [
          ['most', '20 of 26'],
          ['some', '12 of 20'],
          ['few', '5 of 13']
        ]
      },
      {
        id: 'order',
        name: 'Order of question types',
        options: [
          ['asis', 'As in the app'],
          ['common', 'Most common type first']
        ]
      },
      {
        id: 'dots',
        name: 'Unpicked choices',
        options: [
          ['dots', 'App’s dots'],
          ['dark', 'Darker dots'],
          ['circles', 'Open circles']
        ]
      },
      {
        id: 'text',
        name: 'Question text',
        options: [
          ['center', 'Centred, bold'],
          ['start', 'Left, regular']
        ]
      },
      {
        id: 'terms',
        name: 'Term definitions',
        options: [
          ['on', 'On'],
          ['off', 'Off']
        ]
      },
      {
        id: 'density',
        name: 'Spacing',
        options: [
          ['roomy', 'Roomy'],
          ['tight', 'Tight']
        ]
      },
      {
        id: 'categories',
        name: 'Categories',
        options: [
          ['fold', 'Headings that fold'],
          ['off', 'Not shown']
        ]
      }
    ]
  },
  {
    title: 'Answers beside yours',
    views: ['candidate', 'compare'],
    knobs: [
      {
        id: 'layout',
        name: 'Layout',
        options: [
          ['scale', 'Mixed'],
          ['columns', 'One column each']
        ]
      },
      {
        id: 'mini',
        name: 'Ordinal answers in columns',
        options: [
          ['line', 'Line to your answer'],
          ['dots', 'All dots joined, yours marked'],
          ['both', 'All dots joined, coloured line to your answer']
        ]
      },
      {
        id: 'marks',
        name: 'Candidates on the scale',
        options: [
          ['below', 'From the line down'],
          ['above', 'Above the dots']
        ]
      }
    ]
  },
  {
    title: 'Quick edit in the results',
    views: ['results'],
    knobs: [
      {
        id: 'strip',
        name: 'Quick results above the table (phone)',
        options: [
          ['row', 'One row'],
          ['list', 'App’s list'],
          ['none', 'None']
        ]
      },
      {
        id: 'count',
        name: 'Candidates in the quick results',
        options: [
          ['5', '5'],
          ['3', '3'],
          ['10', '10']
        ]
      },
      {
        id: 'under',
        name: 'Under the picture in one row',
        options: [
          ['party', 'Party'],
          ['short', 'Initials, under portraits only'],
          ['none', 'Nothing']
        ]
      },
      {
        id: 'drag',
        name: 'Drag the panel down to one question (phone)',
        options: [
          ['on', 'On'],
          ['off', 'Off']
        ]
      }
    ]
  },
  {
    title: 'Pictures of candidates',
    views: ['results', 'candidate', 'compare'],
    knobs: [
      {
        id: 'picture',
        name: 'Show',
        options: [
          ['initials', 'Initials'],
          ['portrait', 'Portrait']
        ]
      },
      {
        id: 'color',
        name: 'Colour',
        options: [
          ['party', 'Party'],
          ['order', 'By order saved'],
          ['none', 'None']
        ]
      },
      {
        id: 'ring',
        name: 'Colour ring around portraits',
        options: [
          ['on', 'On'],
          ['off', 'Off']
        ]
      }
    ]
  },
  {
    title: 'Editing in Opinions and Compare',
    views: ['candidate', 'compare'],
    knobs: [
      {
        id: 'start',
        name: 'Start editing',
        options: [
          ['tap', 'Tap the answer'],
          ['button', 'With a button'],
          ['always', 'Always open']
        ]
      },
      {
        id: 'pencil',
        name: 'Pencil beside “You”, when tapping starts editing',
        options: [
          ['off', 'Hidden'],
          ['on', 'Shown']
        ]
      },
      {
        id: 'their',
        name: 'Candidates’ answers while editing',
        options: [
          ['on', 'Shown'],
          ['off', 'Hidden']
        ]
      },
      {
        id: 'cweights',
        name: 'Importance',
        options: [
          ['full', 'App’s buttons'],
          ['off', 'Hidden']
        ]
      }
    ]
  },
  {
    title: 'Comparison',
    views: ['compare'],
    knobs: [
      {
        id: 'comments',
        name: 'Candidates’ comments',
        options: [
          ['button', 'Dot, shown with a button'],
          ['open', 'Dot, always shown'],
          ['off', 'Hidden']
        ]
      },
      {
        id: 'sections',
        name: 'Basic information and opinions',
        options: [
          ['check', 'Basic information with a checkbox'],
          ['fold', 'Both shown, can be folded']
        ]
      },
      {
        id: 'edit',
        name: 'Your answers',
        options: [
          ['on', 'Can be changed'],
          ['off', 'Shown only']
        ]
      }
    ]
  }
];
