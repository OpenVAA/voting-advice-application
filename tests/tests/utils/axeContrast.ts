/**
 * @file The text contrast axe leaves undecided in a plain scan, judged in a second pass of its `color-contrast` rule.
 *
 * Part of the scan core. `assertAxeScan` of `axeScan.ts` makes the pass on every scanned surface, through `judgeTextContrast` there, which holds the axe run; this module holds what is done to the page for it and how its result is read.
 *
 * axe gives no verdict on text it cannot name the background of. It lists such text under `incomplete`, which is not a violation. Three things of this application put text there without changing what the eye sees behind it, and this pass takes them away while axe reads the colours:
 *
 *   - A background image that lies behind no text. axe stops at any `background-image` other than `none`, whatever the image draws. daisyUI gives a button the two layers `none, var(--fx-noise)`, and sizes the second `calc(var(--noise, 0) * 100%)`: with no `--noise` in the theme it is 0% wide and draws nothing. Its select draws the arrow as two gradients of 4 by 4 pixels in the end padding. {@link uncoverBackgrounds} states what counts as such an image.
 *   - The transparent close button a modal dialog lays over its own contents.
 *   - What lies behind an opaque background. axe gives no verdict on a text whose lines, or whose first letter and the rest, lie over different elements, those that an opaque box hides included: the page behind a dialog or behind a bar that stays at the window's edge. Nor does it give one on a text of a modal dialog when the page behind has a positioned element with a `z-index` there: axe takes that element to lie above the dialog, which the browser always draws on top. Such a text is scanned once more on its own, with everything outside its nearest opaque box hidden, or, in a modal dialog, everything outside the dialog, the elements it stands in included. What covers a text inside its dialog so stays, and with it the lack of a verdict.
 *
 * Every other image stays, so text over a picture, a gradient or a video stays undecided. That is no failure, with one exception: the label of a button or a select must be judged (see {@link assertTextContrast}), so a control cannot leave the judged set unnoticed, as it would if a daisyUI release drew its buttons in another way.
 */
import { expect } from '@playwright/test';
import type { Page } from '@playwright/test';
import type { AxeResults } from './axeScan';

/** One check result of a node of an axe run. */
type AxeNode = AxeResults['incomplete'][number]['nodes'][number];

/** Text whose contrast is too small, in the terms a reader of the failure needs. */
export interface ContrastFailure {
  /** The selector of the element that holds the text. */
  element: string;
  /** The start of the element's markup, which holds its classes. */
  html: string;
  /** The text's colour, and the colour behind it. */
  colors: string;
  /** The measured ratio. */
  ratio: number;
  /** The least ratio the text's size and weight allow, as axe writes it, for example `4.5:1`. */
  required: string;
}

/** An element axe gave no verdict on. */
export interface UndecidedNode {
  /** The id of the axe rule. */
  rule: string;
  /** Why the rule gave no verdict: axe's message key, or the id of the check where it names none. */
  reason: string;
  element: string;
  html: string;
}

/** What the pass found. */
export interface TextContrast {
  failures: ReadonlyArray<ContrastFailure>;
  /** Every text still undecided. */
  undecided: ReadonlyArray<UndecidedNode>;
  /** Those of {@link TextContrast.undecided} that are the label of a button or a select. */
  undecidedControls: ReadonlyArray<UndecidedNode>;
  /** The number of texts judged inside the open dialogs, or `undefined` when no open dialog shows any. */
  judgedInDialog: number | undefined;
}

/** The controls whose label must always be judged. `.btn` and `.select` are also worn by links, labels and the text field of a searchable select. */
const CONTROL = 'button, [role="button"], input[type="submit"], input[type="button"], .btn, select, .select';

/** axe's reason for a text whose parts lie over different elements. */
const PARTLY_OVER_OTHERS = 'elmPartiallyObscuring';

/** axe's reason for a text it takes to lie under another element. */
const UNDER_ANOTHER = 'bgOverlap';

/** A dialog the browser draws above the whole page. */
const MODAL = 'dialog:modal';

/** What stands between the steps of a selector that leads into a frame or a shadow root. */
const FRAME_STEP = ' >>> ';

