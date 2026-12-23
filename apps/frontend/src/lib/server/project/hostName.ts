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

/**
 * Whether a value is a host name and nothing else, so that an origin built on it has that host.
 * @param host - The value.
 * @returns `true` for a normalised host name with no port, path, user or scheme.
 */
export function isBareHost(host: string): boolean {
  return /^[a-z0-9.-]+$/.test(host) && normaliseHost(host) === host;
}
