/** The longest label DNS allows in a host. */
export const MAX_LABEL_LENGTH = 63;

/** The letters that have no decomposition into a basic letter and a mark. */
const LETTERS: Record<string, string> = { æ: 'ae', œ: 'oe', ø: 'o', ß: 'ss', đ: 'd', ł: 'l', þ: 'th', ð: 'd' };

/**
 * The subdomain a name suggests: its letters without their marks and its digits, with a hyphen for everything between them. Empty when the name has neither.
 */
export function subdomainLabelOf(name: string): string {
  return name
    .toLowerCase()
    .replace(/[æœøßđłþð]/g, (letter) => LETTERS[letter])
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .replace(/[^a-z0-9]+/g, '-')
    .slice(0, MAX_LABEL_LENGTH)
    .replace(/^-+|-+$/g, '');
}

/** `label` with `-<number>` after it, cut so that the whole stays a label. */
export function numberedLabel(label: string, number: number): string {
  const ending = `-${number}`;
  return `${label.slice(0, MAX_LABEL_LENGTH - ending.length).replace(/-+$/, '')}${ending}`;
}