/**
 * Make the contrast pass and read its result.
 *
 * The pass takes several steps, and a page that is still hydrating may replace an element between two of them. The pass is then made again from its start, so that its result is of one page and no element is dropped from it unread.
 *
 * @param page - The page, with its animations ended.
 * @param scan - A run of axe's contrast rule through {@link withUncoveredBackgrounds}: of the page, or of the one element a selector names.
 * @returns The texts with too little contrast, and those that stay undecided.
 */
export async function readTextContrast(
  page: Page,
  scan: (alone?: string) => Promise<AxeResults>
): Promise<TextContrast> {
  let contrast: TextContrast | undefined;
  while (contrast === undefined) contrast = await readOnce(page, scan);
  return contrast;
}

/**
 * Assert that no text has too little contrast, that no label of a button or a select is left undecided, and that the text of an open dialog that shows any was judged.
 *
 * @param contrast - What {@link readTextContrast} read.
 */
export function assertTextContrast({ failures, undecidedControls, judgedInDialog }: TextContrast): void {
  expect.soft(failures, 'text with too little contrast').toEqual([]);
  expect.soft(undecidedControls, 'labels of buttons and selects whose contrast could not be judged').toEqual([]);
  if (judgedInDialog !== undefined)
    expect.soft(judgedInDialog, 'texts of the open dialog whose contrast was judged').toBeGreaterThan(0);
}

/** Make the pass once. The result is `undefined` when an element that must be looked at again has left the page. */
async function readOnce(page: Page, scan: (alone?: string) => Promise<AxeResults>): Promise<TextContrast | undefined> {
  const isGone = (selector: string): Promise<boolean> =>
    page.evaluate((selector) => document.querySelector(selector) === null, selector);
  const isInModal = (selector: string): Promise<boolean> =>
    page.evaluate(([selector, modal]) => document.querySelector(selector)?.closest(modal) != null, [selector, MODAL]);
  const results = await scan();
  const failing = nodesOf(results.violations);
  const passing = nodesOf(results.passes);
  const undecided: Array<UndecidedNode> = [];
  for (const node of undecidedNodes(results)) {
    const { element, reason } = node;
    const mayBeJudgedAlone =
      !element.includes(FRAME_STEP) &&
      (reason === PARTLY_OVER_OTHERS || (reason === UNDER_ANOTHER && (await isInModal(element))));
    if (!mayBeJudgedAlone) {
      undecided.push(node);
      continue;
    }
    let again: AxeResults;
    try {
      again = await scan(element);
    } catch (error) {
      if (await isGone(element)) return undefined;
      throw error;
    }
    const isSame = (other: AxeNode): boolean => selectorOf(other) === element;
    const [failed, passed] = [nodesOf(again.violations).filter(isSame), nodesOf(again.passes).filter(isSame)];
    failing.push(...failed);
    passing.push(...passed);
    if (failed.length + passed.length === 0) undecided.push(node);
  }
  const judged = [...failing, ...passing].map(selectorOf);
  const { gone, controls, dialogHasText, judgedInDialog } = await page.evaluate(
    ({ undecided, judged, control, modal, step }) => {
      // A selector into a frame is of a document this page does not own.
      const isInside = (selector: string, ancestor: string): boolean =>
        !selector.includes(step) && document.querySelector(selector)?.closest(ancestor) != null;
      // The transparent close button behind the dialog shows none, nor does a text cut to a pixel for screen readers.
      const showsText = (element: Element): boolean =>
        !element.closest('.modal-backdrop') &&
        element.checkVisibility({ opacityProperty: true, visibilityProperty: true }) &&
        element.clientWidth !== 1 &&
        [...element.childNodes].some((node) => node.nodeType === Node.TEXT_NODE && node.textContent?.trim());
      return {
        gone: undecided.some((selector) => !selector.includes(step) && document.querySelector(selector) === null),
        controls: undecided.map((selector) => isInside(selector, control)),
        dialogHasText: [...document.querySelectorAll(`${modal} *`)].some(showsText),
        judgedInDialog: judged.filter((selector) => isInside(selector, modal)).length
      };
    },
    { undecided: undecided.map(({ element }) => element), judged, control: CONTROL, modal: MODAL, step: FRAME_STEP }
  );

  if (gone) return undefined;
  return {
    failures: failing.map(toContrastFailure),
    undecided,
    undecidedControls: undecided.filter((_node, index) => controls[index]),
    judgedInDialog: dialogHasText ? judgedInDialog : undefined
  };
}

