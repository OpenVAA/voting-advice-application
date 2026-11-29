<!--
@component A component for expanders that contain a title and some content. Use the `variant` prop to specify the expander type.

- `read-more`: the default style of the expander. Used, for example, for getting
  more information about a question.
- `question`: a more prominent style of the expander. Used in question listings
  to display a question that can be expanded to reveal further information.
- `category`: the most prominent style of the expander. Used for collapsible
  categories of items, such as questions.
- `question-help`: used to display questions and answers in the style of the help page.

### Properties

- `title`: The visible text of the toggle button, which also names the button. Either a string or a snippet; a snippet renders inside the button, so it must contain phrasing content only.
- `iconColor`: The color of the next-icon that is used in the expander. Default: `'secondary'`
- `iconPos`: The position of the next-icon that is used in the expander. Default: `'text'`
- `titleClass`: Variable with which to configure the expanders title if no variants are in use.
- `contentClass`: Variable with which to configure the expanders content if no variants are in use.
- `defaultExpanded`: Variable used to define if the expander is expanded or not by default.
- `edgeToEdge`: Whether the wrapper, the toggle button and the content take the app's edge-to-edge spacing. Default: `false`
- `variant`: Variable used to define a variant for the expander.
- Any valid attributes of a `<div>` element, applied to the wrapper.

You should not try to use a variant and customize at the same time.

### Callbacks

- `onExpand`: Triggered when the expander is expanded.
- `onCollapse`: Triggered when the expander is collapsed.

### Accessibility

- The expander follows the WAI-ARIA disclosure pattern: the toggle is a native button of type `button`, named by the title, so it never submits a surrounding form.
- `aria-expanded` on the button reflects the state. While expanded, `aria-controls` names the content element; while collapsed the content is not rendered and the button names no controlled element.
- Enter and Space operate the button natively.

### Usage

```tsx
<Expander title="Example title">
  <p>Example content<p/>
</Expander>

<Expander title="Example title" variant="category"  iconColor="primary"
  titleClass="bg-base-100 text-primary" contentClass="bg-base-300 text-info font-bold">
  <p>Example content<p/>
</Expander>
```
-->

<script lang="ts">
  import { Icon } from '$lib/components/icon';
  import { cn, concatClass } from '$lib/utils/components';
  import type { ExpanderProps } from './Expander.type';

  let {
    title,
    variant = 'read-more',
    iconColor = 'secondary',
    iconPos = 'text',
    titleClass: customTitleClass = '',
    contentClass: customContentClass = '',
    defaultExpanded = false,
    edgeToEdge = false,
    onExpand = undefined,
    onCollapse = undefined,
    children,
    ...restProps
  }: ExpanderProps = $props();

  const contentId = $props.id();

  ////////////////////////////////////////////////////////////////////
  // Handle expansion/collapse
  ////////////////////////////////////////////////////////////////////

  // `defaultExpanded` is a render-time-only prop; consumers do not toggle it after mount. Seed once, then own state locally.
  // svelte-ignore state_referenced_locally
  let expanded = $state(defaultExpanded);

  function toggleExpanded() {
    expanded = !expanded;
    if (expanded) {
      onExpand?.();
    } else {
      onCollapse?.();
    }
  }

  ////////////////////////////////////////////////////////////////////
  // Styling
  ////////////////////////////////////////////////////////////////////

  const edgeClass = $derived(edgeToEdge ? 'edgetoedge-x' : '');

  // 1. Base classes for the wrapper
  const wrapperClasses = $derived(cn('min-w-touch block h-auto w-full', edgeClass));

  // 2. The `category` variant always places the icon on the left.
  const effectiveIconPos = $derived(variant === 'category' ? 'left' : iconPos);

  const titleClasses = $derived.by(() => {
    let cls =
      'block w-full min-h-touch py-16 px-md text-center cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-base-content';
    switch (variant) {
      case 'read-more':
        cls += ' px-0 text-primary';
        break;
      case 'category':
        cls += ' text-xl bg-base-300 font-bold rounded-[inherit]';
        break;
      case 'question':
        cls += ' px-0 text-lg font-bold';
        break;
      case 'question-help':
        cls += ' text-lg font-bold flex flex-row justify-between text-left';
        break;
    }
    if (effectiveIconPos === 'left') {
      cls += ' flex items-center justify-center';
    }
    return cn(cls, edgeClass, customTitleClass);
  });

  const contentClasses = $derived.by(() => {
    let cls = 'p-md';
    switch (variant) {
      case 'read-more':
      case 'question':
        cls += ' px-0';
        break;
      case 'question-help':
        cls += ' text-left';
        break;
    }
    return cn(cls, edgeClass, customContentClass);
  });

  const iconClass = $derived(effectiveIconPos === 'text' ? 'inline-block whitespace-nowrap' : '');
</script>

<div {...concatClass(restProps, wrapperClasses)}>
  <button
    type="button"
    aria-expanded={expanded}
    aria-controls={expanded ? contentId : undefined}
    onclick={toggleExpanded}
    class={titleClasses}>
    {#if typeof title === 'string'}
      {title}
    {:else}
      {@render title()}
    {/if}
    <span
      class={cn(
        'ml-md transition-transform duration-200 ease-linear',
        expanded ? 'rotate-270' : 'rotate-90',
        iconClass
      )}>
      <Icon name="next" size="sm" color={iconColor} />
    </span>
  </button>
  {#if expanded}
    <div id={contentId} class={contentClasses}>
      {@render children?.()}
    </div>
  {/if}
</div>
