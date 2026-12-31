<!--
@component Opinion questions one after the other, with the user's answers, those of entities or both, and the user's controls for them.

The pinned questions stand first, before the first category. When at least half of the questions use the same side-by-side scale, the names of its choices stand once, below the first question in view that uses it, and stick to the top while the list is scrolled.

### Dynamic component

This is a dynamic component, because its questions read the settings and send tracking events via `AppContext`. The user's own answers, weights and pins are given as properties, so it can be used in any app.

### Properties

- `questions`: The opinion questions, in the order to show them.
- `entities`: The entities whose answers to show with the user's. Default: `[]`
- `answers`: The user's own answers. Default: `undefined`
- `questionWeights`: The user's question weights. Default: `undefined`
- `pinnedQuestions`: The user's pinned questions. Default: `undefined`
- `variant`: `'default'` opens one question at a time for editing, `'compact'` has all of them open. Default: `'default'`
- `editable`: Whether the user can edit their answers and weights here. Default: `false`
- `categories`: How the questions show their categories. `'none'` leaves them out. With `'headings'` the questions stand under the names of their categories, which fold them, and the pinned ones, which stand before them, have the tags of theirs. With `'tags'` each question has the tag of its category, for an order that goes across them. Default: `'none'`
- Any valid attributes of a `<div>` element
- The CSS variable `--table-top`: How far from the top of the scrolled view the shared names stick. Default: `0px`
- The CSS variable `--table-pad`: The room at the sides of the content, inside lines and backgrounds as wide as the list. Default: `0.75rem`

### Accessibility

- Pinning or unpinning a question moves it, and the focus stays on its pin button. The questions in view stay in place.

### Usage

```tsx
<OpinionQuestionList {questions} entities={[candidate]} answers={voterCtx.answers} editable />
```
-->

<script lang="ts">
  import { onDestroy, tick } from 'svelte';
  import { SvelteSet } from 'svelte/reactivity';
  import { Icon } from '#lib/components/icon/index.ts';
  import { entityAnswerer } from '#lib/components/questions/index.ts';
  import { getComponentContext } from '#lib/contexts/component/index.ts';
  import { concatClass } from '#lib/utils/components.ts';
  import { unwrapEntity } from '#lib/utils/entities.ts';
  import { sharedScale } from '#lib/utils/questions/index.ts';
  import { fold, holdInPlace, unfolded } from '#lib/utils/smoothHeight.ts';
  import OpinionQuestion from './OpinionQuestion.svelte';
  import type { Id } from '@openvaa/core';
  import type { AnyQuestionVariant } from '@openvaa/data';
  import type { OpinionQuestionListProps } from './OpinionQuestionList.type';

  let {
    questions,
    entities = [],
    answers,
    questionWeights,
    pinnedQuestions,
    variant = 'default',
    editable = false,
    categories = 'none',
    ...restProps
  }: OpinionQuestionListProps = $props();

  const { t } = getComponentContext();

  const answerers = $derived(
    entities.map((entity) => ({ ...entityAnswerer(entity), source: unwrapEntity(entity).entity }))
  );

  ////////////////////////////////////////////////////////////////////
  // Order and categories
  ////////////////////////////////////////////////////////////////////

  type Group = { id: Id; name?: string; questions: Array<AnyQuestionVariant> };

  /** The folded categories. */
  const folded = new SvelteSet<Id>();

  const groups = $derived.by((): Array<Group> => {
    const pinned = questions.filter(({ id }) => pinnedQuestions?.isPinned(id));
    const rest = questions.filter((question) => !pinned.includes(question));
    if (categories !== 'headings') return [{ id: '', questions: [...pinned, ...rest] }];
    const shown = [...new Set(rest.map(({ category }) => category))];
    return [
      ...(pinned.length ? [{ id: '', questions: pinned }] : []),
      ...shown.map((category) => ({
        id: category.id,
        name: category.name,
        questions: rest.filter((question) => question.category === category)
      }))
    ];
  });

  function toggleFolded(id: Id): void {
    if (!folded.delete(id)) folded.add(id);
  }

  ////////////////////////////////////////////////////////////////////
  // Shared choice names
  ////////////////////////////////////////////////////////////////////

  const scale = $derived(sharedScale(questions, [t('common.answer.no'), t('common.answer.yes')]));
  /** The question the names stand by, so they move on when its category is folded. */
  const firstOfScale = $derived(
    groups
      .filter(({ id }) => !folded.has(id))
      .flatMap(({ questions }) => questions)
      .find(({ id }) => scale?.questionIds.has(id))?.id
  );

  ////////////////////////////////////////////////////////////////////
  // Editing and pinning
  ////////////////////////////////////////////////////////////////////

  /** An answer waits for the next paint, so that the choice shows before every match is worked out again. */
  let waiting: (() => void) | undefined;

  function setAfterPaint(apply: () => void): void {
    setWaiting();
    waiting = apply;
    requestAnimationFrame(() => setTimeout(setWaiting));
  }
  function setWaiting(): void {
    const apply = waiting;
    waiting = undefined;
    apply?.();
  }
  onDestroy(setWaiting);

  let root = $state<HTMLElement>();
  let openId = $state<Id>();

  function togglePin(id: Id): void {
    const boxes = [...(root?.querySelectorAll<HTMLElement>('[data-question] > :first-child') ?? [])];
    const index = boxes.findIndex((box) => box.parentElement?.dataset.question === id);
    const neighbour = boxes[index + 1] ?? boxes[index - 1];
    const top = neighbour?.getBoundingClientRect().top;
    pinnedQuestions?.toggle(id);
    void tick().then(() => {
      if (neighbour?.isConnected) holdInPlace(neighbour, top);
      root
        ?.querySelector<HTMLElement>(`[data-question="${CSS.escape(id)}"] [aria-pressed]`)
        ?.focus({ preventScroll: true });
    });
  }
