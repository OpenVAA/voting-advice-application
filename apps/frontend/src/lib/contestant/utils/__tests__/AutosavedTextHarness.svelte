<!--
  Test-only harness for a page's open answer: a textarea `Input` that reports its text while it is typed, and before it is destroyed.

  Props:
    - `onText`: called with each text the input reports.
-->
<script lang="ts">
  import Input from '#lib/components/input/Input.svelte';

  type Props = { onText: (text: string) => void };
  const { onText }: Props = $props();
</script>

<Input type="textarea" label="Open answer" commitOn="input" value="" onChange={(text) => onText(`${text}`)} />
