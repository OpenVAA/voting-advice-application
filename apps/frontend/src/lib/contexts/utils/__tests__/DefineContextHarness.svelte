<!--
  Test-only harness: calls `init` of a context made by `defineContext` twice in one component scope, where `setContext` and `hasContext` are permitted, and reports how often its factory ran and what the second call threw.
-->
<script lang="ts">
  import { defineContext } from '../defineContext';

  type Props = {
    onDone: (result: { builds: number; error: unknown }) => void;
  };

  const { onDone }: Props = $props();

  const context = defineContext<{ id: number }>('Probe');
  let builds = 0;
  function create(): { id: number } {
    builds += 1;
    return { id: builds };
  }
  context.init(create);
  let error: unknown;
  try {
    context.init(create);
  } catch (e) {
    error = e;
  }
  // svelte-warning: accepted — the harness reads its callback once at mount, which is what the test means
  // svelte-ignore state_referenced_locally
  onDone({ builds, error });
</script>
