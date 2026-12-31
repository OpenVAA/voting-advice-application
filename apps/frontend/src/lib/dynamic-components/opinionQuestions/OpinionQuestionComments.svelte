<!--
@component What several entities have written of their answers to a question, behind a button. Each comment stands beside its writer's marker.

### Properties

- `comments`: The comments, each with whose it is.
- `question`: The question the comments are on.
- `open`: Bindable. Whether the comments are shown. Default: `false`
- Any valid attributes of a `<div>` element

### Accessibility

- The button names the question, says whether the comments are shown and controls their list. Each comment begins with its writer's name, which only assistive technology hears.
- The list unfolds at once with reduced motion.

### Usage

```tsx
<OpinionQuestionComments {question} comments={[{ answerer: { entity }, text }]} />
```
-->

<script lang="ts">
  import { Icon } from '#lib/components/icon/index.ts';
  import { AnswerMarker, QuestionOpenAnswer } from '#lib/components/questions/index.ts';
  import { getComponentContext } from '#lib/contexts/component/index.ts';
  import { concatClass } from '#lib/utils/components.ts';
  import { fold, unfolded } from '#lib/utils/smoothHeight.ts';
  import type { OpinionQuestionCommentsProps } from './OpinionQuestionComments.type';

  let { comments, question, open = $bindable(false), ...restProps }: OpinionQuestionCommentsProps = $props();

  const { t } = getComponentContext();

  const listId = $props.id();

  const toggleLabel = $derived(
    t(open ? 'questions.answers.hideComments' : 'questions.answers.showComments', { numComments: comments.length })
  );
</script>

<div {...concatClass(restProps, 'mt-4')}>
  <button
    type="button"
    class="text-secondary min-h-touch mx-auto flex cursor-pointer items-center gap-4 px-12 text-sm"
    aria-label={t('common.labelAndValue', { label: toggleLabel, value: question.text })}
    aria-expanded={open}
    aria-controls={listId}
    data-testid="opinion-question-comments-toggle"
    onclick={() => (open = !open)}>
    <span class="bg-primary size-4 rounded-full"></span>
    {toggleLabel}
    <span class={['transition-transform duration-200 motion-reduce:transition-none', open && 'rotate-180']}
      ><Icon name="expand" size="sm" /></span>
  </button>
  <div id={listId}>
    {#if open}
      <ul role="list" class="m-0 list-none p-0" transition:fold onintroend={unfolded}>
        {#each comments as { answerer, text }}
          <li class="bg-base-200 mt-8 mb-0 flex gap-8 rounded-md p-10" data-testid="opinion-question-comment">
            <AnswerMarker {answerer} class="size-24 text-[0.625rem]" />
            <span class="sr-only">{answerer.entity.name}</span>
            <QuestionOpenAnswer content={text} class="min-w-0 grow text-start *:[span]:m-0" />
          </li>
        {/each}
      </ul>
    {/if}
  </div>
</div>
