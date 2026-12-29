export const iconBadgeClass = 'my-auto flex-shrink-0';
export const infoClass = 'm-md small-info';
export const outsideLabelClass = 'font-bold text-secondary mx-md mb-8 mt-lg';
/** The label above a field, by the test bed's look: as above textareas today, or as the Admin App's own fields. */
export const labelLookClass = { grey: 'font-bold text-secondary mx-md mt-6 mb-6', admin: 'font-bold mt-6 mb-4' };
/** A single line whose small label (a language, or a hidden label once something is typed) is inside, above the text. Heights by the test bed. */
export const tallInputClass = { slight: 'h-[3.25rem] pt-[1.25rem] pb-[0.125rem]', roomy: 'h-[3.75rem] pt-[1.5rem] pb-[0.25rem]' };
export const insideLabelClass = {
  slight: 'small-label text-secondary pointer-events-none absolute start-[calc(var(--spacing-md)+1px)] top-[0.4375rem] z-3',
  roomy: 'small-label text-secondary pointer-events-none absolute start-[calc(var(--spacing-md)+1px)] top-[0.5625rem] z-3'
};

const surface = 'rounded-lg bg-[var(--inputBgColor)] vaa-control-edge';
/** A control that draws its own edge, so that its focus outline follows it. */
export const fieldClass = `${surface} input input-sm input-ghost w-full max-w-none min-w-0 min-h-touch px-md text-start disabled:bg-[var(--inputBgColor)] disabled:text-neutral`;
export const textareaClass = `${surface} textarea w-full resize-none px-md py-sm disabled:bg-[var(--inputBgColor)] disabled:text-neutral`;
/** The combobox: the end padding holds its arrow. */
export const selectClass = `${surface} max-w-none min-h-touch h-touch ps-md text-start w-full disabled:bg-[var(--inputBgColor)] disabled:text-neutral disabled:bg-none`;
/** What stands inside a field at its end: marks and buttons, each in a square of the field's height with nothing after the last. */
export const fieldEndClass = 'pointer-events-none absolute end-0 top-0 z-3 flex h-full items-center [&_button]:pointer-events-auto';
/** An icon button without padding of its own. */
export const tightButtonClass = 'w-touch justify-center px-0';
/** A row of a list: a chosen option, or an item with its text. It takes the outline of the text field in it. */
export const rowClass = `${surface} relative flex min-h-touch w-full items-center has-[input:focus-visible]:outline-2 has-[input:focus-visible]:outline-offset-2 has-[input:focus-visible]:outline-base-content`;
export const rowInputClass = 'text-ellipsis input input-sm input-ghost min-w-0 grow h-touch px-sm text-start !outline-none !bg-transparent !border-0 disabled:text-neutral';

/** The corners of the field at `index` of `count` joined ones: only the outer ones are round. */
export function cornerClass(index: number, count: number): string {
  return `${index > 0 ? 'rounded-t-none' : ''} ${index < count - 1 ? 'rounded-b-none' : ''}`;
}
/** Joins the element at `index` to the one above it: one line between them, and the focused one on top. */
export function overlapClass(index: number): string {
  return `relative focus-visible:z-2 focus-within:z-2 ${index > 0 ? '-mt-px' : ''}`;
}
/** Both, for a row that is its own box. */
export function joinedClass(index: number, count: number): string {
  return `${overlapClass(index)} ${cornerClass(index, count)}`;
}
/** A numbered line of a list: its number, and the field or row beside it. */
export const numberedClass = 'flex items-center gap-x-sm';
/** A sentence of guidance under a list, as under the ranking. */
export const guidanceClass = 'small-label mt-md text-secondary';
/** The room `slots` marks and buttons take at a field's end. */
export function endPadding(slots: number): string | undefined {
  return slots ? `calc(${slots} * var(--spacing-touch))` : undefined;
}
