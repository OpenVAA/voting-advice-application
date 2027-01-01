<!-- A question's text, with the definitions of its terms as in the app's question heading. -->
<script lang="ts">
  import { getCustomData } from '@openvaa/app-shared';
  import { Term } from '#lib/components/term/index.ts';
  import { escapeRegExp } from '#lib/utils/regexp.ts';
  import type { AnyQuestionVariant } from '@openvaa/data';

  let { question, terms }: { question: AnyQuestionVariant; terms: boolean } = $props();

  const defined = $derived((terms && getCustomData(question).terms) || []);
  const parts = $derived.by(() => {
    const triggers = defined.flatMap((d) => d.triggers).toSorted((a, b) => b.length - a.length).map(escapeRegExp);
    return triggers.length ? question.text.split(new RegExp(`(${triggers.join('|')})`)) : [question.text];
  });
</script>

{#each parts as part, i (i)}{@const term = defined.find((d) => d.triggers.includes(part))}{#if term}<Term definition="{term.title}: {term.content}">{part}</Term>{:else}{part}{/if}{/each}
