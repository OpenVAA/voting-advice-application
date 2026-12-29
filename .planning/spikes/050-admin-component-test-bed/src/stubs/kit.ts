export function error(status: number, message: string): never {
  throw new Error(`${status} ${message}`);
}
export const page = { url: new URL(location.href), params: {}, data: {} };
export const goto = () => Promise.resolve();
export const beforeNavigate = () => {};
export const afterNavigate = () => {};
export const onNavigate = () => {};
export const browser = true;
export const dev = false;
export const building = false;
export const version = '';
export const base = '';
export const resolve = (path: string) => path;
export const enhance = () => {};
export const invalidate = () => Promise.resolve();
export const invalidateAll = invalidate;
export const pushState = () => {};
export const replaceState = () => {};
export const refreshAll = invalidate;
export const applyAction = async () => {};
