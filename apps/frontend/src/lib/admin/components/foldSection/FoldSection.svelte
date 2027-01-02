<!--@component

# Fold section

A bordered section whose heading is a button that shows or folds its contents. The caller holds the state, so that it can open and fold several together.

### Properties

- `title`: the section's title, which names its button.
- `summary`: a sentence below the title while the section is folded.
- `open`: whether the section shows its contents.
- `onToggle`: called when the button is pressed, with the state asked for.
- `headingId`: the id of the button, which an address can name.
- `lead`: what stands before the title, such as a number or a tick. Phrasing content only.
- `marks`: what stands at the end of the heading, before the arrow. Phrasing content only.
- `children`: the contents, rendered only while the section is open.
- `testId`: the test id of the section; its button has it with `-toggle`.
- Any valid attributes of a `<section>` element.

### Accessibility

- The WAI-ARIA disclosure pattern: a native button inside an `h2`, with `aria-expanded`, and `aria-controls` while the contents are rendered. The section is named by the button.

### Usage

```tsx
<FoldSection title="Matching" summary="How voters are matched" {open} onToggle={(next) => (open = next)} headingId="group-matching">
  <p>The settings</p>
</FoldSection>
```
-->

<script lang="ts">
  import { Icon } from '#lib/components/icon/index.ts';
  import { concatClass } from '#lib/utils/components.ts';
  import type { FoldSectionProps } from './FoldSection.type';

  let { title, summary, open, onToggle, headingId, lead, marks, children, testId, ...restProps }: FoldSectionProps =
    $props();

  const contentId = $props.id();
</script>

<section
  aria-labelledby={headingId}
  data-testid={testId}
  {...concatClass(restProps, 'border-base-300 rounded-lg border')}>
  <h2>
    <button
      type="button"
      id={headingId}
      class="min-h-touch gap-md p-md focus-visible:outline-base-content flex w-full cursor-pointer items-center rounded-[inherit] text-start focus-visible:outline-2 focus-visible:outline-offset-2"
      aria-expanded={open}
      aria-controls={open ? contentId : undefined}
      onclick={() => onToggle(!open)}
      data-testid={testId && `${testId}-toggle`}>
      {@render lead?.()}
      <span class="flex min-w-0 grow flex-col break-words">
        <span class="text-lg font-bold">{title}</span>
        {#if summary && !open}<span class="small-info font-normal">{summary}</span>{/if}
      </span>
      {@render marks?.()}
      <Icon name={open ? 'collapse' : 'expand'} aria-hidden="true" />
    </button>
  </h2>
  {#if open}
    <div id={contentId} class="p-md pt-0">
      {@render children()}
    </div>
  {/if}
</section>
