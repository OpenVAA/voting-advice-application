import { KNOBS } from './knobs';

const KEY = 'openvaa-button-test-bed-2-knobs';
const defaults = Object.fromEntries(KNOBS.map((k) => [k.id, k.options[0][0]]));

function stored(): Record<string, string> {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? '{}');
  } catch {
    return {};
  }
}

class Bed {
  knobs = $state<Record<string, string>>({ ...defaults, ...stored() });
  set(id: string, value: string): void {
    this.knobs[id] = value;
    this.#save();
  }
  reset(): void {
    this.knobs = { ...defaults };
    this.#save();
  }
  #save(): void {
    try {
      localStorage.setItem(KEY, JSON.stringify(this.knobs));
    } catch {
      // Storage may be off
    }
  }
}
export const bed = new Bed();
