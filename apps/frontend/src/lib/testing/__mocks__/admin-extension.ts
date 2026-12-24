/**
 * The unit-test stand-in of `virtual:openvaa/admin-extension`: an empty, frozen page registry with no prototype.
 */
import type { Component } from 'svelte';
import type { AdminExtensionPageProps } from '#lib/extension/types.ts';

export const pages: Readonly<Record<string, Component<AdminExtensionPageProps>>> = Object.freeze(Object.create(null));
