import { bed } from './bed.svelte';

type Texts = Record<string, string>;
export type Election = { name: Texts; date: string; shape: string };
export type Arrangement = 'single' | 'shared' | 'separate' | 'nested';
const election = (): Election => ({ name: {}, date: '', shape: 'organization_list' });
const blank = () => ({
  how: 'questions' as 'questions' | 'file',
  file: '',
  locales: ['en', 'fi'],
  defaultLocale: 'en',
  elections: [election()],
  arrangement: undefined as Arrangement | undefined,
  groups: {} as Record<string, Texts>,
  levels: {} as Record<number, string>,
  registration: { candidates: 'email', parties: 'none' } as Record<string, string>,
  controller: '',
  email: ''
});
const QUESTIONS = ['start', 'languages', 'elections', 'types', 'constituencies', 'registration', 'privacy', 'summary'] as const;
const FILE = ['start', 'file', 'registration', 'privacy', 'summary'] as const;
export type SetupStep = (typeof QUESTIONS)[number] | (typeof FILE)[number];

/** What the file of the test bed holds. */
export const SAMPLE = { name: 'Municipal election 2023.xlsx', locales: ['fi', 'sv', 'en'], election: 'Municipal election 2023', holds: ['1 election', '5 regions and 23 municipalities', '26 questions in 5 categories', '84 candidates and 6 parties'] };

/** The answers of the setup, kept while the user visits other pages. */
class Setup {
  answers = $state(blank());
  step = $state<SetupStep>('start');
  steps = $derived<ReadonlyArray<SetupStep>>(this.answers.how === 'file' ? FILE : QUESTIONS);
  index = $derived(this.steps.indexOf(this.step));
  /** The steps the user has marked as completed. */
  marked = $state<Array<string>>([]);
  groupNames = $derived.by((): Array<[id: string, label: string]> => {
    switch (this.answers.arrangement) {
      case 'single': return [['single', 'Name of the area']];
      case 'shared': return [['shared', 'What the constituencies are called']];
      case 'separate': return this.answers.elections.map((_, i) => [`e${i}`, `What the constituencies of ${this.electionName(i)} are called`]);
      case 'nested': return [['larger', 'What the larger constituencies are called'], ['smaller', 'What the smaller constituencies are called']];
      default: return [];
    }
  });
  electionName(i: number) {
    return this.answers.elections[i].name[this.answers.defaultLocale]?.trim() || `election ${i + 1}`;
  }
  add() {
    this.answers.elections.push(election());
  }
  readFile() {
    Object.assign(this.answers, { file: SAMPLE.name, locales: [...SAMPLE.locales], defaultLocale: SAMPLE.locales[0] });
  }
  /** What keeps the step from being left, by field. */
  get problems(): Record<string, string> {
    const { answers: a } = this;
    const out: Record<string, string> = {};
    const need = (id: string, texts?: Texts) => {
      if (!texts?.[a.defaultLocale]?.trim()) out[id] = 'Write this in the default language.';
    };
    if (this.step === 'file' && !a.file) out.file = 'Choose a file.';
    if (['languages', 'file'].includes(this.step) && !a.locales.length) out.locales = 'Choose at least one language.';
    if (this.step === 'elections') a.elections.forEach((e, i) => need(`election-${i}`, e.name));
    if (this.step === 'constituencies') {
      if (!a.arrangement) out.arrangement = 'Choose how the constituencies are arranged.';
      for (const [id] of this.groupNames) need(`group-${id}`, a.groups[id]);
    }
    return out;
  }
  finish() {
    bed.knobs.stage = this.answers.how === 'file' ? 'imported' : 'set';
    this.step = 'start';
  }
  again() {
    bed.knobs.stage = 'new';
    this.step = this.answers.how === 'file' ? 'file' : 'languages';
  }
  reset() {
    this.answers = blank();
    this.step = 'start';
    this.marked = [];
  }
}
export const setup = new Setup();