</script>

<div bind:this={root} {...concatClass(restProps, 'text-neutral @container')}>
  {#each groups as group (group.id)}
    {#if group.name}
      <h3 class="bg-base-300 border-base-100 border-t">
        <button
          type="button"
          class="text-md focus-visible:outline-base-content flex min-h-48 w-full cursor-pointer items-center justify-between gap-8 px-(--table-pad,0.75rem) py-8 text-start font-bold focus-visible:outline-2 focus-visible:-outline-offset-2"
          aria-expanded={!folded.has(group.id)}
          data-testid="opinion-question-category"
          onclick={() => toggleFolded(group.id)}>
          {group.name}
          <span
            class={[
              'transition-transform duration-200 motion-reduce:transition-none',
              !folded.has(group.id) && 'rotate-180'
            ]}><Icon name="expand" /></span>
        </button>
      </h3>
    {/if}
    {#if !folded.has(group.id)}
      <!-- Without a box, so that the shared names stick for as long as the whole list is in view. While it folds it has one, without the padding of a list. -->
      <ul role="list" class="contents p-0" transition:fold onintroend={unfolded}>
        {#each group.questions as question (question.id)}
          {@const { id } = question}
          <OpinionQuestion
            {question}
            {variant}
            answer={answers?.answers[id]}
            hasOwnAnswers={!!answers}
            compare={answerers.map(({ source, ...answerer }) => ({ ...answerer, answer: source.getAnswer(question) }))}
            editable={editable && !!answers}
            pinnable={!!pinnedQuestions?.enabled}
            pinned={pinnedQuestions?.isPinned(id)}
            weightOptions={answers && questionWeights?.enabled ? questionWeights.options : []}
            weight={questionWeights?.getWeight(id)}
            open={openId === id}
            showCategory={categories !== 'none' && !group.name}
            headingLevel={group.name ? 'h4' : 'h3'}
            showNames={!scale?.questionIds.has(id)}
            sharedNames={id === firstOfScale ? scale?.names : undefined}
            onAnswer={(value) => setAfterPaint(() => answers?.setAnswer(id, value))}
            onDelete={() => {
              setWaiting();
              answers?.deleteAnswer(id);
            }}
            onWeight={(weight) => questionWeights?.setWeight(id, weight)}
            onPin={() => togglePin(id)}
            onOpen={() => (openId = id)}
            onDone={() => (openId = undefined)}
            data-question={id} />
        {/each}
      </ul>
    {/if}
  {/each}
</div>
