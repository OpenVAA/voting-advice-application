<!--
@component An opinion question among many: its text, the answers to it and the user's own controls for it, as a list item.

In the default variant the answers are shown until the user presses them, which opens the question for editing on a shade, with the importance and the buttons for deleting the answer, reading more and closing. The answers and comments of several others are then hidden. The compact variant is always open for editing and has small buttons.

An unfinished ranking or multiple choice is no answer yet: it is kept while the question is open, and a complete answer given earlier is deleted. An answer changed where the question is shown elsewhere replaces what the input holds.

### Dynamic component

This is a dynamic component, because it reads the settings and sends tracking events via `AppContext`. The user's answer, weight and pin are given as properties, so it can be used in any app.

### Properties

- `question`: The opinion question.
- `answer`: The user's own answer. Default: `undefined`
- `compare`: The answers of others to show with the user's. The open answer of a single one is shown, and those of several behind a button. The answers of several are hidden while the question is open. Default: `[]`
- `variant`: `'default'` or `'compact'`. Default: `'default'`
- `hasOwnAnswers`: Whether the user has answers of their own here. Default: `true`
- `editable`: Whether the user can answer the question here. Default: `false`
- `pinnable`: Whether the user can pin the question. Default: `false`
- `pinned`: Whether the question is pinned. Default: `false`
- `weightOptions`: The weights the user can give the question. Default: `[]`
- `weight`: The question's weight. Default: `1`
- `open`: Whether the question is open for editing in the default variant. Default: `false`
- `showCategory`: Whether the question has the tag of its category. Default: `false`
- `headingLevel`: The heading level of the question's text, `'h3'` or `'h4'`: one below that of the heading it stands under. Default: `'h4'`
- `showNames`: Whether the choices of a side-by-side scale are named. Default: `true`
- `sharedNames`: The choice names to show once below this question for all that use the same scale. Default: `undefined`
- Any valid attributes of an `<li>` element

### Callbacks

- `onAnswer`: Called with the value when the user gives an answer the question accepts.
- `onDelete`: Called when the user removes their answer, or changes it to one that is not complete.
- `onWeight`: Called with the weight the user picks, and with the default one when they delete their answer.
- `onPin`: Called when the user pins or unpins the question.
- `onOpen`: Called when the user opens the question.
- `onDone`: Called when the user is done with editing.

### Settings

- `questions.interactiveInfo.enabled`: Whether a question with extended info has the button that opens it.

### Tracking events

- `questionExtendedInfo_open`, `questionExtendedInfo_collapseSection`, `questionExtendedInfo_expandSection`: As in `QuestionInfo`.

### Accessibility

- Opening the question, or deleting its answer, moves the focus to its first control, or to the chosen one, and closing it back to the button that opened it. The question stays where it is on the screen, and its height changes at once with reduced motion.
- `sharedNames` are hidden from assistive technology, which hears the names from each question's own choices.

### Usage

```tsx
<OpinionQuestion {question} answer={answers.answers[question.id]} compare={[{ entity, answer }]} editable {open} />
```
-->

