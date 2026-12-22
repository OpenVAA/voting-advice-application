---
phase: 229-milestone-close
decision: D-08
status: diagnosed
code_measured: 03730ee5c
measured: 2026-12-22
---

# D-08: why Contestant App page loads are slow in E2E runs

**Answer: the host together with the unbundled dev server, not the Contestant App.** Each load makes the browser fetch about 425 modules (47 MB) from Vite. One such load already uses about 70 % of the 4 CPUs, so three workers queue for CPU. The first data request leaves within milliseconds of the last module. The app awaits nothing else before it.

**Decision it supports:** keep both 20 s page budgets and the 360 s journey ceiling. No app fix is needed for D-08.

One part of the cost is ours and can be cut: the compiled translations are 34 of the 47 MB, mostly inline source maps (see "Inside the gap"). Cutting them helps, but not enough to restore the 10 s budgets.

## Method

Stock dev server started as `e2e-run.sh` starts it (`dev:clean`, no package watcher, the suite's project, base dataset), but without the identity provider's environment. One Chromium per worker, a new context for each cold load, then a reload in it (warm). All workers load the same page at the same time. "Trace on" is Playwright's recorder with screenshots, snapshots and sources, close to the suite's setting on this host.

Pages: a contestant question, voter results, the admin contestant list. The server was warmed first. Times are ms from the document request, as median [min-max]. "First data" is the first request to Supabase; "shown" is the page's awaited content.

## 1. Load on the host

Cold loads, three pages pooled:

| Workers | Trace | n | First data | Shown, median / max | CPU busy |
| --- | --- | --- | --- | --- | --- |
| 1 | off | 15 | 1553 [1305-2055] | 2082 / 2773 | about 70 % |
| 1 | on | 15 | 2079 [1695-2534] | 3059 / 3311 | about 75 % |
| 2 | off | 30 | 1961 [1487-2671] | 2754 / 3741 | about 82 % |
| 2 | on | 30 | 3005 [1967-4670] | 4425 / 6029 | about 92 % |
| 3 | off | 45 | 2819 [1971-4127] | 3852 / 4888 | about 85 % |
| 3 | on | 45 | 4021 [2871-6083] | 6138 / 7300 | about 98 % |
| 3, new server, later | off | 45 | 3146 [1940-3835] | 4454 / 5132 | about 84 % |
| 3, new server, later | on | 45 | 4727 [3132-7006] | 6805 / 8433 | about 98 % |
| 5 | on | 45 | 10140 [5095-14955] | 13633 / 17656 | 100 % |

The two samples at three workers differ by 12-18 %. Smaller differences below are not evidence.

**CPU load alone is enough.** One worker, the contestant question, trace on, while unrelated busy loops ran and nothing else used the servers (n = 6 each):

| Busy loops | Dev server, first data | Production build, first data |
| --- | --- | --- |
| 0 | 1929 [1881-2232] | 484 [424-1278] |
| 4 | 3876 [3246-4060] | 882 [765-917] |
| 12 | 3753 [3382-4476] | 919 [764-955] |

*Rules out:* contention inside Vite, Supabase or the app as a necessary cause. The same page with the same data takes twice as long when only the free CPU changes.

## 2. Dev server or production build

Production build (`node build`) of the same code, same host, same data. Cold loads:

| Workers, trace | n | First data | Shown, median / max | Requests, size |
| --- | --- | --- | --- | --- |
| 1, off | 15 | 381 [282-452] | 574 / 670 | 74-94 modules, about 650 KB |
| 1, on | 15 | 406 [304-510] | 639 / 796 | |
| 3, off | 45 | 619 [344-860] | 1096 / 1460 | |
| 3, on | 45 | 703 [400-1320] | 1320 / 2037 | |

*Rules out:* the app's own code, data reads and hydration as the cause. At the load where the dev server needs 4.0-4.7 s to the first data request, the built app needs 0.7 s, and the slowest page of 45 was shown after 2.0 s. The host alone is not the cause either: both the small host and the unbundled server are needed.

## 3. Contestant, voter and admin pages

Cold loads on the dev server, first data:

| Page | Modules | 1 worker, trace off | 3 workers, trace on (two samples) |
| --- | --- | --- | --- |
| Contestant question | 426 | 1448 | 3924, 4727 |
| Voter results | 427 | 1673 | 4021, 5019 |
| Admin contestant list | 421 | 1553 | 4030, 4338 |

Even the voter front page loads 418 modules.

*Rules out:* a cause specific to the Contestant App. The Contestant App's tests met it first because they make many full page loads.

## 4. Before the milestone

A worktree at 77965c408, the merge base, against the same database. Module and byte figures are for the contestant question:

| | 77965c408 | 03730ee5c |
| --- | --- | --- |
| Modules | 422 | 426 |
| Cold / warm transfer | 34.1 / 8.2 MB | 47.0 / 13.1 MB |
| Messages per locale | 1206 | 1924 |
| First data, 1 worker, trace off | 1225 [1027-1332] | 1553 [1305-2055] |
| First data, 3 workers, trace off | 2218 [1550-3156] | 2819 and 3146 |
| First data, 3 workers, trace on | 3997 [2955-5131] | 4021 and 4727 |

The slowness predates the milestone. The new code is about 27 % slower alone and 27-42 % slower at three workers without the trace. At three workers with the trace it is 1-18 % slower, which is within the noise. The module count hardly changed; the bytes did, with the messages: 1206 at the merge base, 1457 on our branch before the merge, 1924 after it. So the milestone and the merged base both added to it, the base more.

One old admin read answered 500 against the newer schema. It comes after the first data request and does not affect these figures.

## 5. Inside the gap

| Part | Finding |
| --- | --- |
| Awaited request or waterfall of the app | None. The first data request starts a median 16-48 ms after the last module request at 1-3 workers, and in the red runs' traces at most 48 ms after the last module's answer |
| Module fetching | Fills the gap. The server alone, with no browser, needs 0.6-0.9 s of a single process to send one page's 679 files (50 MB) over 6 connections. That work is shared by all workers |
| Transform in Vite | First visit after a clean start only: the first page took 11.1 s to its first data, 8.1 s of it on the document. Later loads read Vite's cache |
| Script evaluation and hydration | Small: 100-160 ms of script alone, 190-310 ms at three workers with the trace |
| Playwright's trace recorder | Adds about 0.5 s alone and 1.2-1.6 s at three workers. GitHub Actions runs without it |
| Growth over a long test | None. 24 reloads in one context got faster, from 2.3 s to about 0.8 s |

**Translations are the largest single part.** Every page loads `paraglide/messages/_index.js` (2.8 MB, sent as 13.4 MB with its inline source map) and only then all seven locale files (about 2.9 MB each): 33.6 of 47 MB, in two steps one after the other. In the red runs this chain took 1.1 to 2.6 s of each load. The index was also sent in full again on most reloads.

Experiment: the same dev server, with the source maps of those files left out:

| First data | Stock | Without these maps |
| --- | --- | --- |
| Cold / warm transfer | 47 / 13 MB | 21 / 0.06 MB |
| 1 worker, trace off, cold | 1553 | 924 [766-1102] |
| 3 workers, trace on, cold | 4021 and 4727 | 3215 [2149-5123] |
| 3 workers, trace on, warm | 3713 and 3971 | 2817 [1314-3811] |

That is 20-32 % off the loaded case. The slowest page was still shown after 6.8 s with three simple workers.

## 6. The red runs

The traces of `229-01-admin-access-2`, `-3` and `227-pmn-2` hold 33 document loads with a data request. The module count stays at 413-452 while the time to the first data ranges from 2.9 to 9.4 s. It follows the host's load average (correlation 0.72), which rose from 2.7 to 16 during the first 140 s of the journey as the other workers started. That explains the rise from 3.8 to 8.2 s within one test.

## Confidence

- **High:** no wait in the app causes it, it is not specific to the Contestant App, and the unbundled dev server on a CPU-starved host does.
- **Medium:** that this is the whole of the 9.5 s case. Three workers loading pages reached 7.0 s here, not 9.5 s. Five reached 15 s, and the real run's load average (13-16) was above that of a single test. The case itself was not replayed.
- **Not measured:** a larger host. That the problem disappears there is inferred from the CPU experiment.

## Recommendation

| Budget | Keep? | Why |
| --- | --- | --- |
| `CONTESTANT_HOME_SHOWN_TIMEOUT` | Keep 20 s | The worst real first data request came at 9.4 s, and the content followed it by up to 3.5 s here at three workers: about 13 s. The former 10 s is too short and 15 s leaves almost no room |
| `CONTESTANT_PAGE_SHOWN_TIMEOUT` | Keep 20 s | Same chain, same figures |
| Contestant journey ceiling | Keep 360 s | Complete walks took 178-250 s, with about 21 document loads of 4-8 s. 300 s would leave 20 % over the slowest one; 360 s leaves 44 % |

These are upper limits, so a passing test does not become slower. They would hide a real slowdown of the app only below 20 s; the `performance` project is the place to guard that.

**App:** nothing to fix for D-08.

**Two optional follow-ups, neither needed to close D-08:**

1. *Test speed:* a small serve-only Vite plugin that returns an empty source map for `src/lib/paraglide/`. It cuts 20-32 % off loaded page loads for every E2E project and developer. The cost is no source maps for generated message files. Measure a full run before lowering any budget.
2. *Voters, separate from D-08:* the production build has one chunk with all seven locales' messages, the Admin App's included. It is 343 KB of the roughly 650 KB (Brotli) of a first visit, up from 244 KB at 77965c408. Loading only the visitor's locale would cut most of it. This is a design change and belongs in its own phase.

## State left behind

Diagnosis only: no product or test code changed. The dataset, users, servers and worktree of the measurements are removed, and the stack is up. Scripts and raw measurements are in `/tmp/claude-0/s/440556014373/scratchpad/d08` and will not outlive the session.
