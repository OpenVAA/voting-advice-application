// Where the time of one change goes: the trace events of three changes, slowed 4x.
const { chromium, results } = require('./lib.cjs');
(async () => {
  const b = await chromium.launch(); const p = await results(b, 'phone', { answers: 20, scale: 1 });
  await p.getByTestId('quick-open').click(); await p.getByTestId('voter-results-list').evaluate((e) => e.scrollIntoView());
  const cdp = await p.context().newCDPSession(p); await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 }); await cdp.send('Profiler.enable'); await cdp.send('Performance.enable');
  const m = async () => Object.fromEntries((await cdp.send('Performance.getMetrics')).metrics.map((x) => [x.name, x.value]));
  const a = await m(); await cdp.send('Profiler.start');
  await p.evaluate(async () => { const ls = [...document.querySelectorAll('[data-testid=compact-choice] input')]; for (let i = 0; i < 4; i++) { ls[i].click(); await new Promise((r) => setTimeout(r, 1800)); } });
  const { profile } = await cdp.send('Profiler.stop'); const z = await m();
  for (const k of ['ScriptDuration', 'LayoutDuration', 'RecalcStyleDuration', 'TaskDuration', 'LayoutCount', 'RecalcStyleCount']) console.log(k, ((z[k] - a[k]) / 4 * (/Count/.test(k) ? 1 : 1000)).toFixed(0), 'per change');
  const self = {}, dt = profile.timeDeltas, id = Object.fromEntries(profile.nodes.map((n) => [n.id, n]));
  const par = {}; profile.nodes.forEach((n) => (n.children || []).forEach((c) => (par[c] = n.id)));
  const tot = {}; profile.samples.forEach((s, i) => { const seen = new Set(); let n = id[s], f = true; while (n) { const k = `${n.callFrame.functionName || 'anon'}@${n.callFrame.url.split('/').pop()}:${n.callFrame.lineNumber}:${n.callFrame.columnNumber}`; if (f) self[k] = (self[k] || 0) + dt[i]; f = false; if (!seen.has(k)) tot[k] = (tot[k] || 0) + dt[i]; seen.add(k); n = id[par[n.id]]; } });
  const top = (o, n) => Object.entries(o).sort((x, y) => y[1] - x[1]).slice(0, n).map(([k, v]) => `  ${(v / 4000).toFixed(0)} ms ${k}`).join('\n');
  console.log('self\n' + top(self, 16) + '\ntotal\n' + top(tot, 40)); await b.close();
})();