<script lang="ts">
  import { DEFAULT_QUESTION_WEIGHT, getCustomData } from '@openvaa/app-shared';
  import { tick, untrack } from 'svelte';
  import { Button } from '#lib/components/button/index.ts';
  import { CategoryTag } from '#lib/components/categoryTag/index.ts';
  import { Icon } from '#lib/components/icon/index.ts';
  import {
    AnswerMarker,
    inputEpoch,
    OpinionQuestionInput,
    questionInfoDrawer,
    QuestionOpenAnswer,
    QuestionText,
    QuestionWeightInput
  } from '#lib/components/questions/index.ts';
  import { getAppContext } from '#lib/contexts/app/index.ts';
  import { concatClass } from '#lib/utils/components.ts';
  import { hasExtendedInfo } from '#lib/utils/questions/index.ts';
  import { animateHeight, holdInPlace } from '#lib/utils/smoothHeight.ts';
  import OpinionQuestionComments from './OpinionQuestionComments.svelte';
  import OpinionQuestionTools from './OpinionQuestionTools.svelte';
  import type { Answer } from '@openvaa/data';
  import type { OpinionQuestionProps } from './OpinionQuestion.type';

  let {
    question,
    answer,
    compare = [],
    variant = 'default',
    hasOwnAnswers = true,
    editable = false,
    pinnable = false,
    pinned = false,
    weightOptions = [],
    weight = DEFAULT_QUESTION_WEIGHT,
    open = false,
    showCategory = false,
    headingLevel = 'h4',
    showNames = true,
    sharedNames,
    onAnswer,
    onDelete,
    onWeight,
    onPin,
    onOpen,
    onDone,
    ...restProps
  }: OpinionQuestionProps = $props();

  const ctx = getAppContext();
  const { t, track } = ctx;

  const compact = $derived(variant === 'compact');
  const isOpen = $derived(open && editable && !compact);
  const answering = $derived(isOpen || (compact && editable));
  const canOpen = $derived(editable && !answering);

  const ownAnswer = $derived(question.ensureAnswer(answer ?? undefined));
  const others = $derived(compare.filter(({ answer }) => question.ensureAnswer(answer ?? undefined) != null));
  const single = $derived(compare.length === 1 ? compare[0] : undefined);
  /** What the others have written of their answers, where the question lets them. */
  const comments = $derived(
    compare.flatMap(({ answer, ...answerer }) => {
      const text = commentOf(answer);
      return text ? [{ answerer, text }] : [];
    })
  );
  let commentsOpen = $state(false);
  /** The answers of others to show, with a mark on those of several that have a comment. */
  const compared = $derived(
    single ? compare : isOpen ? [] : compare.map((other) => ({ ...other, commented: !!commentOf(other.answer) }))
  );
  const withoutAnswer = $derived(single ? [] : compare.filter((other) => !others.includes(other)));

  function commentOf(answer: Answer | null | undefined): string | undefined {
    return getCustomData(question).allowOpen === false ? undefined : answer?.info?.trim() || undefined;
  }

  /** The notice saying who has not answered. */
  const notice = $derived.by(() => {
    if (compact || isOpen) return undefined;
    const ownMissing = hasOwnAnswers && ownAnswer == null;
    const entity = single?.entity.shortName;
    if (entity && !others.length)
      return ownMissing
        ? t('questions.answers.bothHaventAnswered', { entity })
        : t('questions.answers.entityHasntAnswered', { entity });
    return ownMissing ? t('questions.answers.youHaventAnswered') : undefined;
  });
  const hasDisplay = $derived(answering || ownAnswer != null || others.length > 0);
  const editLabel = $derived(t(ownAnswer != null ? 'questions.editing.edit' : 'questions.editing.answer'));

  /** The accessible name of a control of this question. */
  function nameFor(label: string): string {
    return t('common.labelAndValue', { label, value: question.text });
  }

  const hasWeight = $derived(ownAnswer != null && weightOptions.length > 0);
  const hasInfo = $derived(!!ctx.appSettings.questions.interactiveInfo?.enabled && hasExtendedInfo(question));

  /** Whether the input holds a selection that is not yet an answer. */
  let unfinished = $state(false);
  const canDelete = $derived(ownAnswer != null || unfinished);
  /** Whether anything stands below the shared names. */
  const hasBelow = $derived(
    !isOpen && (comments.length > 0 || withoutAnswer.length > 0 || (compact && editable && (hasInfo || canDelete)))
  );

  ////////////////////////////////////////////////////////////////////
  // Answering
  ////////////////////////////////////////////////////////////////////

  let valid = $state(true);
  const inputKey = inputEpoch(
    () => question.id,
    () => answer?.value,
    () => (unfinished = false)
  );

  function handleChange({ value }: { value: unknown }): void {
    const isEmpty = Array.isArray(value) && !value.length;
    // The input assigns `valid` before it calls this.
    unfinished = !isEmpty && !valid;
    if (!isEmpty && valid) {
      inputKey.sending(value);
      onAnswer?.(value);
    } else if (ownAnswer != null) {
      inputKey.sending(undefined);
      onDelete?.();
    }
  }

  async function handleDelete(): Promise<void> {
    if (ownAnswer != null) onDelete?.();
    else inputKey.raise();
    if (weight !== DEFAULT_QUESTION_WEIGHT) onWeight?.(DEFAULT_QUESTION_WEIGHT);
    await tick();
    focusAnswer();
  }

  ////////////////////////////////////////////////////////////////////
  // Opening and closing
  ////////////////////////////////////////////////////////////////////

  let box = $state<HTMLElement>();
  /** What stands below the shared names while the question is closed, and in the box while it is open. */
  let below = $state<HTMLElement>();
  let heightBefore: number | undefined;
  let namesHeight = $state(0);

  $effect.pre(() => {
    void isOpen;
    untrack(() => (heightBefore = box && box.offsetHeight + (below?.offsetHeight ?? 0)));
  });
  $effect(() => {
    const opened = isOpen;
    untrack(() => {
      if (box && heightBefore !== undefined) animateHeight(box, heightBefore - (below?.offsetHeight ?? 0));
      if (!opened && !compact && unfinished) inputKey.raise();
    });
  });

  /** Move the focus to the chosen control of the input, or else to its first one. */
  function focusAnswer(): void {
    const answers = box?.querySelector('[data-answer]');
    const input =
      answers?.querySelector<HTMLElement>('input:checked') ??
      answers?.querySelector<HTMLElement>('input:enabled, button:enabled');
    input?.focus({ preventScroll: true });
  }

  async function handleOpen(): Promise<void> {
    const top = box?.getBoundingClientRect().top;
    onOpen?.();
    await tick();
    if (!box || top === undefined) return;
    holdInPlace(box, top);
    focusAnswer();
  }

  async function handleDone(): Promise<void> {
    onDone?.();
    await tick();
    box?.querySelector<HTMLElement>('[data-edit]')?.focus({ preventScroll: true });
  }

  const openInfo = questionInfoDrawer(() => question, {
    onOpen: () => track('questionExtendedInfo_open'),
    onSectionCollapse: (title) => track('questionExtendedInfo_collapseSection', { title }),
    onSectionExpand: (title) => track('questionExtendedInfo_expandSection', { title })
  });
