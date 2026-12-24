/**
 * Format the path of a zod issue for a message.
 * @param issue - The issue, of which only the path is read.
 * @returns The path joined with `.`, or `(root)` for an issue of the whole value.
 */
export function formatIssuePath({ path }: { path: ReadonlyArray<PropertyKey> }): string {
  return path.map(String).join('.') || '(root)';
}
