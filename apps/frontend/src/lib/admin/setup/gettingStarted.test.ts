import { describe, expect, it } from 'vitest';
import { gettingStartedSteps, isHandMarked, isSetupStep, stepBefore } from './gettingStarted';
import type { StepFacts } from './gettingStarted';

const NONE: StepFacts = {
  languages: false,
  elections: false,
  constituencies: false,
  registration: false,
  constituencyList: false,
  questions: false,
  contestants: false,
  answers: false,
  open: false,
  singleArea: false
};

describe('gettingStartedSteps', () => {
  it('lists every step in order, none done for an empty project', () => {
    const steps = gettingStartedSteps(NONE, []);
    expect(steps.map(({ step }) => step)).toEqual([
      'languages',
      'elections',
      'constituencies',
      'registration',
      'constituencyList',
      'questions',
      'contestants',
      'answers',
      'look',
      'try',
      'open'
    ]);
    expect(steps.some(({ done }) => done)).toBe(false);
  });

  it('follows what the project holds, and the marks only for the steps marked by hand', () => {
    const steps = gettingStartedSteps({ ...NONE, languages: true, questions: true }, ['look', 'open']);
    expect(steps.filter(({ done }) => done).map(({ step }) => step)).toEqual(['languages', 'questions', 'look']);
    expect(steps.map(({ step }) => step).filter(isHandMarked)).toEqual(['look', 'try']);
  });

  it('has no step for adding constituencies when the whole area is one', () => {
    const steps = gettingStartedSteps({ ...NONE, singleArea: true }, []);
    expect(steps.map(({ step }) => step)).not.toContain('constituencyList');
  });
});

describe('stepBefore', () => {
  it('names the first earlier setup step that is not settled', () => {
    const saved = { languages: true, elections: false, constituencies: false };
    expect(stepBefore('languages', saved)).toBeUndefined();
    expect(stepBefore('elections', saved)).toBeUndefined();
    expect(stepBefore('constituencies', saved)).toBe('elections');
    expect(stepBefore('constituencies', { ...saved, languages: false })).toBe('languages');
  });
});

describe('isSetupStep', () => {
  it('tells the steps answered on the list from the others', () => {
    expect(isSetupStep('elections')).toBe(true);
    expect(isSetupStep('questions')).toBe(false);
    expect(isSetupStep('registration')).toBe(false);
  });
});
