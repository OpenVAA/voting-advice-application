/**
 * Helpers for a form on the contestant page that holds no submit button and is submitted by a confirmation beside it.
 */

/**
 * Submit the form if its fields are valid, and otherwise report why on them.
 * @param form - The form, once it is mounted.
 */
export function submitIfValid(form: HTMLFormElement | undefined): void {
  if (form?.reportValidity()) form.requestSubmit();
}

/**
 * Keep Enter in a field from submitting a form without a submit button, which the browser would otherwise do for a form with a single field, so the form is only submitted through its confirmation.
 * @param event - The field's `keydown` event.
 */
export function preventImplicitSubmit(event: KeyboardEvent): void {
  if (event.key === 'Enter' && !event.isComposing) event.preventDefault();
}
