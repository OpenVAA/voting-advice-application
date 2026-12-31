<!-- The dot of an answer that has a comment: at the top right corner of its picture or cell, and before the button that shows the comments. -->
<script lang="ts">
  let { inline = false }: { inline?: boolean } = $props();
</script>

<i class:inline aria-hidden="true" data-comment-dot></i>

<style>
  i { position: absolute; top: 0; right: 0; z-index: 1; width: 4px; height: 4px; border-radius: 99px; background: var(--color-primary); }
  .inline { position: static; flex: none; }
</style>