/**
 * Run an axe scan of the text contrast with what hides a background from axe taken away, and leave the page as it was found, also when the scan throws.
 *
 * @param page - The page, with its animations ended.
 * @param scan - The scan.
 * @param alone - The selector of the one element the scan is of, to hide also what an opaque box hides behind it.
 * @returns The scan's result.
 */
export async function withUncoveredBackgrounds<TResult>(
  page: Page,
  scan: () => Promise<TResult>,
  alone: string | null = null
): Promise<TResult> {
  const restore = await page.evaluateHandle(uncoverBackgrounds, alone);
  try {
    return await scan();
  } finally {
    await restore.evaluate((putBack) => putBack());
    await restore.dispose();
  }
}

/**
 * Take away what hides a background from axe, as the file's header lists it.
 *
 * A background image is taken away only when each of its layers is `none`, is sized to nothing in either direction, or is part of a select's arrow: a gradient on a `.select`, not repeated and at most 8 pixels in both directions. That is read from the element's computed style, not from its class, so a button that is given a picture keeps it.
 *
 * Every change to an element is an inline style, because axe writes the attributes of an element, but not its style, into the selector it reports it by. No element of the page makes a transition meanwhile: one that animates all its properties would cross-fade its image away, which axe would read as an image, and one inside a hidden element would stay visible until its transition ends.
 *
 * The page may still be hydrating, which resets the attributes of its elements, or may mount an element, so the changes are made again on every change of the document until the page is put back.
 *
 * Runs in the page, so it uses nothing from this module.
 *
 * @param alone - The selector of one element: everything outside the nearest opaque box that holds it is then hidden too, or everything outside its modal dialog when the box is in one. An element that stands in no such box, or in one that an ancestor makes translucent, is left as it is.
 * @returns A function that puts the page back as it was.
 */
