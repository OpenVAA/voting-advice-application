import { isVariantMessage } from './messageCatalog.ts';

/**
 * Writes the messages of the Paraglide catalogue as ICU messages, the syntax a project's own texts are stored in, so that a shipped text can be shown, reworded and sent to a translator in the syntax it is saved in. A template formats to the same text as the compiled message.
 */

/** One variant of a message: the literal each selector must equal, `*` for any, and the text. */
type Variant = { values: Readonly<Record<string, string>>; text: string };

/** A `local` declaration that formats an input as a date: the local's name, the input's and the options. */
const DATE_LOCAL = /^local (\w+) = (\w+): datetime (.+)$/;

/** The field of an ICU date skeleton for each option of a `datetime` declaration. */
const SKELETON_FIELDS: Readonly<Record<string, string>> = {
  'year=numeric': 'y',
  'month=numeric': 'M',
  'month=2-digit': 'MM',
  'month=long': 'MMMM',
  'day=numeric': 'd',
  'day=2-digit': 'dd'
};

/**
 * Write a message of the catalogue as an ICU message.
 * @param message - The message node: a text, or a variant message.
 * @returns The ICU message.
 * @throws For a message of a form the catalogue does not use, so that a new form is noticed when the application is built.
 */
export function icuTemplateOf(message: unknown): string {
  if (typeof message === 'string') return icuText(message, {}, false);
  const node = Array.isArray(message) && message.length === 1 ? message[0] : message;
  if (!isVariantMessage(node)) throw unsupported(message);
  const { declarations = [], selectors = [], match = {} } = node as VariantNode;

  const dates: Record<string, string> = {};
  for (const declaration of declarations) {
    if (/^input \w+$/.test(declaration)) continue;
    const local = DATE_LOCAL.exec(declaration);
    const fields = local?.[3].split(' ').map((option) => SKELETON_FIELDS[option]);
    if (!local || !fields?.every(Boolean)) throw unsupported(declaration);
    dates[local[1]] = `{${local[2]}, date, ::${fields.join('')}}`;
  }
  const variants = Object.entries(match).map(([key, text]): Variant => {
    const values = key.split(',').flatMap((part) => {
      const condition = /^\s*(\w+)=(\S+)\s*$/.exec(part);
      if (!condition) throw unsupported(key);
      return selectors.includes(condition[1]) ? [[condition[1], condition[2]]] : [];
    });
    return { values: Object.fromEntries(values), text };
  });
  return branches(variants, selectors, dates, false);
}

/** The members of a variant message. */
type VariantNode = { declarations?: Array<string>; selectors?: Array<string>; match?: Record<string, string> };

/** The variants written as nested choices, one level per selector. The first variant that matches wins, as in the compiled message. */
function branches(
  variants: ReadonlyArray<Variant>,
  [selector, ...rest]: ReadonlyArray<string>,
  dates: Readonly<Record<string, string>>,
  inPlural: boolean
): string {
  if (variants.length === 0) throw unsupported(selector);
  if (selector === undefined) return icuText(variants[0].text, dates, inPlural);
  const literals = [...new Set(variants.map(({ values }) => values[selector] ?? '*'))].filter((value) => value !== '*');
  if (literals.length === 0) return branches(variants, rest, dates, inPlural);
  const plural = literals.every((value) => /^-?\d+$/.test(value));
  const open = variants.some(({ values }) => (values[selector] ?? '*') === '*');
  // ICU asks every choice for a last resort: without a variant for any value, the last literal is it.
  const named = open ? literals : literals.slice(0, -1);
  function branch(value: string): string {
    const matching = variants.filter(({ values }) => ['*', value].includes(values[selector] ?? '*'));
    return `{${branches(matching, rest, dates, plural || inPlural)}}`;
  }
  const choices = [
    ...named.map((value) => `${plural ? '=' : ''}${value} ${branch(value)}`),
    `other ${branch(open ? '*' : literals.at(-1)!)}`
  ];
  return `{${selector}, ${plural ? 'plural' : 'select'}, ${choices.join(' ')}}`;
}

/**
 * A text with its placeholders, and every character that ICU gives a meaning to quoted: an apostrophe that would open a quote is doubled, a brace the catalogue escapes with a backslash is quoted, and so is `#` in a plural form, where it is the number.
 */
function icuText(text: string, dates: Readonly<Record<string, string>>, inPlural: boolean): string {
  return text.replace(/\\([\\{}])|'(?=['{}<>#])|#|\{(\w+)\}/g, (match, escaped?: string, name?: string) => {
    if (escaped) return escaped === '\\' ? escaped : `'${escaped}'`;
    if (name) return dates[name] ?? match;
    if (match === '#') return inPlural ? "'#'" : match;
    return "''";
  });
}

function unsupported(message: unknown): Error {
  return new Error(`The message ${JSON.stringify(message)} has no ICU form that the Admin App can show.`);
}
