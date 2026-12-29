const four = [
  { en: 'Strongly disagree', fi: 'Täysin eri mieltä', sv: 'Helt av annan åsikt', da: 'Helt uenig', et: 'Ei nõustu üldse' },
  { en: 'Disagree', fi: 'Jokseenkin eri mieltä', sv: 'Delvis av annan åsikt', da: 'Uenig', et: 'Pigem ei nõustu' },
  { en: 'Agree', fi: 'Jokseenkin samaa mieltä', sv: 'Delvis av samma åsikt', da: 'Enig', et: 'Pigem nõustun' },
  { en: 'Strongly agree', fi: 'Täysin samaa mieltä', sv: 'Helt av samma åsikt', da: 'Helt enig', et: 'Nõustun täielikult' }
];
const neutral = { en: 'Neutral', fi: 'Ei samaa eikä eri mieltä', sv: 'Varken av samma eller annan åsikt', da: 'Neutral', et: 'Neutraalne' };
/** Ready-made sets of choices, whose words come in every language. */
export const SETS: Array<{ name: string; labels: Array<Record<string, string>> }> = [
  { name: 'Disagree to agree, 5 steps', labels: [four[0], four[1], neutral, four[2], four[3]] },
  { name: 'Disagree to agree, 4 steps', labels: four },
  { name: 'Yes, no', labels: [{ en: 'Yes', fi: 'Kyllä', sv: 'Ja', da: 'Ja', et: 'Jah' }, { en: 'No', fi: 'Ei', sv: 'Nej', da: 'Nej', et: 'Ei' }] }
];
