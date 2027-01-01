<!--
@component A component for buttons that mostly contain text and an icon. Use the `variant` prop to specify the button type. An `icon` stands before the text, or after it when it is an arrow that points forward; `iconPos` overrides that.

- `main`: A large, prominent button that is used for the main action of the page. In general, there should only be one of these on a page.
- `prominent`: A large, quite prominent button.
- `floating-icon`: A button with a large icon and no text. This is usually used for a floating action button.
- `icon`: A button containing only an icon. Note that you still need to provide the `text` property, which will be used as the `aria-label` and `title` of the button.
- `responsive-icon`: A button rendered as icon only on small screens but which exposes the text label on large screens.
- `secondary`: A button with a smaller (uppercase) text and possibly an icon.
- `normal`: The default button type, which usually consists of an icon and text.

Only `main` buttons have a backround color. The other variants use DaisyUI's `btn-ghost` class, i.e. they do not have a background color. Those with text are as wide as it, except with the icon on top, when they fill the width as the ones with a background do.

The button is rendered as an `<a>` element if `href` is supplied. Otherwise a `<button>` element will be used. Be sure to provide an `onclick` event handler or other way of making the item interactive. A button with `href` is a link to assistive technology; a caller whose `href` button performs an action rather than navigating passes `role="button"`.

### Properties

- `text`: The required text of the button. If `variant` is `icon`, the text will be used as the `aria-label` and `title` for the button. You can override both by providing them as attributes, e.g. `aria-label="Another text"`.
- `suffix`: Plain text shown after `text`, in normal weight and the secondary colour, e.g. how long until the button can be pressed. It is part of the button's name. Not shown for the `icon` and `floating-icon` variants.
- `suffixProps`: Attributes of the element that holds `suffix`, e.g. an `id` that describes the button and a `data-testid`.
- `icon`: The name of the icon to use in the button or `null` if no icon should be used. Default: `'next'` if `variant='main'`, otherwise `null`
- `color`: The color of the button or text. Default: `'primary'`
- `disabled`: Whether the button is disabled. This can also be used with buttons rendered as `<a>` elements.
- `disabledReasonId`: The id of the visible sentence that says why the button is disabled. While the button is `disabled`, not `loading`, and given this, it stays in the Tab order: it is rendered as a `<button>` marked `aria-disabled="true"` instead of natively disabled, is described first by the sentence, before any description the caller gives, and a press of it, by any means, neither calls `onclick`, submits a form nor follows `href`, but calls `onDisabledPress`. It looks the same as a natively disabled button.
- `disabledReason`: The sentence that says why the button is disabled, for a reason that needs no place on the page. It behaves as `disabledReasonId` does, the button described by a hidden copy of the sentence, and shows the sentence as the button's tooltip, on hover and on keyboard focus but not on touch. Pass this or `disabledReasonId`, not both.
- `variant`: Type of the button, which defines it's appearance. Default: `'normal'`
- `tight`: Makes the `icon` variant as wide as it is high, for a button that stands flush in a field or a row. Default: `false`
- `iconPos`: Position of the icon in the button: `start`, `end` or `top`. Only relevant if `icon` is not `null` and `variant` is not `icon` or `floating-icon`. `top` is not supported by `main`, `prominent` and `responsive-icon`. Default: `end` for the icons `next`, `skip` and `skipNext`, otherwise `start`
- `loading`: Set to `true` to show a loading spinner instead of the possible icon and disable the button. Default: `false`
- `loadingText`: The text shown when `loading` is `true`. Default: `t('common.loading')`
- `href`: The URL to navigate to. If this is not supplied be sure to provide an `onclick` event handler or other way of making the item interactive.
- Any valid attributes of either an `<a>` or `<button>` element depending whether `href` was defined or not, respectively.

### Callbacks

- `tooltipAlign`: Where the tooltip of a `disabledReason` stands: `'center'` over the button or `'end'`, with its end at the button's, for a button at the end of the page. Default: `'center'`
- `onDisabledPress`: Called when the button is pressed while it is disabled with a `disabledReasonId` or a `disabledReason`, e.g. to move focus to the field that needs attention.

### Snippet Props

- `badge`: A snippet for adding a badge to the button.

### Accessibility

A natively disabled button is left out of the Tab order, so a keyboard or screen reader user never reaches it or learns why it cannot be pressed. Where a user can be stuck not knowing why, pass `disabledReasonId` with `disabled` and show the reason as text beside the button, or pass `disabledReason` when the reason is obvious enough to live in a tooltip. The tooltip shows on mouse hover and on keyboard focus, but never on touch, so a reason a touch user must read belongs beside the button. Screen readers hear the reason once, through the description; the tooltip's text is drawn by CSS. Keep the plain `disabled` for a button that waits for something in progress.

### Reactivity

Reactivity is not supported for the property `variant`.

### Usage

