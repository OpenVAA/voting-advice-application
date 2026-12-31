<!--
@component Show a definition popup when hovering over a term.

### Properties

- `definition`: The text to show in the definition popup.
- `position`: Position of the tooltip relative to the term. Default: `'bottom'`
- `showUnderline`: Whether to show the underline styling. Default: `true`
- `forceShow`: Whether to force show the tooltip. Default: `false`
- Any valid attributes of a `span` element.

### Accessibility

The trigger is a focusable `button` (W3C APG tooltip pattern) whose accessible name is the term text; the definition popup uses the `tooltip` role and is linked via `aria-describedby` while shown. The popup stays while the pointer is over it, and `Escape` hides it without closing a drawer or a modal the term is in (WCAG 2.1 SC 1.4.13).

### Usage

```tsx
<Term definition="Hovering is an act of levitation">
  Hover over me
</Term>
```
-->

<script lang="ts">
  import { concatClass } from '#lib/utils/components.ts';
  import type { TermProps } from './Term.type';

  let {
    definition,
    position = 'bottom',
    showUnderline = true,
    forceShow = false,
    children,
    ...restProps
  }: TermProps = $props();

  const VERTICAL_PADDING = 20;
  const definitionId = $props.id();

  let triggerElement: HTMLSpanElement;
  // $state so `bind:this` clears to undefined on unmount and the position $effect re-runs when the popup mounts.
  let definitionDiv = $state<HTMLDivElement | undefined>();
  let leftPadding = $state(0);
  let rightPadding = $state(0);

  // The definition popup is only mounted while the term or its popup is hovered, or the term is focused (or `forceShow`), so it stays out of the host heading's text content and accessible name otherwise. W3C APG tooltip pattern: reveal on hover + keyboard focus, associate via `aria-describedby` while shown.
  let hovered = $state(false);
  let focused = $state(false);
  // `dismissed` overrides the hover/focus reveal so the popup can be closed in place (Escape key or clicking the trigger) without moving the pointer or focus — WCAG 2.1 AA SC 1.4.13 (Content on Hover or Focus) dismissibility.
  let dismissed = $state(false);
  /** Whether the popup was visible when the latest pointer press began. */
  let visibleAtPress = false;
  const visible = $derived(!dismissed && (forceShow || hovered || focused));
  // Places the popup's transparent hover bridge on the side facing the trigger.
  const hoverBridgeSide = $derived(position === 'top' ? 'before:top-full' : 'before:bottom-full');

  // Clear the dismissal once the trigger is no longer hovered or focused so a subsequent hover/focus reveals the definition again.
  $effect(() => {
    if (!hovered && !focused) dismissed = false;
  });

  /**
   * Toggle the definition popup. Gives the trigger `button` real activation behaviour (click / Enter / Space) so its announced role matches what it does — WCAG 2.1 AA SC 4.1.2 (Name, Role, Value).
   *
   * A pointer press toggles what was shown when it began: a tap on a touch screen also hovers and focuses the term before its click, so the definition it opened would close at once.
   */
  function toggle(event: MouseEvent): void {
    const isKeyboard = event.detail === 0;
    dismissed = isKeyboard ? visible : visibleAtPress;
  }

  /**
   * Hide the popup in place on Escape, wherever the focus is (WCAG 2.1 AA SC 1.4.13). The key is taken in the capture phase and its default prevented, so that a drawer or a modal the term is in, which skips a prevented event, does not also close.
   */
  function handleEscape(event: KeyboardEvent): void {
    if (event.key !== 'Escape' || event.defaultPrevented || !visible || !(hovered || focused)) return;
    dismissed = true;
    event.preventDefault();
  }

  // Position the popup once it is in the DOM (it cannot be measured at mount because it is conditionally rendered).
  $effect(() => {
    if (visible && definitionDiv) calculatePosition();
  });

  /**
   * The horizontal bounds the tooltip is visible in: the window's, narrowed by every ancestor that clips or scrolls its content.
   */
  function visibleBounds(element: HTMLElement): { left: number; right: number } {
    let left = 0;
    let right = window.innerWidth;
    for (let parent = element.parentElement; parent && parent !== document.body; parent = parent.parentElement) {
      if (!/auto|scroll|hidden|clip/.test(getComputedStyle(parent).overflowX)) continue;
      const rect = parent.getBoundingClientRect();
      left = Math.max(left, rect.left);
      right = Math.min(right, rect.right);
    }
    return { left, right };
  }

  /**
   * Calculates the horizontal paddings that keep the tooltip within the view.
   */
  function calculatePosition() {
    if (!triggerElement || !definitionDiv) return;

    const triggerRect = triggerElement.getBoundingClientRect();
    const definitionRect = definitionDiv.getBoundingClientRect();

    const tooltipLeft = triggerRect.left + triggerRect.width / 2 - definitionRect.width / 2;
    const tooltipRight = tooltipLeft + definitionRect.width;
    const bounds = visibleBounds(triggerElement);

    leftPadding = definitionRect ? Math.max(0, bounds.left + VERTICAL_PADDING - tooltipLeft) : 0;
    rightPadding = definitionRect ? Math.max(0, tooltipRight - bounds.right + VERTICAL_PADDING) : 0;
  }
