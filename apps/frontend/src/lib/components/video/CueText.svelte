<!--
@component The text of one caption cue, rendered from its parsed node tree. It is shared by the caption overlay, the transcript and the caption settings sample.

Cue text is never parsed as HTML: text nodes are rendered by text interpolation, and the only elements drawn are `i`, `b` and `u`, built by Svelte. A cue holding markup such as `<script>` shows that markup as visible text.

The component adds no wrapper element, so it inherits the layout and style of its parent. Line breaks stay in the text, so the parent decides with `white-space` whether they show.

### Properties

- `nodes`: The cue's node tree, as parsed by `parseCueText`.

### Usage

```tsx
<span class="whitespace-pre-line"><CueText nodes={cue.nodes} /></span>
```
-->

<script lang="ts">
  import type { CueNode } from './captions/cue.type';
  import type { CueTextProps } from './CueText.type';

  let { nodes }: CueTextProps = $props();
</script>

{#snippet renderNodes(list: ReadonlyArray<CueNode>)}
  {#each list as node, index (index)}
    {#if node.type === 'text'}{node.text}{:else if node.type === 'i'}<i>{@render renderNodes(node.children)}</i
      >{:else if node.type === 'b'}<b>{@render renderNodes(node.children)}</b>{:else}<u
        >{@render renderNodes(node.children)}</u
      >{/if}
  {/each}
{/snippet}

{@render renderNodes(nodes)}
