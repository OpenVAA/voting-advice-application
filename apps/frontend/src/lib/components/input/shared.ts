/**
 * Shared constants between the `Input` and `InputGroup` components and the `Input` parts in `./parts`.
 *
 * The element classes below were private to `Input.svelte` until its four complex markup branches were extracted into parts. Both sides need them — the parts render the extracted branches, `Input` still renders the two single-element branches inline — so they live here rather than being duplicated or threaded through as props.
 */
export const iconBadgeClass = 'my-auto flex-shrink-0';
export const infoClass = 'm-md small-info';
export const joinGap = 'gap-xs';
export const outsideLabelClass = 'font-bold text-secondary mx-md mb-8 mt-lg';

/** The row wrapping a single-line input together with its label and badges. The row draws the control's visible edge. */
export const inputContainerClass =
  'flex min-h-touch items-center justify-between gap-2 overflow-hidden rounded-lg bg-[var(--inputBgColor)] vaa-control-edge';
/**
 * The label rendered inside an input row, in small caps. A row has to hold a label of any length beside its control, so the label wraps between words, as every `.label` does by the project's rule in `app.css`. The row gives the label the width of its text on one line whenever the control keeps its minimum width beside it (see {@link inputAndIconContainerClass}); only a longer label wraps. A word that fits on a line of its own is never broken: the label keeps a minimum width, and a one-word label would otherwise lose its last letter to a second line when the control is at its narrowest. A word wider than the whole label, such as a long compound beside a control at its minimum on a phone, breaks where it reaches the label's edge, so that it stays inside the label's box instead of running over the control: `.label` is a flex container, whose text is never narrower than its longest word unless a word may break anywhere (`wrap-anywhere`).
 */
export const inputLabelClass =
  'label-sm label pointer-events-none min-w-[4rem] mx-md my-2 px-0 text-secondary wrap-anywhere';
/**
 * The wrapper holding the input element itself and any trailing badges or buttons. It asks for no width of its own and takes whatever the label leaves, down to the minimum width of what it holds: the label is given its one-line width first, and shrinks only once the control is at that minimum. A wrapper that asked for its contents' width would have an input's default width, with any button beside it, squeeze a label that fits onto a second line.
 */
export const inputAndIconContainerClass = 'flex flex-1 justify-end items-center pr-8';
/** The `input` element itself. It keeps a minimum width beside a long label and any button that follows it. */
export const inputClass =
  'input input-sm input-ghost grow px-0 text-start w-full min-w-xxl disabled:border-none disabled:bg-[var(--inputBgColor)] disabled:text-neutral';
/** The text input of the combobox of the `select` and `select-multiple` kinds. It keeps a minimum width beside a long label, and draws no edge of its own inside the row's. */
export const selectClass =
  'select select-sm grow text-start w-full min-w-xxl !bg-transparent !border-0 disabled:bg-[var(--inputBgColor)]';
/** The `textarea` element itself, which draws the control's visible edge. */
export const textareaClass =
  'textarea bg-[var(--inputBgColor)] resize-none px-md py-sm !outline-none disabled:bg-[var(--inputBgColor)] disabled:text-neutral vaa-control-edge';

/**
 * How long, in milliseconds, typing in a textarea that commits while typing must pause before `Input` reports the text.
 */
export const TEXTAREA_COMMIT_DELAY_MS = 1000;