</script>

{#snippet remarks()}
  {#if withoutAnswer.length}
    <div
      class="text-secondary mt-8 flex flex-wrap items-center justify-end gap-4 text-xs"
      data-testid="opinion-question-no-answer">
      {t('questions.answers.noAnswer')}
      {#each withoutAnswer as answerer}
        <AnswerMarker {answerer} class="size-24 text-[0.625rem]" /><span class="sr-only">{answerer.entity.name}</span>
      {/each}
    </div>
  {/if}
  {#if single && comments.length}
    <QuestionOpenAnswer content={comments[0].text} class="mt-md" data-testid="opinion-question-open-answer" />
  {:else if comments.length}
    <OpinionQuestionComments {comments} {question} bind:open={commentsOpen} />
  {/if}
{/snippet}

{#snippet tools(variant: 'compact' | 'open')}
  <OpinionQuestionTools
    {question}
    {variant}
    {weight}
    {weightOptions}
    {hasWeight}
    {canDelete}
    onInfo={hasInfo ? openInfo : undefined}
    {onWeight}
    onDelete={handleDelete}
    onDone={handleDone} />
{/snippet}

<!-- Has no box of its own, so that the shared names inside stick for as long as the whole list is in view. -->
<li data-testid="opinion-question" {...concatClass(restProps, 'contents')}>
  <div
    bind:this={box}
    class={[
      'border-base-300 relative isolate border-t px-(--table-pad,0.75rem) py-20 transition-colors duration-300 motion-reduce:transition-none',
      '@answers:grid @answers:grid-cols-[2fr_3fr] @answers:items-start @answers:gap-16',
      isOpen && 'bg-base-300'
    ]}
    data-open={isOpen || undefined}>
    <!-- Above the answers while a term's definition is open over them. As much room before the text as the pin takes after it. -->
    <div
      class={[
        'mb-8 flex items-start has-[[role=tooltip]]:relative has-[[role=tooltip]]:z-5',
        pinnable && '@answers:ps-0 ps-32'
      ]}>
      <div class="@answers:text-start flex min-w-0 grow flex-col gap-4 py-4 text-center">
        {#if showCategory}
          <!-- Below the question when that stands beside the answers -->
          <CategoryTag
            category={question.category}
            size="sm"
            onShadedBg={isOpen}
            class="@answers:order-1 @answers:self-start self-center" />
        {/if}
        <svelte:element this={headingLevel} class="text-lg font-bold"><QuestionText {question} /></svelte:element>
      </div>
      {#if pinnable}
        <button
          type="button"
          class={[
            'h-touch before:w-touch relative -mt-8 inline-flex w-32 flex-none cursor-pointer items-center justify-end before:absolute before:inset-y-0 before:-inset-e-12',
            pinned ? 'text-primary' : 'text-secondary'
          ]}
          aria-pressed={pinned}
          aria-label={nameFor(t('questions.editing.pin'))}
          data-testid="opinion-question-pin"
          onclick={onPin}>
          <Icon name={pinned ? 'pinned' : 'pin'} size="sm" />
        </button>
      {/if}
    </div>

    <div class="min-w-0">
      {#if !answering && hasWeight && weight !== DEFAULT_QUESTION_WEIGHT}
        <QuestionWeightInput
          mode="display"
          options={weightOptions}
          selected={weight}
          data-testid="opinion-question-weight"
          class="mb-md" />
      {/if}
      {#if notice}
        <div class="small-label mb-16 text-center" data-testid="opinion-question-missing-notice">{notice}</div>
      {/if}
      {#if hasDisplay}
        <!-- A box that scrolls sideways lies over the edit button to take swipes and the wheel, so a press opens the question from here. -->
        <!-- svelte-warning: accepted — the click is the pointer path only; the keyboard presses the edit button inside, whose click bubbles here. -->
        <!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
        <div
          class={['relative has-[>[data-edit]:is(:hover,:focus-visible)]:z-6', canOpen && '[&_[role=region]]:z-3']}
          data-answer
          onclick={canOpen ? handleOpen : undefined}>
          {#key inputKey.current}
            <OpinionQuestionInput
              {question}
              mode={answering ? 'answer' : 'display'}
              answer={ownAnswer}
              compare={compared}
              size={compact || compare.length > 1 ? 'compact' : 'default'}
              showNames={showNames || isOpen}
              background={isOpen ? 'base-300' : 'base-100'}
              bind:valid
              onChange={handleChange} />
          {/key}
          {#if canOpen}
            <button
              type="button"
              class="tooltip focus-visible:outline-base-content absolute -inset-8 z-2 cursor-pointer rounded-lg focus-visible:outline-2"
              data-tip={editLabel}
              data-edit
              aria-label={nameFor(editLabel)}
              data-testid="opinion-question-edit"></button>
          {/if}
        </div>
      {:else if editable}
        <Button
          color="primary"
          text={editLabel}
          class="mx-auto"
          aria-label={nameFor(editLabel)}
          data-edit
          data-testid="opinion-question-edit"
          onclick={handleOpen} />
      {/if}
      {#if isOpen ? single : !sharedNames}{@render remarks()}{/if}
      {#if compact && editable && !sharedNames}
        {@render tools('compact')}
      {/if}
      {#if isOpen}{@render tools('open')}{/if}
    </div>
  </div>

  {#if sharedNames}
    <!-- Drawn over the line above the next question, which its own line replaces. Closed, it takes up the empty foot of the question above, to stand near its choices. -->
    <div
      bind:offsetHeight={namesHeight}
      aria-hidden="true"
      class={[
        'bg-base-100 border-base-300 sticky top-(--table-top,0px) z-3 px-(--table-pad,0.75rem) pb-8',
        '@answers:grid @answers:grid-cols-[2fr_3fr] @answers:gap-16',
        isOpen ? 'pt-8' : '-mt-14 pt-4',
        !hasBelow && '-mb-px border-b'
      ]}
      data-testid="opinion-question-shared-names">
      <div
        class="text-secondary @answers:col-start-2 @answers:text-sm hyphens-label grid auto-cols-fr grid-flow-col items-end text-center text-xs wrap-anywhere">
        {#each sharedNames as name, i (i)}<span class="px-2">{name}</span>{/each}
      </div>
    </div>
    {#if hasBelow}
      <div
        bind:this={below}
        class="@answers:grid @answers:grid-cols-[2fr_3fr] @answers:gap-16 px-(--table-pad,0.75rem) pb-16">
        <div class="@answers:col-start-2">
          {@render remarks()}
          {#if compact && editable}{@render tools('compact')}{/if}
        </div>
      </div>
      <!-- The line of the names, which stands above the next question until it sticks under the names -->
      <div
        aria-hidden="true"
        class="bg-base-300 sticky top-[calc(var(--table-top,0px)+var(--names-height))] z-3 -mb-px h-px"
        style:--names-height="{namesHeight}px">
      </div>
    {/if}
  {/if}
</li>
