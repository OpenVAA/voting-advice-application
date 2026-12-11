<!--
  Test-only harness: renders `OpinionQuestionInput` with `bind:valid`, the way the voter questions layout does, and reads the bound `valid` inside `onChange`.

  Props:
    - `initial`: the question, answer and other props to mount with. Read once at init.
    - `onRecord`: called inside every `onChange` with the change's value and the bound `valid` at that moment.
    - `onReady`: called once with setters that replace the question and the answer, so a test can trigger a prop change.
-->
<script lang="ts">
  import OpinionQuestionInput from '../OpinionQuestionInput.svelte';
  import type { Answer, AnyQuestionVariant } from '@openvaa/data';

  type Props = {
    initial: {
      question: AnyQuestionVariant;
      answer?: Answer | null;
      mode?: 'answer' | 'display';
      warnUnmetConstraint?: boolean;
    };
    onRecord?: (record: { value: unknown; valid: boolean }) => void;
    onReady?: (setters: {
      setQuestion: (question: AnyQuestionVariant) => void;
      setAnswer: (answer: Answer | null | undefined) => void;
    }) => void;
  };

  const { initial, onRecord, onReady }: Props = $props();

  // svelte-warning: accepted — a test harness reads its initial props once at init; later changes come through the setters it hands to onReady.
  // svelte-ignore state_referenced_locally
  let question = $state(initial.question);
  // svelte-warning: accepted — a test harness reads its initial props once at init; later changes come through the setters it hands to onReady.
  // svelte-ignore state_referenced_locally
  let answer = $state(initial.answer);
  let valid = $state(true);

  // svelte-warning: accepted — a test harness reads its initial props once at init; later changes come through the setters it hands to onReady.
  // svelte-ignore state_referenced_locally
  onReady?.({
    setQuestion: (next) => (question = next),
    setAnswer: (next) => (answer = next)
  });
</script>

<OpinionQuestionInput
  {question}
  {answer}
  mode={initial.mode}
  warnUnmetConstraint={initial.warnUnmetConstraint}
  bind:valid
  onChange={({ value }) => onRecord?.({ value, valid })} />
