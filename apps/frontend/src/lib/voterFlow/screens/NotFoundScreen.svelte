<!--@component

# Not found screen

Raises the 404 error page for an address that names nothing the application holds.
-->

<script lang="ts">
  import { error } from '@sveltejs/kit';

  error(404, 'Not found');
</script>