</script>

<svelte:window
  onresize={() => {
    if (visible) calculatePosition();
  }} />
<svelte:document onkeydowncapture={handleEscape} />

<!-- bind: keep — triggerElement is plain let; read in calculatePosition. The trigger is a real
     <button> (W3C APG toggletip): it owns keyboard focus + Enter/Space/click activation, so the announced "button" role matches real behaviour (WCAG 4.1.2) and no misleading role-on-a-span + tabindex is needed. aria-describedby links the definition while shown; aria-expanded reflects the popup state. The hover handlers sit on the wrapping span, which contains both trigger and popup, so the definition stays while the pointer is over it (WCAG 2.1 SC 1.4.13, hoverable); the popup's transparent `before:` strip spans the gap between them. The button is unstyled/inline (Tailwind preflight already resets its bg, border, padding, margin and inherits font + colour) so the term renders as plain inline text.
     Markup is whitespace-FLUSH (the `></button\n  >{#if` trick, mirroring QuestionHeading): a stray text-node space anywhere between the trigger text and the conditional popup would leak into the
     host heading's text (e.g. "Likert  7"). -->
<!-- svelte-warning: accepted — the span's hover handlers only keep the popup open under the pointer; the keyboard reaches the same content through the focusable trigger button. -->
<!-- svelte-ignore a11y_no_static_element_interactions -->
<span
  class="group relative"
  bind:this={triggerElement}
  onmouseenter={() => (hovered = true)}
  onmouseleave={() => (hovered = false)}
  ><button
    type="button"
    class="inline appearance-none"
    aria-describedby={visible ? definitionId : undefined}
    aria-expanded={visible}
    data-testid="voter-questions-term-trigger"
    onpointerdown={() => (visibleAtPress = visible)}
    onclick={toggle}
    onfocusin={() => (focused = true)}
    onfocusout={() => (focused = false)}
    ><span
      {...concatClass(
        restProps,
        showUnderline ? 'underline underline-offset-[0.2em] decoration-primary decoration-dotted' : ''
      )}>{@render children?.()}</span
    ></button
  >{#if visible}<!-- bind: keep — definitionDiv is $state; read in calculatePosition ($effect + onresize) -->
    <div
      bind:this={definitionDiv}
      id={definitionId}
      data-testid="voter-questions-term-popup"
      class="bg-base-200 text-md text-neutral absolute right-auto bottom-auto left-1/2 z-10 w-max rounded-md p-10 font-normal opacity-100 shadow-md before:absolute before:inset-x-0 before:h-10 before:content-[''] {hoverBridgeSide}"
      style={`transform: translateX(calc(-50% ${leftPadding ? `+ ${leftPadding.toFixed()}px` : `- ${rightPadding.toFixed()}px`})); max-width: min(20rem, calc(100vw - 2rem)); ${
        position === 'top' ? 'bottom: calc(100% + 0.625rem);' : 'top: calc(100% + 0.625rem);'
      }`}
      role="tooltip">
      {definition}
    </div>{/if}</span>
