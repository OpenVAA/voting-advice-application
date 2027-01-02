<!--@component
Raises the 404 error page for an address that names a question the project does not hold, or whose last segment names nothing.
-->

<script lang="ts">
  import { error } from '@sveltejs/kit';
  import { page } from '$app/state';

  const { questionId } = page.params;
  error(404, questionId ? `Question with id ${questionId} not found.` : 'Not Found');
</script>
