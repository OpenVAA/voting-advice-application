// Class is type-only to prevent accidental direct construction; use initAdminContext() / getAdminContext() for runtime access.
export type { AdminContextProvider } from './adminContext.svelte';
export { initAdminContext } from './adminContext.svelte';
export * from './adminContext.type';
export { getAdminContext } from './getAdminContext';
export * from './jobStates.type';
