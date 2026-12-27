import { textKey } from '#lib/utils/text/textKey.ts';

/**
 * The subdomain a name suggests: its letters without their marks and its digits, with a hyphen for everything between them. Empty when the name has neither.
 */
export function subdomainLabelOf(name: string): string {
  return textKey(name)
    .replace(/[^a-z0-9]+/g, '-')
    .slice(0, MAX_LABEL_LENGTH)
    .replace(/^-+|-+$/g, '');
}

/** The longest label DNS allows in a host. */
export const MAX_LABEL_LENGTH = 63;

/** `label` with `-<number>` after it, cut so that the whole stays a label. */
export function numberedLabel(label: string, number: number): string {
  const ending = `-${number}`;
  return `${label.slice(0, MAX_LABEL_LENGTH - ending.length).replace(/-+$/, '')}${ending}`;
}
