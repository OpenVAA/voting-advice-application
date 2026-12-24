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
  import { getCustomData } from '@openvaa/app-shared';
  import { getComponentContext } from '#lib/contexts/component/index.ts';
  import { concatClass } from '#lib/utils/components.ts';
  import { hasArguments } from '#lib/utils/questions/index.ts';
  import { sanitizeHtml } from '#lib/utils/sanitize.ts';
  import { Expander } from '../expander';
  import { QuestionArguments } from '.';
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

<div {...concatClass(restProps, 'flex flex-col gap-lg justify-stretch')}>
  <h2 class="text-center">{title || question.text}</h2>
  <div class="prose">
    {@html sanitizeHtml(info)}
  </div>
  {#if infoSections?.length || hasArguments(question) || terms?.length}
    <div class="prose">
      {#each infoSections ?? [] as { title, content }, index}
        {#if title}
          <!-- Per-infoSection testid (keyed by index) so the E2E
               expectInfoSections([...]) reader can enumerate sections. -->
          <div data-testid="voter-questions-info-section-{index}">
            <Expander
              {title}
              titleClass="flex justify-between font-bold"
              contentClass="!text-left"
              onCollapse={() => onSectionCollapse?.(title)}
              onExpand={() => onSectionExpand?.(title)}>
              {@html sanitizeHtml(content)}
            </Expander>
          </div>
        {/if}
      {/each}
      {#if hasArguments(question)}
        {@const title = t('questions.arguments.title')}
        <!-- Arguments-block testid (sibling to the per-section infoSection
             testids above) so the E2E expectArguments reader can expand the
             arguments Expander and read its per-group blocks. -->
        <Expander
          {title}
          titleClass="flex justify-between font-bold"
          contentClass="!text-left"
          data-testid="voter-questions-arguments"
          onCollapse={() => onSectionCollapse?.(title)}
          onExpand={() => onSectionExpand?.(title)}>
          <QuestionArguments {question} />
        </Expander>
      {/if}
      {#if terms?.length}
        {@const title = t('questions.terms.title')}
        <Expander
          {title}
          titleClass="flex justify-between font-bold"
          contentClass="!text-left"
          data-testid="voter-questions-terms"
          onCollapse={() => onSectionCollapse?.(title)}
          onExpand={() => onSectionExpand?.(title)}>
          <dl>
            {#each terms as term, index (index)}
              <dt class="font-bold">{term.title || term.triggers[0]}</dt>
              <dd class="ps-lg">{@html sanitizeHtml(term.content)}</dd>
            {/each}
          </dl>
        </Expander>
      {/if}
    </div>
  {/if}
</div>
