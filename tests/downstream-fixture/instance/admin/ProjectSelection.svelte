<!--@component

# The fixture's project selection

A labelled list of the caller's projects, each a link to the project's Admin home that reloads the document, the current project marked with `aria-current`. An archived project is marked by its status.

### Properties

The Admin App's `ProjectSelectionProps`: `projects`, `currentProjectId` and `hrefFor`.
-->

<script lang="ts">
  import { t } from '$extension';
  import type { ProjectSelectionProps } from '$extension';

  let { projects, currentProjectId, hrefFor }: ProjectSelectionProps = $props();
</script>

<ul class="flex flex-col gap-xs px-md py-sm" aria-label={t('ext.fixture.selection')} data-testid="fixture-project-selection">
  {#each projects as project (project.id)}
    <li>
      <a
        href={hrefFor(project.id)}
        data-sveltekit-reload
        aria-current={project.id === currentProjectId ? 'true' : undefined}
        class="link-hover link"
        data-testid="fixture-project-link"
        data-project-id={project.id}
        >{project.name}{#if project.status === 'archived'}{' '}({t('ext.fixture.status.archived')}){/if}</a>
    </li>
  {/each}
</ul>
