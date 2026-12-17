/**
 * The keys of a group of native radios, handled by the group itself so that they work the same in every browser, whatever content is shown between the radios: the arrow keys move to the next or previous radio and choose it, wrapping at either end, Home and End move to the first and last, and Enter chooses the focused radio when the radios belong to no form. In a form, Enter is left to submit it. Space is left to the browser, which chooses the focused radio.
 *
 * @param event - A keydown on one of the group's radios, as it bubbles to the group's element.
 * @param name - The name the group's radios share.
 * @param choose - Called with the radio to choose, unless it is already chosen. It writes the choice; focus is moved to the radio here.
 */
export function handleRadioGroupKeydown(
  event: KeyboardEvent,
  name: string,
  choose: (radio: HTMLInputElement) => void
): void {
  const radio = event.target;
  const group = event.currentTarget;
  if (!(radio instanceof HTMLInputElement) || radio.type !== 'radio' || radio.name !== name) return;
  if (!(group instanceof HTMLElement) || event.altKey || event.ctrlKey || event.metaKey) return;
  const radios = [
    ...group.querySelectorAll<HTMLInputElement>(`input[type="radio"][name="${CSS.escape(name)}"]`)
  ].filter((other) => !other.disabled);
  const current = radios.indexOf(radio);
  if (current < 0) return;
  let next: number;
  switch (event.key) {
    case 'ArrowDown':
    case 'ArrowRight':
      next = (current + 1) % radios.length;
      break;
    case 'ArrowUp':
    case 'ArrowLeft':
      next = (current - 1 + radios.length) % radios.length;
      break;
    case 'Home':
      next = 0;
      break;
    case 'End':
      next = radios.length - 1;
      break;
    case 'Enter':
      if (radio.form) return;
      next = current;
      break;
    default:
      return;
  }
  event.preventDefault();
  const target = radios[next];
  target.focus();
  if (!target.checked) choose(target);
}
