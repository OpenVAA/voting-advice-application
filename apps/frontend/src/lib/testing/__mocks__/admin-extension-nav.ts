/**
 * The unit-test stand-in of `virtual:openvaa/admin-extension-nav`: no navigation entry and no project selection.
 */
import type { Component } from 'svelte';
import type { AdminNavEntry, ProjectSelectionProps } from '#lib/extension/types.ts';

export const nav: ReadonlyArray<AdminNavEntry> = Object.freeze([]);
export const ProjectSelection: Component<ProjectSelectionProps> | null = null;