```tsx
<Button onclick={next} variant="main" icon="next"
text="Continue"/>
<Button onclick={skip} icon="skip" iconPos="top" color="secondary"
text="Skip this question"/>
<Button onclick={resend} aria-disabled="true"
text="Send again" suffix="(in 12s)"/>
<p id="save-reason">Fill in your name to save.</p>
<Button onclick={save} disabled={!name} disabledReasonId="save-reason"
onDisabledPress={() => nameField.focus()} text="Save"/>
<Button onclick={addToList} variant="icon" icon="add"
text="Add to list">
 {#snippet badge()}<InfoBadge text="5" />{/snippet}
</Button>
```
-->

<script lang="ts">
  import { Icon } from '#lib/components/icon/index.ts';
  import { getComponentContext } from '#lib/contexts/component/index.ts';
  import { cn, concatClass, idRefs } from '#lib/utils/components.ts';
  import { Loading } from '../loading';
  import type { IconName } from '#lib/components/icon/index.ts';
  import type { ButtonProps } from './Button.type';

  let {
    text,
    suffix = undefined,
    suffixProps = undefined,
    variant = 'normal',
    icon = null,
    tight = false,
    iconPos = undefined,
    color = 'primary',
    href = undefined,
    disabled = undefined,
    disabledReasonId = undefined,
    disabledReason = undefined,
    tooltipAlign = 'center',
    onDisabledPress = undefined,
    onclick = undefined,
    loading = undefined,
    loadingText = undefined,
    badge,
    ...restProps
  }: ButtonProps = $props();

  ////////////////////////////////////////////////////////////////////
  // Get contexts
  ////////////////////////////////////////////////////////////////////

  const { t } = getComponentContext();

  ////////////////////////////////////////////////////////////////////
  // Handle loading state
  ////////////////////////////////////////////////////////////////////

  let effectiveText = $derived(loading ? loadingText || t('common.loading') : text);

  ////////////////////////////////////////////////////////////////////
  // Disabled state
  ////////////////////////////////////////////////////////////////////

  // `disabled` is non-standard on `<a>`. The `<a>` branch uses `aria-disabled` and drops `href` when disabled (WCAG 2.1 AA + `toBeDisabled()`-compatible); the `<button>` branch keeps native `disabled`, except when disabled with a `disabledReasonId`, which renders `aria-disabled` and stays focusable. `loading` also disables.
  const isDisabled = $derived(disabled || loading);

  const uid = $props.id();

  /** The id of the hidden copy of `disabledReason`, when the button is described by it. */
  const tooltipReasonId = $derived(disabledReason ? `${uid}-disabled-reason` : undefined);

  /** Whether the button is disabled with a reason it is described by, and so stays operable and in the Tab order. */
  const disabledWithReason = $derived(!!disabled && !loading && !!(disabledReasonId || tooltipReasonId));

  /** Whether the element is a `<button>` rather than an `<a>`. */
  const isButtonElement = $derived(href == null || disabledWithReason);

  /** The role per element: a `<button>`'s own, none on a link, whose role is implicit, and `link` on a disabled `<a>`, which has no `href` and so no implicit role. */
  const elementRole = $derived(isButtonElement ? 'button' : isDisabled ? 'link' : undefined);

  ////////////////////////////////////////////////////////////////////
  // Styling
  ////////////////////////////////////////////////////////////////////

  /** The arrows that point forward, which stand after the text. */
  const FORWARD_ICONS: ReadonlyArray<IconName> = ['next', 'skip', 'skipNext'];

  const effectiveIconPos = $derived.by(() => {
    const supportsTop = variant !== 'main' && variant !== 'prominent' && variant !== 'responsive-icon';
    if (iconPos && (iconPos !== 'top' || supportsTop)) return iconPos;
    return icon && FORWARD_ICONS.includes(icon) ? 'end' : 'start';
  });

  // Build classes reactively so that we can incorporate any changes to `icon` and `color` properties
  let classes = $derived.by(() => {
    // 1. Base classes
    let c = 'btn group relative flex flex-nowrap min-h-touch min-w-touch h-auto items-center gap-y-6 gap-x-6';

    // 2. Variant-defined classes
    switch (variant) {
      case 'icon':
        c += ` btn-ghost ${tight ? 'w-touch justify-center px-0' : 'justify-start'}`;
        break;
      case 'responsive-icon':
        c += ' btn-ghost justify-start';
        break;
      case 'floating-icon':
        c += ' justify-center rounded-full m-16';
        break;
      case 'main':
      case 'prominent':
        c += ' w-full justify-center';
        break;
      default:
        c += ` btn-ghost ${icon ? 'justify-start' : 'justify-center'} ${effectiveIconPos === 'top' ? 'w-full' : 'w-fit max-w-full'}`;
    }

    // 3. Icon position
    switch (effectiveIconPos) {
      case 'top':
        c += ' flex-col';
        break;
      case 'start':
        c += ' flex-row';
        break;
      case 'end':
        c += ' flex-row-reverse';
    }

    // 4. Set color
    if (color) {
      // For the main button type we can use the btn-primary etc. classes, for the others, we just set the text color
      c += ` ${variant === 'main' || variant === 'floating-icon' ? 'btn' : 'text'}-${color}`;
    }

    // 5. Apply default btn color for the `prominent` variant
    if (variant === 'prominent') c += ' btn-base-300';

    // 6. Apply bg color for the `floating-icon` variants
    if (variant === 'floating-icon') c += ' bg-primary';

    // 7. A button disabled with a reason takes pointer presses, which DaisyUI's disabled style turns away.
    if (disabledWithReason) c += ' !pointer-events-auto';

    return c;
  });

  /** The ids the button is described by: the reason while it is disabled with one, then the caller's. */
  const describedBy = $derived(
    idRefs(disabledWithReason ? disabledReasonId || tooltipReasonId : undefined, restProps['aria-describedby'])
  );

  /**
   * A press of a button disabled with a reason does nothing it would otherwise do, a form's submission included, and calls `onDisabledPress`; any other press calls `onclick`.
   */
  function handleClick(event: MouseEvent): void {
    if (disabledWithReason) {
      event.preventDefault();
      onDisabledPress?.(event);
      return;
    }
    onclick?.(event);
  }

  // The icon and the label are siblings under the root, whose text colour the icon's `fill-current` would otherwise follow, so each takes the disabled colour itself.
  const DISABLED_TEXT_CLASS =
    'group-disabled:text-neutral/20 group-aria-disabled:text-neutral/20 group-[.disabled]:text-neutral/20';

  let labelClass = $derived.by(() => {
    let lc = cn('first-letter:uppercase', DISABLED_TEXT_CLASS);

    // Finally, define the class for the text label
    switch (variant) {
      case 'main':
      case 'prominent':
        lc += ' flex-grow text-center';
        if (icon) {
          // If an icon is used, add a margin at the other end so that the text is nicely centered: it is calculated so that it is the sum of the gap (4) and icon widths (24) = 28/16 rem
          lc += effectiveIconPos === 'end' ? ' ms-[1.75rem]' : ' me-[1.75rem]';
        }
        break;
      case 'responsive-icon':
        lc += ` sr-only sm:not-sr-only small-label text-${color}`;
        break;
      case 'secondary':
        lc += ` small-label text-${color}`;
        break;
    }

    return lc;
  });
