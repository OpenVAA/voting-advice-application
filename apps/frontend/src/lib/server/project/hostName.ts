/**
 * Normalise a host exactly as the database's `project_for_host` does: trimmed, lower-cased, cut at the first `:` and stripped of every trailing `.`, in that order.
 *
 * It is used only to key and compare hosts on the server. The database alone decides what a host resolves to.
 * @param raw - The host as a request or a configuration value carries it, possibly with a port.
 * @returns The normalised host, `''` for an empty one.
 */
export function normaliseHost(raw: string): string {
  return raw.trim().toLowerCase().split(':', 1)[0].replace(/\.+$/, '');
}
