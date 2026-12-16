# Spike 256-04: the Voter App inside a third-party iframe

**Date:** 2026-12-15, at `1bc7d0c21` on `feat/test-speed-and-debt`
**Ruling:** CONTEXT D-04, D-05, D-06. The spike measures and recommends. **It decides nothing.** The choice between iframe and script embedding stays with the operator, and the todo `2026-11-28-voter-app-embeddable.md` stays `needs_decision: yes`.
**Scope:** Chromium was measured on loopback. Firefox and Safari were not: neither is installed and `playwright install` is not run. Their rows come from documentation and are marked **not measured**. No product file changed.

## 1. Question

What does the Voter App keep when another site frames it, and what breaks?

- `localStorage`: the voter's answers and selections.
- Cookies: the Supabase session cookie, the locale cookie and the logout-deadline cookies, with their real attributes, next to the `SameSite=None; Secure` and `Partitioned` (CHIPS) variants.
- Framing control: is an allowlist delivered as `Content-Security-Policy: frame-ancestors` enough, and does it leave the confirm page's inline script running?

## 2. Environment

| Item | Value |
|------|-------|
| Browser that ran | Full Chromium, **not** `chromium_headless_shell-1243`. It is the Chrome for Testing build `158.0.8127.88`, run in new headless mode (`--headless`). Playwright `chromium.launch({ channel: 'chromium' })` from the repo's `playwright-core` 1.63.0 started `/opt/pw-browsers/chromium-1243/chrome-linux64/chrome`, an 11 KB wrapper that execs `/opt/pw-browsers/chromium-1243/real/chrome-linux64/chrome`. That wrapper adds `--utility-cmd-prefix=/opt/pw-browsers/network-process-on-tmp.sh`, which only moves the network process's shared memory to `/tmp`. Evidence: `environment.json`. |
| Storage partitioning | **Playwright turns it off by default.** Playwright 1.63 adds `--disable-features=…,ThirdPartyStoragePartitioning,…` to every Chromium launch (`chromiumSwitches.ts`, Playwright issue 32230). The harness drops that one default switch (`ignoreDefaultArgs`) and passes the same feature list without `ThirdPartyStoragePartitioning`, so partitioning runs at the browser's own default, as in a stock Chrome. Control: with Playwright's defaults, the answers given in embedder A's iframe were visible top-level and in embedder B (`control-playwright-storage-partitioning.json`). Any future E2E embedding test must undo the switch the same way, or it will measure a browser no user has. |
| Cookie modes | **default**: Chromium's default settings, which allow third-party cookies. **blocked**: launched with `--test-third-party-cookie-phaseout`. The blocked mode has its own control: a plain `SameSite=None; Secure` cookie set in the iframe was neither stored nor sent, and CDP gave the reason `ThirdPartyPhaseout` (`m4-blocked.json` `blockingControl`). The same check in default mode stored and sent it. |
| Sites | App `https://127.0.0.1:8443`. Embedder A `https://localhost:8444/embed.html`. Embedder B `https://127.0.0.2:8445/embed.html`. These are three different sites; ports do not make a site. |
| HTTP-loopback control | Over plain HTTP, Chromium stored a `Secure; SameSite=None` cookie at top level for **both** `http://127.0.0.1:8080` and `http://localhost:8080`, and both report `isSecureContext: true` (`control-http-loopback.json`). So **neither origin needed the HTTPS proxy** for `Secure` cookies. The proxy was built anyway, so that all three sites use one scheme. |
| Mixed content | The app went through the HTTPS proxy and the Supabase API stayed on `http://127.0.0.1:54321`. Over the first-party voter journey there were 7 API responses, all 200, and no mixed-content message. The API was not proxied. Evidence: `control-first-party-*.json` `mixedContent`. |
| CSRF control | Every form POST through the proxy reached its action: the browser logins gave 303, and wrong-credential curl POSTs gave the action's own 400. None was 403. **Limitation:** `vite dev` never runs SvelteKit's origin check (`@sveltejs/kit` 3.4.0 `respond.js` wraps it in `if (!__SVELTEKIT_DEV__)`), so a foreign `Origin` was not refused here either, and the proxy's `Origin` rewrite has no effect under `vite dev`. What a production server would check was read off the proxy log: the login POST made **inside the cross-site iframe** carried `Origin: https://127.0.0.1:8443`, the app's own origin, so the production check would pass it. No result depends on the check refusing anything. Evidence: `control-csrf.json`. |
| Data | Default project `00000000-0000-0000-0000-000000000001` with its existing seed election (1 election, 29 questions). Nothing was seeded. The seeded `candidate@openvaa.test` login (from `seed.sql`) gave real session-cookie writes. Afterwards the 12 sessions it created and its 13 audit entries were deleted, and the user's `last_sign_in_at`, `updated_at` and `raw_user_meta_data` were put back. Row counts and an md5 of every row in `public`, `auth` and `storage` match the pre-spike snapshot. |