</script>

<!--
  A `<button>` carries the `button` role and an `<a href>` none, so it is announced as the link it is. A disabled `<a>` has its `href` dropped, which leaves it with no implicit role, so it names `link` itself and stays a disabled link with `aria-disabled`. A caller's own `role` wins.
-->
{#snippet element()}
  <!-- svelte-warning: accepted — the element is a `<button>` or an `<a>`, both interactive, but `<svelte:element>` resolves `this` at runtime, so the compiler reports the tag as static. -->
  <!-- svelte-ignore a11y_no_static_element_interactions -->
  <svelte:element
    this={isButtonElement ? 'button' : 'a'}
    role={elementRole}
    tabindex={isDisabled && !disabledWithReason ? -1 : 0}
    href={isDisabled ? undefined : href}
    aria-label={variant === 'icon' || variant === 'floating-icon' ? effectiveText : undefined}
    title={variant === 'icon' || variant === 'responsive-icon' ? effectiveText : undefined}
    disabled={href == null && isDisabled && !disabledWithReason ? true : undefined}
    aria-disabled={(href != null && isDisabled) || disabledWithReason ? 'true' : undefined}
    onclick={handleClick}
    {...concatClass({ ...restProps, 'aria-describedby': describedBy }, classes)}>
    {#if loading || icon}
      <div class="relative">
        {#if loading}
          <Loading inline size="sm" class="pe-2" aria-hidden="true" />
        {:else if icon}
          <Icon name={icon} class={DISABLED_TEXT_CLASS} />
        {/if}
        {#if variant !== 'main'}
          <div class="absolute -end-6 -top-8">
            {@render badge?.()}
          </div>
        {/if}
      </div>
    {/if}
    {#if variant !== 'icon' && variant !== 'floating-icon'}
      <div class={labelClass}>
        <span class="uc-first relative">
          {effectiveText}
          {#if suffix}
            <span {...concatClass(suffixProps ?? {}, 'font-normal text-secondary')}>{suffix}</span>
          {/if}
          {#if !icon && variant !== 'main'}
            <div class="absolute -end-20 -top-8">
              {@render badge?.()}
            </div>
          {/if}
        </span>
      </div>
    {/if}
    {#if variant === 'main'}
      <div class="absolute -end-6 -top-12">
        {@render badge?.()}
      </div>
    {/if}
  </svelte:element>
{/snippet}

<!-- A button given a `disabledReason` always sits in the tooltip wrapper, layout-neutral while it is enabled, so that it keeps its element, and its focus, when it is disabled or enabled. -->
{#if disabledReason}
  <span
    class={disabledWithReason ? ['tooltip', tooltipAlign === 'end' && 'tooltip-end'] : 'contents'}
    data-tip={disabledWithReason ? disabledReason : undefined}>{@render element()}</span
  >{#if disabledWithReason}<span id={tooltipReasonId} hidden>{disabledReason}</span>{/if}
{:else}
  {@render element()}
{/if}
