<!--@component

# Fold section

A bordered section around an `Expander` whose heading is a button that shows or folds its contents. The caller holds the state, so that it can open and fold several together.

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

- The disclosure is the shared `Expander`, whose button is inside an `h2`. The section is named by the button.

### Usage

```tsx
<FoldSection title="Matching" summary="How voters are matched" {open} onToggle={(next) => (open = next)} headingId="group-matching">
  <p>The settings</p>
</FoldSection>
```
-->

<script lang="ts">
  import { Expander } from '#lib/components/expander/index.ts';
  import { concatClass } from '#lib/utils/components.ts';
  import type { FoldSectionProps } from './FoldSection.type';

  let {
    title: name,
    summary,
    open,
    onToggle,
    headingId,
    lead,
    marks,
    children,
    testId,
    ...restProps
  }: FoldSectionProps = $props();
</script>

<section
  aria-labelledby={headingId}
  data-testid={testId}
  {...concatClass(restProps, 'border-base-300 rounded-lg border')}>
  <Expander
    bind:expanded={() => open, onToggle}
    headingLevel={2}
    buttonProps={{ id: headingId, 'data-testid': testId && `${testId}-toggle` }}
    iconColor="current"
    titleClass="p-md flex items-center text-start text-inherit"
    contentClass="p-md pt-0">
    {#snippet title()}
      <span class="gap-md flex min-w-0 grow items-center">
        {@render lead?.()}
        <span class="flex min-w-0 grow flex-col break-words">
          <span class="text-lg font-bold">{name}</span>
          {#if summary && !open}<span class="small-info font-normal">{summary}</span>{/if}
        </span>
        {@render marks?.()}
      </span>
    {/snippet}
    {@render children()}
  </Expander>
</section>
