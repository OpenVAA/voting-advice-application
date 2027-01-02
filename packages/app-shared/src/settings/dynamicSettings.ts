import type { DynamicSettings } from './dynamicSettings.type';

export const dynamicSettings: DynamicSettings = {
  entityDetails: {
    contents: {
      candidate: ['info', 'opinions'],
      organization: ['info', 'children', 'opinions'],
      alliance: ['info', 'children']
    },
    showMissingElectionSymbol: {
      candidate: true,
      organization: false
    },
    showMissingAnswers: {
      candidate: true,
      organization: true
    }
  },
  header: {
    showFeedback: true,
    showHelp: true,
    showShare: true,
    background: 'base-300'
  },
  footer: {
    showCredit: true
  },
  frontPage: {
    showSteps: false,
    skipIntro: false
  },
  about: {
    showOrganizationMatching: true,
    showSource: true
  },
  info: {
    showElectionDate: true
  },
  intro: {
    showSteps: true
  },
  video: {
    waitingLoop: true,
    startMode: 'autoplay'
  },
  entities: {
    hideIfMissingAnswers: {
      candidate: true,
      organization: false
    },
    showAllNominations: true
  },
  matching: {
    minimumAnswers: 5,
    organizationMatching: 'impute',
    questionWeights: 'none',
    distanceMetric: 'manhattan'
  },
  answerSaving: {
    prompt: 'beforeQuestions',
    saveByDefault: false,
    expireFrom: 'lastElection',
    expireAfterDays: 7
  },
  answerEditing: {
    inResults: true,
    showResultsPreview: true,
    inEntityDetails: true,
    inComparison: true
  },
  bookmarks: {
    enabled: true,
    comparison: true
  },
  questions: {
    allowPinning: true,
    categoryIntros: {
      allowSkip: true,
      show: true
    },
    interactiveInfo: {
      enabled: false
    },
    questionsIntro: {
      allowCategorySelection: true,
      show: true
    },
    showCategoryTags: true,
    showResultsLink: true,
    resultsPreview: {
      enabled: false,
      entityType: 'candidate',
      numResults: 3,
      contents: ['score'],
      initiallyOpen: true
    },
    showQuestionNumber: false,
    showArgumentsInBasicInfo: false
  },
  results: {
    cardContents: {
      candidate: ['submatches'],
      organization: ['children'],
      alliance: ['children']
    },
    showFeedbackPopup: 180,
    showSurveyPopup: 500,
    sections: ['candidate', 'organization']
  },
  elections: {
    disallowSelection: false,
    showElectionTags: true,
    startFromConstituencyGroup: undefined,
    fewNominationsWarning: {
      thresholds: {},
      showIn: ['results', 'picker']
    }
  },
  access: {
    contestantApp: true,
    underMaintenance: false,
    contestantEditing: 'open',
    contestantSecondFactor: 'off'
  },
  notifications: {
    contestantApp: null,
    voterApp: null
  },
  contestantApp: {
    questions: {
      hideHero: false,
      hideVideo: false
    },
    nominations: {
      hideElectionSymbol: false
    },
    servedEntityTypes: {
      candidate: { registrationModes: [] }
    }
  },
  analytics: { trackEvents: false, enabled: true },
  mail: {}
};
