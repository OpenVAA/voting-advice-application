/**
 * Naming and focusing the fields of the branding editor's image forms.
 */

/**
 * An image file's name as a part of an id or a test id.
 * @param name - The name, e.g. `locale.fi.light`.
 * @returns The part, e.g. `locale-fi-light`.
 */
export function slug(name: string): string {
  return name.replaceAll('.', '-');
}

/**
 * Focus a control of an image form, and open the disclosure it is in first, because a control in a closed one takes no focus.
 * @param id - The id of the control. Nothing happens when it is undefined or names no element.
 */
export function focusImageField(id: string | undefined): void {
  const control = id ? document.getElementById(id) : null;
  const disclosure = control?.closest('details');
  if (disclosure) disclosure.open = true;
  control?.focus();
}
