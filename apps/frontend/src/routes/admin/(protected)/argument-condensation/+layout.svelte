<!--@component

# Argument condensation layout

- Provides data AdminContext:
  - questions
- Adds polling
-->

<script lang="ts">
  import { QuestionDataProvider } from '#lib/admin/components/jobs/index.ts';
  import type { Snippet } from 'svelte';
  import type { LayoutData } from './$types';

  let { data, children }: { data: LayoutData; children: Snippet } = $props();
</script>

<QuestionDataProvider questionData={data.questionData}>{@render children?.()}</QuestionDataProvider>
