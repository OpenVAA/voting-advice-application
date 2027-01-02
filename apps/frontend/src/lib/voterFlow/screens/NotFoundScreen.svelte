<!--@component
Raises the 404 error page for an address that names a question the project does not hold.
-->

<script lang="ts">
  import { error } from '@sveltejs/kit';
  import { page } from '$app/state';

  error(404, `Question with id ${page.params.questionId} not found.`);
</script>
