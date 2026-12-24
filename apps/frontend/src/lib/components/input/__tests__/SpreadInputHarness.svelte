<!--
  Test-only harness: spreads a `$derived` props object into `Input`, the way `QuestionInput` does.

  Props:
    - `initial`: the `Input` props to mount with. Read once at init.
    - `onReady`: called once with a setter that changes the spread object's `label`, so a test can trigger a prop change.
-->
<script lang="ts">
  import Input from '../Input.svelte';
  import type { InputProps } from '../Input.type';

  type Props = {
    initial: InputProps;
    onReady?: (setLabel: (label: string) => void) => void;
  };

  const { initial, onReady }: Props = $props();

  // svelte-warning: accepted — a test harness reads its initial props once at init; later changes come through the setter it hands to onReady.
  // svelte-ignore state_referenced_locally
  let label = $state(initial.label);
  const inputProps = $derived({ ...initial, label } as InputProps);

  // svelte-warning: accepted — a test harness reads its initial props once at init; later changes come through the setter it hands to onReady.
  // svelte-ignore state_referenced_locally
  onReady?.((l) => (label = l));
</script>

<Input {...inputProps} />
