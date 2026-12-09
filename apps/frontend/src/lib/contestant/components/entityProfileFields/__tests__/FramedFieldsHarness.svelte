<!--
  Test-only harness: renders `EntityProfileFields` inside two frames, each a `<section>` with its own test id, as the profile page does.

  Props:
    - `props`: the component's props, without the frames.
-->
<script lang="ts">
  import EntityProfileFields from '../EntityProfileFields.svelte';
  import type { Snippet } from 'svelte';
  import type { EntityProfileFieldsProps } from '../EntityProfileFields.type';

  type Props = { props: Omit<EntityProfileFieldsProps, 'identityFrame' | 'editableFrame'> };

  const { props }: Props = $props();
</script>

{#snippet identityFrame(fields: Snippet)}
  <section data-testid="identity-frame">{@render fields()}</section>
{/snippet}

{#snippet editableFrame(fields: Snippet)}
  <section data-testid="editable-frame">{@render fields()}</section>
{/snippet}

<EntityProfileFields {...props} {identityFrame} {editableFrame} />
