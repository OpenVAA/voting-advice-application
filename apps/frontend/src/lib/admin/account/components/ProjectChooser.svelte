<!--@component

# Project chooser

Names the open project at the top of the Admin App's menu and unfolds the caller's other projects, each a link to that project's Admin home. With many projects a field narrows the list by name as it is typed. A project that is not open to its apps as usual has its status after its name.

The menu draws it for a caller with more than one project, unless a downstream registers its own project selection.

### Properties

The `ProjectSelectionProps` a downstream's project selection gets: `projects`, `currentProjectId` and `hrefFor`.

### Usage

```tsx
<ProjectChooser projects={page.data.projectChoices} {currentProjectId} {hrefFor} />
```
-->

<script lang="ts">
  import { projectAccessKey } from '#lib/admin/projectAccess.ts';
  import { Input } from '#lib/components/input/index.ts';
  import { getAdminContext } from '#lib/contexts/admin/index.ts';
  import { toSearchKey } from '#lib/utils/text/toSearchKey.ts';
  import type { ProjectSelectionProps } from '#lib/extension/types.ts';

  /** The number of projects from which on the list can be narrowed. */
  const SEARCH_FROM = 8;

  let { projects, currentProjectId, hrefFor }: ProjectSelectionProps = $props();

  const { t } = getAdminContext();

  let search = $state('');

  const current = $derived(projects.find(({ id }) => id === currentProjectId));
  const needle = $derived(toSearchKey(search));
  const shown = $derived(projects.filter(({ name }) => toSearchKey(name).includes(needle)));
</script>

<div data-testid="admin-project-chooser">
  <p class="small-label m-0">{t('adminApp.common.projects.open')}</p>
  <p class="m-0 font-bold" data-testid="admin-project-open">{current?.name ?? ''}</p>
  <details class="mt-sm">
    <summary class="py-sm cursor-pointer" data-testid="admin-project-change">
      {t('adminApp.common.projects.change')}
    </summary>
    {#if projects.length >= SEARCH_FROM}
      <search>
        <!-- bind: keep — search is a $state the list is narrowed by as it is typed -->
        <Input
          type="text"
          commitOn="input"
          label={t('adminApp.common.projects.search')}
          bind:value={search}
          data-testid="admin-project-search" />
        <p role="status" class="sr-only" data-testid="admin-project-found">
          {needle ? t('adminApp.common.projects.found', { count: shown.length }) : ''}
        </p>
      </search>
    {/if}
    <!-- `role="list"` keeps the list's semantics in WebKit, which drops them from a list styled `list-none` -->
    <ul class="m-0 flex list-none flex-col p-0" role="list" aria-label={t('adminApp.common.projects.list')}>
      {#each shown as project (project.id)}
        <li>
          <a
            href={hrefFor(project.id)}
            data-sveltekit-reload
            aria-current={project.id === currentProjectId ? 'true' : undefined}
            class="link-hover link py-sm inline-block aria-[current]:font-bold"
            data-testid="admin-project-link">
            {project.name}
            {#if project.status !== 'active'}
              <span class="text-secondary">({t(projectAccessKey(project.status))})</span>
            {/if}
          </a>
        </li>
      {:else}
        <li class="py-sm">{t('adminApp.common.projects.none')}</li>
      {/each}
    </ul>
  </details>
</div>
