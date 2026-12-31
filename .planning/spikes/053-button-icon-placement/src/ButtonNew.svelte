<!-- Today's `Button.svelte` with the placement asked for: the icon first, or last when it is a forward arrow, and no full width without a background. The markup is today's. -->
<script lang="ts">
  import { Icon } from '#lib/components/icon/index.ts';
  import { getComponentContext } from '#lib/contexts/component/index.ts';
  import { cn, concatClass, idRefs } from '#lib/utils/components.ts';
  import { Loading } from '#lib/components/loading/index.ts';
  import { bed } from './bed.svelte';
  import type { ButtonProps } from '#lib/components/button/Button.type';

  let {
    text,
    suffix = undefined,
    suffixProps = undefined,
    variant = 'normal',
    icon = null,
    iconPos,
    color = 'primary',
    href = undefined,
    disabled = undefined,
    disabledReasonId = undefined,
    disabledReason = undefined,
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

  /** The icons of an arrow that points forward, which stand after the text. */
  const FORWARD: Array<string> = ['next', 'skip', 'skipNext'];

  const hasBackground = $derived(variant === 'main' || variant === 'prominent' || variant === 'floating-icon');
  const hasText = $derived(variant !== 'icon' && variant !== 'floating-icon');
  // `left` and `right` of today's callers are left out: the default is what is tried.
  const effectiveIconPos = $derived(
    iconPos === 'top' && !hasBackground ? 'top' : icon && FORWARD.includes(icon) ? 'end' : 'start'
  );
  const atEdge = $derived(bed.knobs.background === 'edge');

  // Build classes reactively so that we can incorporate any changes to `icon` and `color` properties
  let classes = $derived.by(() => {
    // 1. Base classes
    let c = 'btn group relative flex flex-nowrap min-h-touch min-w-touch h-auto items-center gap-y-6 gap-x-6';

    // 2. Variant-defined classes
    switch (variant) {
      case 'icon':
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
        c += ` btn-ghost ${effectiveIconPos === 'top' ? 'justify-start' : 'justify-center'}`;
        if (effectiveIconPos === 'top' || (!icon && !loading && bed.knobs.textOnly === 'full')) c += ' w-full';
        else c += ` w-fit max-w-full ${bed.knobs.align === 'centre' ? 'mx-auto' : ''}`;
    }

    // 3. Icon position
    c += { top: ' flex-col', start: ' flex-row', end: ' flex-row-reverse' }[effectiveIconPos];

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
        lc += ' text-center';
        if (atEdge) lc += ' flex-grow';
        if (icon && atEdge) {
          // If an icon is used, add left or right margin so that the text is  nicely centered: ml/r is calculated so that it is the sum of the gap (4) and icon widths (24) = 28/16 rem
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
    data-spike={`${hasBackground ? 'bg' : 'none'} ${hasText && (icon || loading) ? effectiveIconPos : '-'}`}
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
  <span class={disabledWithReason ? 'tooltip' : 'contents'} data-tip={disabledWithReason ? disabledReason : undefined}
    >{@render element()}</span
  >{#if disabledWithReason}<span id={tooltipReasonId} hidden>{disabledReason}</span>{/if}
{:else}
  {@render element()}
{/if}
