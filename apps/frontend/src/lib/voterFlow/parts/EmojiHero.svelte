<!--@component
An emoji as the hero of a screen.

### Properties

- `emoji`: The key of the text that holds the emoji.
-->

<script lang="ts">
  import { HeroEmoji } from '#lib/components/heroEmoji/index.ts';
  import { getVoterContext } from '#lib/contexts/voter/index.ts';
  import type { TranslationKey } from '#types/index.ts';

  let { emoji }: { emoji: TranslationKey } = $props();

  const { t } = getVoterContext();
</script>

<figure role="presentation">
  <HeroEmoji emoji={t(emoji)} />
</figure>
