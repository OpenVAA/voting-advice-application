/**
 * The states of the device walk: what `tests/scripts/device-walk-seed.ts` seeds for a person who walks the voter app on a phone or a computer, and the path each state is opened at.
 *
 * A state is a built-in template with the settings, customization and question changes that turn on what is to be looked at. The template's own rows and settings stay as they are.
 */

/** The columns of a question a state writes. */
export interface DeviceWalkQuestionChange {
  /** The question's text, replaced whole. */
  name?: Record<string, string>;
  /** Members merged into the question's stored custom data. */
  customData?: Record<string, unknown>;
  /** The question's choices, replaced whole. */
  choices?: Array<Record<string, unknown>>;
}

/** One state of the device walk. */
export interface DeviceWalkState {
  /** The key of the template in `BUILT_IN_TEMPLATES`. */
  template: string;
  /** Settings merged over the template's own: objects recursively, lists and scalars whole. */
  settings?: Record<string, unknown>;
  /** The customization to store, made from the one the template stored, because an image is named by the storage path it was given there. */
  customization?: (stored: Record<string, unknown>) => Record<string, unknown>;
  /** Changes of the template's questions, by the external id without the template's prefix. */
  questions?: Record<string, DeviceWalkQuestionChange>;
  /** The path to open first, without a host. */
  path: string;
}

/** The names of the states, in the order of the walk. */
export const DEVICE_WALK_STATE_NAMES = [
  'front',
  'pages',
  'video',
  'question',
  'ranking',
  'elections',
  'constituency',
  'research'
] as const;

/** The name of a state. */
export type DeviceWalkStateName = (typeof DEVICE_WALK_STATE_NAMES)[number];

/** The page video, on the clip and caption files `device-walk-media.sh` puts in the frontend's static folder. */
const PAGE_VIDEO = {
  title: { en: 'Page video' },
  sources: ['/e2e-placeholder/q1.webm', '/e2e-placeholder/q1.mp4'],
  poster: '/e2e-placeholder/q1-poster.jpg',
  captions: { en: '/e2e-placeholder/page-en.vtt' },
  transcript: { en: 'This is the text version of the page video.' },
  aspectRatio: 16 / 9
};

/** The results preview, shown from the first answer on. */
const RESULTS_PREVIEW = { enabled: true, minimumAnswers: 1 };

/** A 7-point scale, which is a vertical list on a phone. */
const SEVEN_POINT_CHOICES = [
  'Strongly disagree',
  'Disagree',
  'Somewhat disagree',
  'Neutral',
  'Somewhat agree',
  'Agree',
  'Strongly agree'
].map((label, index) => ({ id: String(index + 1), label: { en: label }, normalizableValue: index + 1 }));

/** The states of the device walk by name. */
export const DEVICE_WALK_STATES: Record<DeviceWalkStateName, DeviceWalkState> = {
  /** The front page with its steps, partner logos and Share. */
  front: { template: 'perm-front-page', path: '/en' },
  /** An image on About and a video on the results. */
  pages: {
    template: 'perm-content-pages',
    customization: (stored) => ({
      ...stored,
      pages: {
        about: { hero: { type: 'image', image: { ...(stored.poster as object), alt: { en: 'Page picture' } } } },
        results: { hero: { type: 'video', video: PAGE_VIDEO } }
      }
    }),
    path: '/en/about'
  },
  /** The videos of the questions. */
  video: { template: 'perm-question-video', path: '/en/questions' },
  /** The importance of a question, beside a 5-point and a 7-point scale. */
  question: {
    template: 'perm-question-weights',
    settings: {
      matching: { questionWeights: 'half-normal-double' },
      questions: { resultsPreview: RESULTS_PREVIEW }
    },
    questions: {
      'qu-opin-l5-1': { name: { en: 'Public transport should be free.' } },
      'qu-opin-l5-2': { name: { en: 'Schools should start later in the morning.' }, choices: SEVEN_POINT_CHOICES }
    },
    path: '/en/questions'
  },
  /** The live results over four questions. The page stays on an answered question, so that the list is seen to change order. */
  ranking: {
    template: 'perm-org-matching',
    settings: { questions: { autoAdvance: false, resultsPreview: RESULTS_PREVIEW } },
    questions: {
      'qu-opin-1': { name: { en: 'Libraries should be open every day.' } },
      'qu-opin-2': { name: { en: 'Taxes should be lower.' } },
      'qu-opin-3': { name: { en: 'The city centre should be free of cars.' } },
      'qu-opin-4': { name: { en: 'More wind power should be built.' } }
    },
    path: '/en/questions'
  },
  /** Three elections: two with the few-nominations note, one that cannot be chosen. */
  elections: {
    template: 'perm-missing-nominations',
    settings: { elections: { fewNominationsWarning: { thresholds: { candidate: 2 }, showIn: ['picker'] } } },
    path: '/en/elections'
  },
  /** The few-nominations line of the constituency page and of the results, and a ranking question with labels at both ends. */
  constituency: {
    template: 'perm-optional-features',
    settings: {
      elections: { fewNominationsWarning: { thresholds: { candidate: 1000 }, showIn: ['picker', 'results'] } }
    },
    questions: {
      'qu-opin-ranking': {
        customData: { rangeLabels: { top: { en: 'Most important' }, bottom: { en: 'Least important' } } }
      }
    },
    path: '/en/constituencies'
  },
  /** A study group whose settings show the front page's steps, and a tracking id. */
  research: {
    template: 'perm-analytics-tracking',
    settings: { testConditions: { B: { frontPage: { showSteps: true } } } },
    path: '/en?testCondition=B&trackingId=walk_1'
  }
};

/**
 * The state named `name`.
 * @throws Error naming the known states when there is none of that name.
 */
export function deviceWalkState(name: string): DeviceWalkState {
  if (!Object.hasOwn(DEVICE_WALK_STATES, name)) {
    throw new Error(`unknown state '${name}'; expected one of ${DEVICE_WALK_STATE_NAMES.join(', ')}`);
  }
  return DEVICE_WALK_STATES[name as DeviceWalkStateName];
}