function uncoverBackgrounds(alone: string | null): () => void {
  const ARROW_MAX = 8;
  const undo: Array<() => void> = [];

  // Adopted rather than added as an element, so that no content security policy refuses it.
  const noTransitions = new CSSStyleSheet();
  noTransitions.replaceSync('*, ::before, ::after { transition-property: none !important; }');
  document.adoptedStyleSheets.push(noTransitions);

  const override = (element: Element, property: string, value: string): void => {
    if (!(element instanceof HTMLElement || element instanceof SVGElement)) return;
    const { style } = element;
    if (style.getPropertyValue(property) === value && style.getPropertyPriority(property)) return;
    const hadStyle = element.hasAttribute('style');
    const previous = style.getPropertyValue(property);
    const priority = style.getPropertyPriority(property);
    style.setProperty(property, value, 'important');
    undo.unshift(() => {
      if (previous) style.setProperty(property, previous, priority);
      else style.removeProperty(property);
    });
    // Runs last, as the undoing runs in reverse.
    if (!hadStyle) undo.push(() => element.getAttribute('style') === '' && element.removeAttribute('style'));
  };

  /** Split a computed list at the commas outside parentheses and quotes. */
  const layersOf = (list: string): Array<string> => {
    const layers = [''];
    let depth = 0;
    let quoted = false;
    for (const char of list) {
      if (char === '"') quoted = !quoted;
      if (!quoted && char === '(') depth++;
      if (!quoted && char === ')') depth--;
      if (!quoted && depth === 0 && char === ',') layers.push('');
      else layers[layers.length - 1] += char;
    }
    return layers.map((layer) => layer.trim());
  };

  const liesBehindNoText = (element: Element, style: CSSStyleDeclaration): boolean => {
    const sizes = layersOf(style.backgroundSize);
    const repeats = layersOf(style.backgroundRepeat);
    return layersOf(style.backgroundImage).every((image, index) => {
      if (image === 'none') return true;
      const lengths = sizes[index % sizes.length].split(' ');
      if (lengths.some((length) => /^0(%|px)$/.test(length))) return true;
      return (
        element.matches('.select') &&
        image.startsWith('linear-gradient(') &&
        repeats[index % repeats.length] === 'no-repeat' &&
        lengths.length === 2 &&
        lengths.every((length) => length.endsWith('px') && parseFloat(length) <= ARROW_MAX)
      );
    });
  };

  /** The box outside which nothing shows behind the element. The search ends at a modal dialog, which the browser takes out of its ancestors. */
  const shieldOf = (element: Element | null): Element | null => {
    const modal = element?.closest('dialog:modal');
    let box: Element | null = null;
    for (let current = element; current; current = current.parentElement) {
      const { backgroundColor, opacity } = getComputedStyle(current);
      if (opacity !== '1') return null;
      // A computed colour with an alpha below 1 is written `rgba()` or with a slash.
      if (!/^(rgba|transparent)|\//.test(backgroundColor)) box ??= current;
      if (current === modal) return box && modal;
    }
    return box;
  };

  const uncover = (): void => {
    const idle = [...document.querySelectorAll('*')].filter((element) => {
      const style = getComputedStyle(element);
      return style.backgroundImage !== 'none' && liesBehindNoText(element, style);
    });
    for (const element of idle) override(element, 'background-image', 'none');

    document
      .querySelectorAll('dialog[open] > .modal-backdrop')
      .forEach((button) => override(button, 'visibility', 'hidden'));

    const shield = shieldOf(alone ? document.querySelector(alone) : null);
    const isModal = !!shield?.matches('dialog:modal');
    if (shield && isModal) override(shield, 'visibility', 'visible');
    for (let inner = shield; inner?.parentElement;) {
      const outer: Element = inner.parentElement;
      for (const sibling of outer.children) if (sibling !== inner) override(sibling, 'visibility', 'hidden');
      // The edge of a box that holds the dialog's element can lie behind its text, too.
      if (isModal) override(outer, 'visibility', 'hidden');
      inner = outer;
    }
  };

  uncover();
  const observer = new MutationObserver(uncover);
  observer.observe(document.documentElement, {
    subtree: true,
    childList: true,
    attributes: true,
    attributeFilter: ['class', 'style', 'open']
  });

  return () => {
    observer.disconnect();
    undo.forEach((step) => step());
    // The page takes its own styles back before its transitions, so that none runs on the way.
    document.documentElement.getBoundingClientRect();
    document.adoptedStyleSheets = document.adoptedStyleSheets.filter((sheet) => sheet !== noTransitions);
  };
}

/**
 * List every element a run gave no verdict on, by rule and reason.
 *
 * @param results - The result of the run.
 */
export function undecidedNodes({ incomplete }: AxeResults): Array<UndecidedNode> {
  return incomplete.flatMap(({ id, nodes }) =>
    nodes.map((node) => ({ rule: id, reason: reasonOf(node), element: selectorOf(node), html: startOf(node.html) }))
  );
}

function nodesOf(rules: AxeResults['passes']): Array<AxeNode> {
  return rules.flatMap(({ nodes }) => nodes);
}

function toContrastFailure(node: AxeNode): ContrastFailure {
  const { fgColor, bgColor, contrastRatio, expectedContrastRatio } = node.any[0].data;
  return {
    element: selectorOf(node),
    html: startOf(node.html),
    colors: `${fgColor} on ${bgColor}`,
    ratio: contrastRatio,
    required: expectedContrastRatio
  };
}

function reasonOf({ any, all, none }: AxeNode): string {
  const [check] = [...any, ...all, ...none];
  return check?.data?.messageKey ?? check?.id ?? 'none given';
}

/** The node's selector. Inside a frame or a shadow root axe gives a selector for each step, which are joined for the reader and match nothing in the page itself. */
function selectorOf({ target }: AxeNode): string {
  return target.flat().join(FRAME_STEP);
}

/** The start of a node's markup, without the inline style {@link uncoverBackgrounds} set on it, which axe may have cut short. */
function startOf(html: string): string {
  return html
    .replace(/ ?background-image:( none !important;|\.\.\.)/g, '')
    .replace(/ style=""/g, '')
    .replace(/\s+/g, ' ')
    .slice(0, 300);
}
