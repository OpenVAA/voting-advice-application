<!--@component
The question view's work outside the page: the place on the progress bar, the question's video and the drawer of the results preview.
-->

<script lang="ts">
  import { getCustomData } from '@openvaa/app-shared';
  import { getLayoutContext } from '#lib/contexts/layout/index.ts';
  import { getVoterContext } from '#lib/contexts/voter/index.ts';
  import { openEntityDrawer } from '#lib/dynamic-components/entityDetails/index.ts';

  const q = getVoterContext().flow.question;
  const { progress, video } = getLayoutContext();

  $effect(() => {
    if (!q.block || !q.question) return;
    progress.current.set(q.block.index + 1);
    const customData = getCustomData(q.question);
    if (customData?.video) video.load(customData.video);
  });

  // The drawer keeps the voter on the question, so it leaves out the links to the results. It is unrouted, so it closes before any navigation and before that navigation's view transition.
  openEntityDrawer(() => q.previewEntity, q.closePreview, {
    testId: 'voter-questions-preview-drawer',
    excludeTabs: ['children'],
    linkParent: false,
    closeOnNavigation: true
  });
</script>
