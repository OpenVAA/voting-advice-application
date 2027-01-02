/**
 * The classes shared by `Input`, its parts in `./parts` and the fields that look like them.
 *
 * Every control draws its own edge, so that its focus outline follows the field. A badge or a button stands inside the field at its end.
 */
/** The icon of a required or locked badge. */
export const iconBadgeClass = 'my-auto flex-shrink-0';
/** The info line under a field. */
export const infoClass = 'm-md small-info';
/** The label above a field. */
export const labelClass = 'font-bold text-secondary mx-md my-6';

/** The surface and the edge of every control that is filled. */
export const surfaceClass =
  'rounded-lg bg-[var(--inputBgColor)] vaa-control-edge disabled:bg-[var(--inputBgColor)] disabled:text-neutral';
/** A single-line control. */
export const fieldClass = `${surfaceClass} input input-sm input-ghost w-full max-w-none min-w-0 min-h-touch px-md text-start`;
/** A multi-line control, filled with the `--inputBgColor` its container sets. */
export const textareaClass = `${surfaceClass} textarea block w-full resize-none px-md py-sm`;
/** The text input of a combobox, whose arrow stands in its end padding. */
export const selectClass = `${surfaceClass} max-w-none min-h-touch h-touch ps-md text-start w-full disabled:bg-none`;
/** A single-line control with a language label inside it, above the text. */
export const tallFieldClass = 'h-[3.25rem] pt-20 pb-2';
/** The language label inside a field. The field's wrapper is positioned. */
export const insideLabelClass =
  'small-label text-secondary pointer-events-none absolute start-[calc(var(--spacing-md)+1px)] top-[0.4375rem] z-3';
/** What stands inside a field at its end. Only its buttons take the pointer. */
export const fieldEndClass =
  'pointer-events-none absolute end-0 top-0 z-3 flex h-full items-center [&_button]:pointer-events-auto';

/** A row of a list, which takes the focus outline of the text input in it. */
export const rowClass = `${surfaceClass} relative flex min-h-touch min-w-0 grow items-center has-[input:focus-visible]:outline-2 has-[input:focus-visible]:outline-offset-2 has-[input:focus-visible]:outline-base-content`;
/** The text input in a row, which leaves the edge and the outline to the row. */
export const rowInputClass =
  'text-ellipsis input input-sm input-ghost min-w-0 grow h-touch text-start !outline-none !bg-transparent !border-0 disabled:text-neutral';
/** A line of a list: its number, and the field or row beside it. */
export const numberedClass = 'flex items-center gap-x-sm';

/** The end padding that keeps a field's text clear of the badges and buttons at its end, by their number. */
export const END_PADDING_CLASS = [
  '',
  'pe-touch',
  'pe-[calc(2*var(--spacing-touch))]',
  'pe-[calc(3*var(--spacing-touch))]'
];

/** The corners of the field at `index` of `count` joined ones: only the outer ones are round. */
export function cornerClass(index: number, count: number): string {
  return `${index > 0 ? 'rounded-t-none' : ''} ${index < count - 1 ? 'rounded-b-none' : ''}`;
}

/**
 * Joins the element at `index` to the one above it: one line between them, and the focused one on top.
 *
 * The focused one may hold an open list, so its level is above the `z-3` of what stands inside the next field, and below the `z-10` of the page's header and sticky form actions.
 */
export function overlapClass(index: number): string {
  return `relative focus-within:z-4 ${index > 0 ? '-mt-px' : ''}`;
}

/** The fill of a field: white on a shaded page, shaded on a white one. For `--inputBgColor`. */
export function inputBgColor(onShadedBg = false): string {
  return `var(--color-base-${onShadedBg ? '100' : '200'})`;
}
