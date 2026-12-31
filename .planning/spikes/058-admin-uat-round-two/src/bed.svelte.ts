import { KNOBS } from './knobs';

const STORE = 'openvaa-admin-test-bed-2';
const ALL = KNOBS.flatMap((g) => g.knobs);
const defaults = Object.fromEntries(ALL.map((k) => [k.id, k.options[0][0]]));
export const LOCALES = [
  { code: 'en', name: 'English' },
  { code: 'fi', name: 'Finnish' },
  { code: 'sv', name: 'Swedish' },
  { code: 'da', name: 'Danish' },
  { code: 'et', name: 'Estonian' }
];

function stored(): Record<string, string> {
  try {
    return JSON.parse(localStorage.getItem(STORE) ?? '{}');
  } catch {
    return {};
  }
}

class Bed {
  knobs = $state<Record<string, string>>({ ...defaults, ...stored() });
  locales = $derived(LOCALES.slice(0, Number(this.knobs.languages)));
  /** The elections of the project. */
  elections = $derived(this.knobs.elections === '2' ? ['Municipal', 'Regional'] : ['Parliamentary 2027']);
  summary = $derived(
    KNOBS.map((g) => `${g.title}\n${g.knobs.map((k) => `- ${k.name}: ${k.options.find(([v]) => v === this.knobs[k.id])?.[1]}`).join('\n')}`).join('\n\n')
  );
  constructor() {
    $effect.root(() => {
      $effect(() => {
        const text = JSON.stringify(this.knobs);
        try {
          localStorage.setItem(STORE, text);
        } catch {
          // Without storage the choices last until the page is closed.
        }
      });
    });
  }
  reset() {
    this.knobs = { ...defaults };
  }
}
export const bed = new Bed();
