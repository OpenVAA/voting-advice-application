import { bed } from './bed.svelte';

type Texts = Record<string, string>;
export type Election = { name: Texts; date: string; shape: string };
export type Arrangement = 'single' | 'shared' | 'separate' | 'nested';
const election = (): Election => ({ name: {}, date: '', shape: 'organization_list' });
const blank = () => ({
  locales: ['en', 'fi'],
  defaultLocale: 'en',
  elections: [election()],
  arrangement: undefined as Arrangement | undefined,
  groups: {} as Record<string, Texts>,
  levels: {} as Record<number, string>
});
/** The steps of Getting started that are answered on it. The other pages open once all are saved. */
export const SETUP_STEPS = ['languages', 'elections', 'arrangement'] as const;
export type SetupStep = (typeof SETUP_STEPS)[number];

/** What the file of the test bed holds. */
export const SAMPLE = { name: 'Municipal election 2023.xlsx', locales: ['fi', 'sv', 'en'], holds: ['1 election', '5 regions and 23 municipalities', '26 questions in 5 categories', '84 candidates and 6 parties'] };

/** The answers of the setup. Those not saved yet are kept while the user visits other pages. */
class Setup {
  answers = $state(blank());
  saved = $state<Array<SetupStep>>([]);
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
  /** What keeps the step from being saved, by field. */
  problems(step: SetupStep): Record<string, string> {
    const { answers: a } = this;
    const out: Record<string, string> = {};
    const need = (id: string, texts?: Texts) => {
      if (!texts?.[a.defaultLocale]?.trim()) out[id] = 'Write this in the default language.';
    };
    if (step === 'languages' && !a.locales.length) out.locales = 'Choose at least one language.';
    if (step === 'elections') a.elections.forEach((e, i) => need(`election-${i}`, e.name));
    if (step === 'arrangement') {
      if (!a.arrangement) out.arrangement = 'Choose how the constituencies are arranged.';
      for (const [id] of this.groupNames) need(`group-${id}`, a.groups[id]);
    }
    return out;
  }
  save(step: SetupStep) {
    if (bed.knobs.stage !== 'new') return;
    this.saved = [...new Set([...this.saved, step])];
    if (this.saved.length < SETUP_STEPS.length) return;
    this.saved = [];
    bed.knobs.stage = 'set';
  }
  import(locales: Array<string>, defaultLocale: string) {
    this.answers = { ...blank(), locales, defaultLocale };
    this.saved = [];
    bed.knobs.stage = 'imported';
  }
  /** Answers for a project that the options say has been set up. */
  fill() {
    const { defaultLocale: d } = this.answers;
    if (!this.answers.elections[0].name[d]) this.answers.elections = [{ ...election(), name: { [d]: 'Municipal election' } }];
    if (!this.answers.arrangement) Object.assign(this.answers, { arrangement: 'shared', groups: { shared: { [d]: 'Municipalities' } } });
  }
  reset() {
    this.answers = blank();
    this.saved = [];
    this.marked = [];
  }
}
export const setup = new Setup();
