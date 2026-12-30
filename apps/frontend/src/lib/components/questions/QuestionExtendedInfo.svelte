<!--
@component Display the question's expandable information content: its info text, then its info sections, its arguments and, last, its terms as a list of each term and its explanation.

### Properties

- `question`: The question to show the info for.
- `title`: Optional title for the info, by default the question text.
- Any valid properties of a `<div>` element

### Callback properties

- `onSectionCollapse`: A callback triggered when an info section is collapsed, with the section's localised title. Mostly used for tracking.
- `onSectionExpand`: A callback triggered when an info section is expanded, with the section's localised title. Mostly used for tracking.

### Usage

```tsx
<QuestionExtendedInfo {question} />
```
-->

<script lang="ts">
  import { aiProvenanceOf, getCustomData } from '@openvaa/app-shared';
  import { getComponentContext } from '#lib/contexts/component/index.ts';
  import { concatClass } from '#lib/utils/components.ts';
  import { hasArguments } from '#lib/utils/questions/index.ts';
  import { sanitizeHtml } from '#lib/utils/sanitize.ts';
  import AiGeneratedLabel from './AiGeneratedLabel.svelte';
  import { Expander } from '../expander';
  import { QuestionArguments } from '.';
  import type { Snippet } from 'svelte';
  import type { QuestionExtendedInfoProps } from './QuestionExtendedInfo.type';

  let {
    question,
    title = undefined,
    onSectionCollapse = undefined,
    onSectionExpand = undefined,
    ...restProps
  }: QuestionExtendedInfoProps = $props();

  const { t } = getComponentContext();

  const info = $derived(question.info);
  const infoSections = $derived(getCustomData(question).infoSections);
  const terms = $derived(getCustomData(question).terms);
</script>

<!-- One collapsible section of the info -->
{#snippet section(title: string, testId: string | undefined, body: Snippet)}
  <Expander
    {title}
    titleClass="flex justify-between font-bold"
    contentClass="!text-start"
    data-testid={testId}
    onCollapse={() => onSectionCollapse?.(title)}
    onExpand={() => onSectionExpand?.(title)}>
    {@render body()}
  </Expander>
{/snippet}

<div {...concatClass(restProps, 'flex flex-col gap-lg justify-stretch')}>
  <h2 class="text-center">{title || question.text}</h2>
  <div class="prose">
    {@html sanitizeHtml(info)}
  </div>
  {#if infoSections?.length || hasArguments(question) || terms?.length}
    <div class="prose">
      {#each infoSections ?? [] as infoSection, index}
        {@const { title, content } = infoSection}
        {#if title}
          {#snippet infoSectionBody()}
            <!-- A language model's text is shown as text: markup in it is never interpreted. -->
            {#if aiProvenanceOf(infoSection)}
              <p class="whitespace-pre-line">{content}</p>
              <AiGeneratedLabel />
            {:else}
              {@html sanitizeHtml(content)}
            {/if}
          {/snippet}
          <!-- Per-infoSection testid (keyed by index) so the E2E
               expectInfoSections([...]) reader can enumerate sections. -->
          <div data-testid="voter-questions-info-section-{index}">
            {@render section(title, undefined, infoSectionBody)}
          </div>
        {/if}
      {/each}
      {#if hasArguments(question)}
        {#snippet argumentsBody()}
          <QuestionArguments {question} />
        {/snippet}
        <!-- Arguments-block testid (sibling to the per-section infoSection
             testids above) so the E2E expectArguments reader can expand the
             arguments Expander and read its per-group blocks. -->
        {@render section(t('questions.arguments.title'), 'voter-questions-arguments', argumentsBody)}
      {/if}
      {#if terms?.length}
        {#snippet termsBody()}
          <dl>
            {#each terms as term, index (index)}
              <dt class="mt-md font-bold first:mt-0">{term.title || term.triggers[0]}</dt>
              <dd class="ps-lg">
                {#if aiProvenanceOf(term)}
                  <span class="whitespace-pre-line">{term.content}</span>
                  <AiGeneratedLabel />
                {:else}
                  {@html sanitizeHtml(term.content)}
                {/if}
              </dd>
            {/each}
          </dl>
        {/snippet}
        {@render section(t('questions.terms.title'), 'voter-questions-terms', termsBody)}
      {/if}
    </div>
  {/if}
</div>