### Harness, described so it can be rebuilt

The harness lives in `/tmp/claude-0/s/265529498115/scratchpad/256-04/` (`servers.mjs`, `lib.cjs`, `run.cjs`, `ctl-http.cjs`). It is Node only and adds no repo dependency.

- **TLS:** one self-signed certificate made with `openssl req -x509`, with SANs `IP:127.0.0.1`, `IP:127.0.0.2` and `DNS:localhost`. Contexts use `ignoreHTTPSErrors: true`.
- **App proxy `https://127.0.0.1:8443` → `http://127.0.0.1:5173` (`yarn dev`):**
  - Forwards HTTP and WebSocket upgrades, keeping the client's `Host`.
  - Rewrites a request's `Origin` and `Referer` from `https://<host>` to `http://<host>`.
  - Rewrites `Location: http://<host>…` to `https`, and `http://<host>` to `https://<host>` inside `text/html` and `application/json` bodies. This is needed because SSR writes absolute `href`s from the origin the dev server derives for itself, and a click before hydration then left the TLS origin.
  - Injects headers per scenario through `/__spike/config?frameAncestors=…`.
  - Serves `/__spike/set?variant=lax,none,partitioned`, which writes one cookie per variant:
    - `sb-spike-auth-token-lax=1; Path=/; Max-Age=34560000; SameSite=Lax; Secure` (the app's own attributes on an `https` page)
    - `…-none=1; …; SameSite=None; Secure`
    - `…-partitioned=1; …; SameSite=None; Secure; Partitioned`
  - Serves `/__spike/echo`, which returns the `Cookie` header it received.
- **Embedders:** A and B each serve `embed.html`, a full-viewport `<iframe id="app" src="https://127.0.0.1:8443/" allow="storage-access">`.
- **Evidence sources:**
  - Playwright `frameLocator` drives the iframe and `frame.evaluate` reads Web Storage and `document.hasStorageAccess()`.
  - CDP `Network.getAllCookies` on a page session gives the stored cookies with `partitionKey`.
  - A CDP session on the out-of-process iframe (`context.newCDPSession(frame)`) gives `Network.responseReceivedExtraInfo.blockedCookies`, `requestWillBeSentExtraInfo.associatedCookies` and `Audits` cookie issues.
  - Context-level `response` events give the raw `Set-Cookie` lines and the request `Cookie` header. Token values are redacted in every result file.

## 3. Results

Each Chromium cell names its evidence file in the scratchpad. The Firefox and Safari columns are documentation only (§ 5) and are **not measured**.

### M1: framing today

| Check | Chromium default | Chromium 3PC blocked | Firefox (documented, not measured) | Safari (documented, not measured) |
|---|---|---|---|---|
| `X-Frame-Options` / CSP on `/` | none | none | same headers | same headers |
| App renders in embedder A and in embedder B | yes, yes (`m1-default.json`) | yes, yes (`m1-blocked.json`) | expected yes: nothing refuses framing | expected yes |

Today any site can frame the app.

### M2: localStorage and sessionStorage (answers and selections)

The keys the app writes are `VoterContext-answerStore` (the answers, versioned), `appContext-userPreferences` (localStorage) and `voterContext-firstQuestionId` (sessionStorage). The constituency and the question categories the voter picked were in the URL (`electionId`, `constituencyId`) or in memory, not in Web Storage.

| Step | Chromium default (`m2-default.json`) | Chromium 3PC blocked (`m2-blocked.json`) | Firefox (documented, not measured) | Safari (documented, not measured) |
|---|---|---|---|---|
| Answer two questions in A's iframe | 2 answers stored | 2 answers stored | stored, in a partition keyed by A's site | stored, in a partition keyed by A's site |
| Reload embedder A | **kept**: 2 answers, and Q1 shows "Agree" | **kept**: 2 answers, Q1 shows "Agree" | kept | kept, subject to the 7-day cap on script-writable storage |
| App opened top-level, same browser | **not visible**: 0 answers, Q1 unanswered | **not visible**: 0 answers | not visible (partitioned) | not visible (partitioned) |
| App framed by embedder B | **not visible**: 0 answers | **not visible**: 0 answers | not visible | not visible |
| `document.hasStorageAccess()` in the iframe | `true` | `false` | – | – |
| `requestStorageAccess()` after a click in the iframe | resolved (`granted`) | rejected `NotAllowedError` (headless, no prompt) | – | – |

The storage is partitioned by top-level site in both cookie modes. Blocking third-party cookies does **not** take localStorage away: the iframe keeps its partitioned storage even though `hasStorageAccess()` is `false`. In the Playwright-defaults control, with partitioning off, the same journey shared the answers with top-level and with B.

### M3: cookies the app writes in the iframe

| Cookie (as the app writes it) | Chromium default (`m3-default.json`) | Chromium 3PC blocked (`m3-blocked.json`) | Firefox (documented, not measured) | Safari (documented, not measured) |
|---|---|---|---|---|
| Any `Set-Cookie` during the whole voter journey in the iframe (885 app responses) | **none**, and no cookie stored | none, and no cookie stored | – | – |
| `PARAGLIDE_LOCALE=…; path=/; max-age=34560000`, written by `document.cookie` with no `SameSite`, so Lax by default | **rejected** in the iframe: not readable and not sent. Top-level the app writes `PARAGLIDE_LOCALE=en` itself | rejected | Firefox has no Lax-by-default (BCD: behind a preference), so likely stored in A's partition | blocked (third-party cookies are blocked outright) |
| `logout-pending` and `logout-deadline` (`Path=/; SameSite=Lax; Secure`) | rejected in the iframe, accepted top-level | rejected | rejected: explicit `SameSite=Lax` in a cross-site context | blocked |
| `@supabase/ssr` browser write (`Path=/; Max-Age=…; SameSite=Lax`) | rejected in the iframe, accepted top-level | rejected | rejected | blocked |

The voter flow needs no cookie in the iframe. The only cookie the voter side tries to write there, the locale, is dropped silently. The locale still comes from the URL (`url` strategy first), but an embed whose URL has no locale segment gets no remembered locale. That consequence was **not measured**.

### M4: auth cookies (the variants, and a real Supabase session)

| Variant, set in A's iframe | Chromium default (`m4-default.json`) | Chromium 3PC blocked (`m4-blocked.json`) | Firefox (documented, not measured) | Safari (documented, not measured) |
|---|---|---|---|---|
| `SameSite=Lax; Secure` (the app's attributes) | **not stored**. CDP reason `SchemefulSameSiteLax` | **not stored**. Reason `UserPreferences` | not stored (Lax in a cross-site context) | not stored (all third-party cookies blocked) |
| `SameSite=None; Secure` | stored **unpartitioned**: sent in A's iframe, **sent top-level and in B's iframe** | **not stored**. Reason `ThirdPartyPhaseout` | stored, but in A's partition (Total Cookie Protection) | not stored |
| `SameSite=None; Secure; Partitioned` | stored with `partitionKey {topLevelSite: https://localhost, hasCrossSiteAncestor: true}`: sent in A's iframe, not top-level, not in B | **stored and sent the same way**, so CHIPS survives 3PC blocking | supported since Firefox 141 (BCD) | supported since Safari 26.2 (BCD); earlier versions not |
| **Real contestant sign-in inside A's iframe** (`candidate@openvaa.test`) | POST 303 with `Set-Cookie: sb-127-auth-token=…; Max-Age=34560000; Path=/; SameSite=Lax`, **blocked** (`SchemefulSameSiteLax`). The protected page leads back to `/contestant/login`, so **no session** | same, blocked (`UserPreferences`), **no session** | no session expected | no session expected |
| First-party control (top-level sign-in) | 303 and the same Lax cookie stored; `/contestant` opens, so **session held** | session held | – | – |

The session cookie carried no `Secure` here. SvelteKit 3.4.0 sets `secure: !__SVELTEKIT_DEV__ && !(localhost over http)`, so a production build serving `https` adds `Secure`. `SameSite=Lax` decides the iframe outcome either way, and the `lax` spike variant, which does carry `Secure`, was rejected the same way.

The app's `httpOnly: false` override (`lib/supabase/server.ts`) and the `@supabase/ssr` 0.12.7 defaults (`path=/`, `sameSite=lax`, `maxAge` 400 days) are what the real write showed.

**A contestant or admin session cannot live in an iframe as the app stands, in either Chromium mode.** It could only with changed cookie attributes:

- `SameSite=None; Secure` works only while third-party cookies are allowed. It is unpartitioned and shared with every embedder and the top-level app.
- `SameSite=None; Secure; Partitioned` works in both modes, but gives one session per embedding site.

Either change gives up the `SameSite` protection the session has now.

### M5: a `frame-ancestors` allowlist

The harness injected `Content-Security-Policy: frame-ancestors https://localhost:8444`.

| Check | Chromium default (`m5-default.json`) | Chromium 3PC blocked (`m5-blocked.json`) | Firefox (documented, not measured) | Safari (documented, not measured) |
|---|---|---|---|---|
| Listed embedder A frames the app | yes | yes | yes (`frame-ancestors` since Firefox 58) | yes (since Safari 10) |
| Unlisted embedder B | **refused**. Console: `Framing 'https://127.0.0.1:8443/' violates the following Content Security Policy directive: "frame-ancestors https://localhost:8444". The request has been blocked.` | refused, same message | refused | refused |
| Top-level app | unaffected | unaffected | unaffected | unaffected |
| `/auth/confirm` top-level: the inline early-submit guard | the guard's script is in the HTML and runs. A submit of an unhydrated `data-submit-guard` form is cancelled (`true`). Controls: a form without the attribute is not cancelled (`false`), and on the front page, which has no guard, a guarded form is not cancelled (`false`). No CSP violation was logged | same | a CSP of only `frame-ancestors` restricts no script (CSP spec) | same |

A `frame-ancestors`-only policy is enough to allowlist embedders and leaves every script alone. A policy that adds `script-src` would need a hash or nonce for the guard, which is written with `{@html}` in `+page.svelte`, and SvelteKit's `kit.csp` only covers the inline scripts SvelteKit itself generates. `frame-ancestors` must be sent as a header: it is ignored in a `<meta>` tag (SvelteKit's `csp` docs say so for prerendered pages).

## 4. What it means

**Voter App:**

- The app works inside a cross-site iframe in Chromium with third-party cookies allowed or blocked.
- Answers persist **per embedding site**. A voter who answers on media site A and later opens site B, or the standalone app, starts again with no answers, and the reverse also holds. Moving between the embedded and the standalone app loses the answers in both directions, unless the product carries them across explicitly (for example an "open in the full app" link that carries the answers). That is not measured and not designed here.
- No voter flow needs a cookie in the iframe. The voter journey wrote no `Set-Cookie`. The one `document.cookie` write, the locale, is dropped silently, and the URL locale strategy goes on working.
- In an iframe, the answers stay in the app's own origin's partition: the embedding page cannot read them. With a script embed they would be in the host's origin (§ 6).

**Contestant and Admin apps:**

- Sign-in inside an iframe fails silently today in both Chromium modes. The form posts and redirects, and the Lax session cookie is dropped.
- Supporting it would mean changing the auth cookie attributes. That is a security decision outside this spike.
- The simpler course is to allow framing on voter routes only. `/contestant`, `/admin` and `/auth/*` would refuse framing (`frame-ancestors 'none'`), or links into them would open top-level.

**Allowlist:**

- A deployment setting listing embedder origins becomes one `Content-Security-Policy: frame-ancestors <list>` header. It works and does not disturb the confirm page's inline script as long as the policy holds no `script-src`.
- It could be set by `hooks.server.ts`, which today sets no CSP, or by a CloudFront response-headers policy in `infra/`, which today has none. Per-route policies (voter vs contestant/admin) are simpler in `hooks.server.ts`.
- `X-Frame-Options` cannot express an allowlist. Where both are sent, `frame-ancestors` takes precedence in browsers that support it (MDN `X-Frame-Options`, cited and not fetched; § 5).

## 5. Documented policies (Firefox, Safari, Chrome context)

None of the URLs below could be fetched in this session: the network allowlist refused `developer.mozilla.org` (HTTP 403 from the agent proxy), and GitHub API access to `mdn/content` is not enabled. Each URL is **cited, not fetched (2026-12-15)**. The statements next to the URLs are the documentation as known when this note was written, and the operator's run (§ 8) is the check. One source was fetched: `@mdn/browser-compat-data` 8.1.13 (data timestamp 2026-12-10T14:22Z), downloaded from `registry.npmjs.org` on 2026-12-15 with its sha1 verified. The browser versions below come from it.

| Topic | Statement | Source |
|---|---|---|
| Firefox: Total Cookie Protection / state partitioning | Default for all users since 2022. Cookies and storage (localStorage, sessionStorage, IndexedDB, caches) of a third-party frame are keyed by the top-level site. A third-party cookie is partitioned, not blocked | https://developer.mozilla.org/en-US/docs/Web/Privacy/Guides/State_Partitioning (cited, not fetched) |
| Firefox: SameSite | No Lax-by-default (`Set-Cookie.SameSite.Lax_default`: only behind the `network.cookie.sameSite.laxByDefault` preference). An explicit `SameSite=Lax`/`Strict` cookie is rejected in a cross-site context | BCD 8.1.13 (fetched) and https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Set-Cookie#samesitesamesite-value (cited, not fetched) |
| Firefox: CHIPS | `Set-Cookie: Partitioned` since Firefox 141 | BCD 8.1.13 `http.headers.Set-Cookie.Partitioned` (fetched) |
| Firefox: Storage Access API | `requestStorageAccess` / `hasStorageAccess` since Firefox 65 | BCD 8.1.13 (fetched); https://developer.mozilla.org/en-US/docs/Web/API/Storage_Access_API (cited, not fetched) |
| Safari / WebKit: ITP | Full third-party cookie blocking since Safari 13.1 (2020): a third-party iframe gets no cookies unless granted storage access | https://webkit.org/blog/10218/full-third-party-cookie-blocking-and-more/ and https://webkit.org/tracking-prevention/ (cited, not fetched) |
| Safari: partitioned third-party storage | localStorage and other website data in a third-party iframe are partitioned by the top-level site | https://webkit.org/tracking-prevention/ (cited, not fetched) |
| Safari: 7-day cap | Script-writable storage (localStorage, IndexedDB, non-HttpOnly cookies) is deleted after 7 days of Safari use without user interaction on the site | https://webkit.org/blog/10218/full-third-party-cookie-blocking-and-more/ (cited, not fetched) |
| Safari: CHIPS | `Set-Cookie: Partitioned` since Safari 26.2 (macOS and iOS) | BCD 8.1.13 (fetched) |
| Safari: Storage Access API | Since Safari 11.1 / iOS 11.3. Client-side storage access is granted per page | BCD 8.1.13 notes (fetched) |
| Chrome: third-party cookies | Chrome allows third-party cookies by default and lets the user block them; Incognito blocks them by default. Google gave up the planned phase-out (2024-07) and the standalone prompt (2025-04). CHIPS, FedCM and the Storage Access API stay. The measured **default** mode is therefore a stock Chrome profile, and **blocked** is a user who turned them off (or Incognito) | https://privacysandbox.com/news/privacy-sandbox-update/ and https://developer.chrome.com/docs/privacy-security/third-party-cookies (cited, not fetched) |
| Chrome: storage partitioning | Third-party storage partitioned by top-level site since Chrome 115 | https://developer.chrome.com/docs/privacy-sandbox/storage-partitioning/ (cited, not fetched); **measured** here (M2) |
| `frame-ancestors` vs `X-Frame-Options` | `frame-ancestors` supported since Chrome 40, Firefox 58, Safari 10. When both are present, `frame-ancestors` takes precedence. `frame-ancestors` is not supported in `<meta>` | BCD 8.1.13 (fetched); https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Content-Security-Policy/frame-ancestors and https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/X-Frame-Options (cited, not fetched) |
| SvelteKit `embedded` | `embedded: true` attaches SvelteKit's navigation listeners to the parent of `%sveltekit.body%` instead of `window` and passes `params` from the server. Embedding several SvelteKit apps on one page and using client-side features is "generally not supported" (history state assumes one instance) | `@sveltejs/kit` 3.4.0 `types/index.d.ts` lines 1737-1742, in the repo's `node_modules` (read) |

## 6. Script embed (`kit.embedded`): what it implies

This section is documented and reasoned, not measured.

- The app's code runs in the **host page's origin**, so `localStorage` becomes the host's. Any script on the host page, including its ad and analytics tags, can read `VoterContext-answerStore`, the voter's political opinions. Those are sensitive data (special-category personal data under the GDPR).
- Each host is its own storage, so answers would still not carry between hosts.
- The app's server data requests (`__data.json`, form actions) become cross-origin requests from the host, so they need CORS on the app server. The Supabase API already serves cross-origin.
- SvelteKit's origin check refuses form actions posted from a host origin unless that origin is in `csrf.trustedOrigins`.
- Tailwind/DaisyUI global styles and the host's CSS collide unless isolated, for example with a shadow DOM, which SvelteKit does not provide.
- Global scripts collide too: one SvelteKit instance per page, and history and routing shared with the host.
- The host has to load the app's HTML fragment and bundles, which means a loader script, versioning and caching per host.
- The allowlist would be CORS and `trustedOrigins` instead of `frame-ancestors`.

## 7. Recommendation (advice for the operator's decision, D-06)

**Iframe embedding for the Voter App**, on these grounds from the measurements:

1. It works today in Chromium with third-party cookies allowed or blocked, because the voter flow needs no cookie (M2, M3).
2. The voter's answers stay in the app's origin, partitioned by the embedding site, where the host page cannot read them (M2). A script embed would put them in the host's origin.
3. The allowlist is one header, `frame-ancestors`, which measurably admits a listed embedder, refuses an unlisted one, and leaves top-level use and the confirm page's inline script untouched (M5).
4. The losses are known and bounded: answers do not carry between embedders or to the standalone app, and the locale cookie is not kept in the iframe.

The Contestant and Admin apps are not embeddable as things stand (M4). The recommendation pairs the iframe with refusing framing on those routes rather than changing the session cookie's `SameSite`.

**Options the spike leaves to the operator:**

- **A. Iframe, voter routes only.** A deployment setting (embedder origins) becomes `frame-ancestors`, with `'none'` on `/contestant`, `/admin` and `/auth`. This is the recommendation.
- **B. Iframe including the Contestant/Admin apps.** The session cookies become `SameSite=None; Secure; Partitioned` (CHIPS). This was measured to work in both Chromium modes, but gives one session per embedder, gives up the `SameSite` protection, and needs Safari 26.2+ and Firefox 141+.
- **C. Script embed (`kit.embedded`).** Answers move to the host origin, and it needs CORS, `trustedOrigins`, and style and script isolation (§ 6).
- **D. No embedding.** Link out (status quo plus documentation).

Sub-decisions under A or B:

- whether answers should carry between the embedded and the standalone app;
- where the header is set (`hooks.server.ts` or CloudFront);
- the setting's shape and default (empty list → `frame-ancestors 'self'`?);
- whether `postMessage` auto-height is in scope;
- an E2E that loads the app in an iframe, with `ThirdPartyStoragePartitioning` re-enabled (§ 2).

## 8. The operator's measurement list (Firefox, Safari, a stock Chrome profile)

**Setup.** The steps below use a deployed app URL, called `APP` here (for example staging), and one local embedder page reached under two hostnames, which are two sites:

1. Save as `embed.html` in an empty directory: `<!doctype html><iframe src="APP/" style="border:0;width:100vw;height:100vh" allow="storage-access"></iframe>`, with `APP` replaced by the URL.
2. In that directory, run `python3 -m http.server 8444 --bind 127.0.0.1`.
3. Embedder A is `http://localhost:8444/embed.html` and embedder B is `http://127.0.0.1:8444/embed.html`. Both loopback origins are potentially trustworthy, so a `Secure` cookie can be set from them.

Run each browser in a fresh profile: Firefox private window or new profile, Safari with website data cleared for `APP`, Chrome with a new profile.

1. **Framing today (M1).** Open A and B. Expected in all three browsers: the app renders in both.
2. **Answers in the iframe (M2).** In A's iframe press "Find the Best Candidates and Parties!", Continue, pick a constituency, Continue, "Answer … Questions", Continue, and answer two questions. Open DevTools:
   - Firefox: Storage → Local Storage → `APP`.
   - Safari: Storage → Local Storage, with the iframe's frame selected.
   - Chrome: Application → Local Storage → `APP`, and the Frames section for the partition.

   Read `VoterContext-answerStore`. Expected: two answers in all three.
3. **Reload A (M2).** Expected: the answers are kept (Firefox, Chrome, Safari).
4. **Open `APP` top-level in a new tab (M2).** Read the same key. Expected: empty in all three, because the storage is partitioned.
5. **Open B (M2).** Expected: empty in all three.
6. **Storage access (M2).** In the iframe's console (select the iframe's context in the console's context picker), run `await document.hasStorageAccess()`. Expected:
   - Chrome: `true`.
   - Firefox: `false` (partitioned; no unpartitioned access).
   - Safari: `false`.
7. **Cookie variants (M3/M4).** In the iframe's console run, one at a time:
   - `document.cookie='t_lax=1; Path=/; SameSite=Lax; Secure'`
   - `document.cookie='t_none=1; Path=/; SameSite=None; Secure'`
   - `document.cookie='t_part=1; Path=/; SameSite=None; Secure; Partitioned'`
   - `document.cookie='t_default=1; Path=/'`

   Then read `document.cookie` in the iframe, then in a top-level `APP` tab, then in B's iframe. Expected:

   | Browser | In A's iframe | Top-level and B |
   |---|---|---|
   | Chrome | `t_none` and `t_part` (`t_lax` and `t_default` rejected) | `t_none` |
   | Firefox | `t_none`, `t_part` and `t_default` (no Lax-by-default) | none |
   | Safari | at most `t_part` on 26.2+, otherwise none | none |
8. **Contestant sign-in inside the iframe (M4).** Navigate A's iframe to `APP/contestant/login/email` (in the console, `location.href='/contestant/login/email'`) and sign in with a staging test account. Expected in all three: you are returned to the login page with no session.
   - Firefox console: "Cookie … has been rejected because it is in a cross-site context and its SameSite is Lax or Strict".
   - Safari: no cookie at all.
9. **Chrome only.** Repeat steps 2-8 after Settings → Privacy and security → Third-party cookies → "Block third-party cookies". Expected: as in the `blocked` column above, with `t_none` rejected and `t_part` kept.
10. **Safari only: the 7-day cap.** Not measurable in one sitting. Note the date of step 2, revisit after 8 days without visiting `APP` or A, and record whether the answers survive.
11. **Allowlist (M5), once a build sends `frame-ancestors http://localhost:8444`.** Expected in all three: A frames the app, B shows a refusal (a console CSP message), `APP` top-level works, and `/auth/confirm` from a real link still holds a Continue press made before the page finishes loading.

## 9. Open questions

- **Firefox and Safari:** every row is **not measured** (§ 8).
- **Locale cookie:** does the iframe's dropped locale cookie change any visible behaviour? Not measured. It matters only for a framed URL without a locale segment.
- **Auto-height and the voter's path out:** `postMessage` auto-height, and how a voter would move to the standalone app, are not measured. The spike only shows that answers do not move by themselves.
- **Production build:** the measurements ran against `vite dev` behind a TLS proxy. The production build adds `Secure` to the session cookie and runs the CSRF origin check, and neither changes an outcome above (§ 2, § 3 M4). A run against the production build was not made.
