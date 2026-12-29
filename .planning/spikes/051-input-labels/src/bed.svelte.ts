import { KNOBS } from './knobs';

const STORE = 'openvaa-input-labels-1';
const ALL = KNOBS.flatMap((g) => g.knobs);
const defaults = Object.fromEntries(ALL.map((k) => [k.id, k.options[0][0]]));
const LOCALES = [
  { code: 'en', name: 'English' },
  { code: 'fi', name: 'Finnish' },
  { code: 'sv', name: 'Swedish' }
];

function stored(): Record<string, string> {
  try {
    return JSON.parse(localStorage.getItem(STORE) ?? '{}');
  } catch {
    return {};
  }
}

class Bed {
  /** What the page shows: the new fields, today's, or both. */
  show = $state<'both' | 'new' | 'today'>(matchMedia('(min-width: 1000px)').matches ? 'both' : 'new');
  narrow = $state(false);
  knobs = $state<Record<string, string>>({ ...defaults, ...stored() });
  locales = $derived(LOCALES.slice(0, Number(this.knobs.languages)));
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
