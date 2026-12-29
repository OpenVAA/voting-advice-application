import type { Scale } from './types';

const four = [
  { en: 'Strongly disagree', fi: 'Täysin eri mieltä', sv: 'Helt av annan åsikt', da: 'Helt uenig', et: 'Ei nõustu üldse' },
  { en: 'Disagree', fi: 'Jokseenkin eri mieltä', sv: 'Delvis av annan åsikt', da: 'Uenig', et: 'Pigem ei nõustu' },
  { en: 'Agree', fi: 'Jokseenkin samaa mieltä', sv: 'Delvis av samma åsikt', da: 'Enig', et: 'Pigem nõustun' },
  { en: 'Strongly agree', fi: 'Täysin samaa mieltä', sv: 'Helt av samma åsikt', da: 'Helt enig', et: 'Nõustun täielikult' }
];
const neutral = { en: 'Neutral', fi: 'Ei samaa eikä eri mieltä', sv: 'Varken av samma eller annan åsikt', da: 'Neutral', et: 'Neutraalne' };
const now = [
  { en: 'Much less', fi: 'Paljon vähemmän', sv: 'Mycket mindre', da: 'Meget mindre', et: 'Palju vähem' },
  { en: 'As now', fi: 'Kuten nyt', sv: 'Som nu', da: 'Som nu', et: 'Nagu praegu' },
  { en: 'Much more', fi: 'Paljon enemmän', sv: 'Mycket mer', da: 'Meget mere', et: 'Palju rohkem' }
];
const scaleOf = (labels: Array<Record<string, string>>): Scale => labels.map((label, i) => ({ label, value: i + 1 }));
/** Ready-made sets of choices, whose words come in every language. */
export const SETS: Array<{ name: string; choices: Scale }> = [
  { name: 'Disagree to agree, 5 steps', choices: scaleOf([four[0], four[1], neutral, four[2], four[3]]) },
  { name: 'Disagree to agree, 4 steps', choices: scaleOf(four) },
  { name: 'Yes, no', choices: scaleOf([{ en: 'Yes', fi: 'Kyllä', sv: 'Ja', da: 'Ja', et: 'Jah' }, { en: 'No', fi: 'Ei', sv: 'Nej', da: 'Nej', et: 'Ei' }]) }
];
/** Two scales of the sample questions that are not ready-made sets, the latter with values set by hand. */
export const LESS_TO_MORE = scaleOf(now);
export const UNEVEN: Scale = four.map((label, i) => ({ label, value: [0, 1, 4, 5][i] }));

export const roundValue = (value: number) => Math.round(value * 10000) / 10000;
/** Whether the values are those that the order gives. */
export const isAutomatic = (scale: Array<{ value: number }>) => scale.every((c, i) => c.value === i + 1);
const steps = (values: Array<number>) => values.slice(1).map((v, i) => v - values[i]);
/** Whether every value is higher than the one before it, or every one lower. A missing value is neither. */
export const isMonotonic = (values: Array<number>) => steps(values).every((s) => s > 0) || steps(values).every((s) => s < 0);
export const isEven = (values: Array<number>) => steps(values).every((s, _, all) => Math.abs(s - all[0]) < 0.001);
