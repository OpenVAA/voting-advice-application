/** Forensic event log for the spike demo: every action, focus change and announcement, exportable as JSON. */
export type SpikeEvent = { at: string; variant: string; kind: string; detail: string };

export const spikeLog = $state<{ events: Array<SpikeEvent> }>({ events: [] });
if (typeof window !== 'undefined')
  Object.defineProperty(window, '__spikeLog', { get: () => spikeLog.events, configurable: true });

export function log(variant: string, kind: string, detail: string): void {
  spikeLog.events.push({ at: new Date().toISOString(), variant, kind, detail });
}

export function exportLog(): void {
  const blob = new Blob([JSON.stringify(spikeLog.events, null, 2)], { type: 'application/json' });
  const a = Object.assign(document.createElement('a'), {
    href: URL.createObjectURL(blob),
    download: 'ranking-log.json'
  });
  a.click();
  URL.revokeObjectURL(a.href);
}
