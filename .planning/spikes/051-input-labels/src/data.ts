import { DataRoot, type AnyQuestionVariant } from '@openvaa/data';

const choices = (...labels: Array<string>) => labels.map((label, i) => ({ id: `c${i}`, label }));
const QUESTIONS = [
  { id: 'motto', type: 'text', name: 'Election slogan', info: 'One sentence, shown on your card.', required: true },
  { id: 'why', type: 'text', name: 'Why are you running?', customData: { longText: true } },
  { id: 'home', type: 'text', subtype: 'link', name: 'Website', customData: {} },
  { id: 'born', type: 'date', name: 'Date of birth' },
  { id: 'years', type: 'number', name: 'Years in the municipal council', min: 0, max: 60 },
  { id: 'job', type: 'singleChoiceCategorical', name: 'Education', choices: choices('Basic', 'Vocational', 'University degree') },
  { id: 'langs', type: 'multipleChoiceCategorical', name: 'Languages you speak', choices: choices('Finnish', 'Swedish', 'English', 'Sámi') },
  { id: 'themes', type: 'multipleText', name: 'Your main themes', customData: { maxItems: 3 } },
  { id: 'order', type: 'preferenceOrder', name: 'Rank what the city should spend on first', choices: choices('Public transport', 'Schools and day care', 'Libraries', 'Parks') },
  { id: 'top', type: 'preferenceOrder', name: 'Your three most important themes', choices: choices('Public transport', 'Schools and day care', 'Libraries', 'Parks', 'Housing'), minSelections: 1, maxSelections: 3 },
  { id: 'first', type: 'boolean', name: 'I am standing for the first time' }
];
const root = new DataRoot();
root.provideQuestionData({
  categories: [{ id: 'info', name: 'About you' }],
  questions: QUESTIONS.map((q) => ({ ...q, categoryId: 'info' })) as never
});
export const question = (id: string) => root.getQuestion(id) as AnyQuestionVariant;
export const profileQuestions = QUESTIONS.filter((q) => q.type !== 'preferenceOrder').map((q) => question(q.id));
export const answers: Record<string, { value: unknown }> = {
  motto: { value: { en: 'Better buses for everyone', fi: 'Paremmat bussit kaikille' } },
  why: { value: { en: 'I want the city to work for people who do not own a car.' } },
  years: { value: 4 },
  job: { value: 'c2' },
  langs: { value: ['c0', 'c2'] },
  themes: { value: [{ en: 'Public transport' }, { en: 'Schools' }] },
  first: { value: false }
};
export const PORTRAIT = `data:image/svg+xml,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="600" height="600" viewBox="0 0 60 60"><path fill="#9db7d6" d="M0 0h60v60H0z"/><circle cx="30" cy="23" r="11" fill="#fff"/><path fill="#fff" d="M8 60c0-16 10-22 22-22s22 6 22 22z"/></svg>')}`;
export const LOGO = PORTRAIT.replace('9db7d6', 'd6b19d');
