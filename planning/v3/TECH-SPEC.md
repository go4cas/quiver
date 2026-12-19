# Quiver v3 — technical spec

Status: proposed (Architecture thread, 2026-11-08) · Owner: Cas · Inputs: [SPEC.md](SPEC.md), [DECISIONS.md](DECISIONS.md) D1–D35, [NOTES.md](NOTES.md)

This file fixes the public surface that the build phases (P1–P8) implement. SPEC.md stays the source of truth for goals, requirements and phases. This file is the source of truth for **signatures, formats, file layout and checks**. §9 rule 8 applies to it: a build thread that needs anything not written here stops and asks Cas.

Every rule below has an ID (`C-…` core, `M-…` manifest, `S-…` scanner, `X-…` exports, `W-…` workspace, `CI-…` CI, `U-…` composables). A build PR cites the IDs it implements, and the review checks each one against its **Check** line. Choices this file makes that DECISIONS.md does not already cover are listed in §10 for Cas to accept or change in this PR.

Contents: §1 core API · §2 navigation pipeline · §3 route manifest · §4 scanner contract · §5 package exports · §6 workspace layout · §7 CI layout · §8 composables conventions · §9 typedef index · §10 choices beyond DECISIONS.md · §11 open questions · §12 conventions layer (3.2, P9) · §13 query and hash (3.3).

---

## 1. Core API (`@go4cas/quiver`)

### 1.1 Public entry

`packages/quiver/src/index.js` re-exports exactly these 13 names and nothing else:

```
afterEach  beforeEach  createApp  destroy  go  initRouter  inject
onError    provide     url        useMeta  useRoute  useRouter
```

- **C-1** The public entry exports exactly the 13 names above. *Check:* unit test `Object.keys(await import('../src/index.js')).sort()` equals the list.
- **C-2** `routerState`, `normalizePath`, `matchPath`, `scoreRoute`, `fileToRoutePath` and every other helper are not exported from the entry (D26). Tests import them from their module file. *Check:* covered by C-1.
- **C-3** Importing the entry has no side effects: no `window`, `document`, `navigation` or `localStorage` access at module evaluation (R4). *Check:* a Vitest file with `environment: 'node'` imports the entry and every module under `src/` (except `src/node/`) without throwing.
- **C-4** Browser-side modules import only relative paths and the bare specifier `@arrow-js/core` (R1, R5). No `import.meta.glob`, `import.meta.hot`, `import.meta.env`, no CSS or asset imports, no `node:` imports. *Check:* unit test scans every `.js` under `packages/quiver/src/` outside `src/node/` with a regex for `from '…'` / `import('…')` specifiers and for `import.meta.`; core's `jsconfig.json` has no `vite/client` types (D33).
- **C-5** Core renders no `class` attribute anywhere (R2). *Check:* unit test greps `src/` outside `src/node/` for `class=`; zero matches.

### 1.2 Startup order

```js
provide(key, value)                 // 1. context (optional, any number)
beforeEach(fn); afterEach(fn); onError(fn)   // 2. guards and hooks (optional)
await initRouter({ routes, notFound, base }) // 3. router
const app = createApp({ target, ... })       // 4. mount
```

Guards and hooks registered after `initRouter()` still work for later navigations, but miss the initial one.

Since 3.2 (D40, §12.4) the docs teach one call that runs steps 1, 3 and 4 from the generated app: `const app = await createApp(appManifest, { target, base })`. Steps 1–2 made by hand before it still count. The sequence above stays valid as "Manual setup".

### 1.3 `initRouter(options)`

```js
/**
 * @param {InitRouterOptions} options
 * @returns {Promise<void>}
 */
export function initRouter(options)

/**
 * @typedef {Object} InitRouterOptions
 * @property {RouteManifest} routes            pattern → loader (§3)
 * @property {RouteLoader} [notFound]          loader for unmatched paths
 * @property {string} [base]                   absolute pathname, e.g. '/api/custom/app/'
 */
```

- **C-10** Throws `Error` with this exact message when `window.navigation` is missing (D11):
  `Quiver needs the Navigation API (Chrome/Edge 102+, Safari 26.2+, Firefox 147+). See https://go4cas.github.io/quiver/guide/routing#browser-support`
  P8 creates the `#browser-support` anchor. *Check:* unit test deletes `window.navigation` and asserts the message.
- **C-11** Throws if called again before `destroy()`: `initRouter() was already called. Call destroy() first.` *Check:* unit test.
- **C-12** Validates `routes` synchronously before any navigation work and throws `TypeError` naming the offending key (rules M-1…M-5). *Check:* unit test per rule.
- **C-13** Base resolution (D22), stored with leading and trailing slash:
  1. `options.base` if given. It must start with `/`, otherwise `TypeError`. A missing trailing slash is added (`'/app'` → `'/app/'`).
  2. else, if `document.querySelector('base[href]')` exists: `new URL(el.href).pathname` cut back to its last `/` (`/app/index.html` → `/app/`, `/app/` → `/app/`).
  3. else `'/'`.
  *Check:* unit tests for all three branches, including a `<base>` pointing at a file, and that `document.baseURI` alone (no `<base>`) never changes the result (N1).
- **C-14** If the current `location.pathname` is outside the base (C-20), `initRouter` throws `Current URL "<pathname>" is outside base "<base>".` Misconfiguration fails loud. *Check:* unit test.
- **C-15** On success it adds the `navigate` listener, runs the initial navigation through the pipeline (§2) with `from: null`, and resolves once the route has loaded. It **does not reject** for guard, load or not-found outcomes. Those are recorded in router state and reported when `createApp()` mounts (C-44). It rejects only for C-10…C-14. *Check:* unit test with a rejecting loader: `await initRouter()` resolves and `useRoute().status()` is `'error'`.
- **C-16** Initial-load guard semantics stay as in 2.x: `false` redirects to `/`, a string redirects, both via `history.replaceState` with the base applied, capped by C-27. A `false` on the initial load whose redirect would be the current `to` (`/`) proceeds instead. A string whose normalised path equals `to` is not a redirect: the guards after it run (step 3), in-app as on the initial load (C-27, N66, N250).

### 1.4 Base-relative paths and `url()`

- **C-20** `stripBase(pathname)` (internal) returns the base-relative path, or `null` when outside. With base `B` (trailing slash): `pathname` starting with `B` → `'/' + pathname.slice(B.length)`; `pathname === B.slice(0, -1)` → `'/'` (D23); else `null`. Comparison is case-sensitive on the raw (percent-encoded) pathname. Base `'/'` never returns `null`. *Check:* unit table test: `/app/`→`/`, `/app`→`/`, `/app/x`→`/x`, `/apple`→`null`, `/other`→`null`.
- **C-21** Every path core hands to app code is base-relative and normalised by `normalizePath` (no query, no hash, no trailing slash except `/`): guard `from`/`to`, hook `from`/`to`, `useRoute().path()`. *Check:* unit tests under base `/app/` assert each one.

```js
/**
 * Base-aware href for a base-relative path. Query and hash are kept.
 * @param {string} path
 * @returns {string}
 */
export function url(path)
```

- **C-22** `url()` rules (D18):
  1. `path` matching `/^[a-z][a-z\d+.-]*:/i` (`https:`, `mailto:`) or starting with `//` → returned unchanged.
  2. otherwise one leading `/` is removed and the result is appended to the base: base `/app/`: `url('/')` → `/app/`, `url('/runs/42?tab=log#x')` → `/app/runs/42?tab=log#x`, `url('runs')` → `/app/runs`, `url('')` → `/app/`.
  3. Before `initRouter()` and after `destroy()` the base is `'/'`.
  *Check:* unit table test, including base `/`.

### 1.5 Navigation functions

```js
/**
 * Navigate to a base-relative path (query and hash kept) or an absolute URL.
 * @param {string} path
 * @returns {Promise<void>} settles when the navigation and its afterEach handlers finish
 */
export function go(path)

/**
 * @param {NavigationGuard} fn
 * @returns {() => void} unregister
 */
export function beforeEach(fn)

/**
 * @param {AfterEachHook} fn
 * @returns {() => void} unregister
 */
export function afterEach(fn)

/**
 * @param {ErrorHook} fn
 * @returns {() => void} unregister
 */
export function onError(fn)
```

- **C-30** `go(path)` calls `navigation.navigate(url(path))`. It keeps query and hash (2.x dropped them, N21). It resolves when `finished` settles, and then waits for any redirect or rollback the router started for it (N127); it swallows `AbortError` from an unrelated navigation (2.x behaviour) and rethrows anything else. *Check:* unit tests with a mocked `navigation`.
- **C-31** `go()` before `initRouter()` or after `destroy()` throws `Quiver router is not initialised. Call initRouter() first.` *Check:* unit test.
- **C-32** Guard contract is unchanged from 2.x except for paths (base-relative, C-21): `({ from, to }) => false | string | void | Promise<…>`. `false` cancels and puts back the previous URL, query and hash included (§2 step 3, N67); a string redirects; anything else proceeds. A redirect string is base-relative and may carry query and hash, which are kept (N21). Guards run in registration order and stop at the first `false` or string.
- **C-33** Unregister functions are idempotent, and unregistering during a run does not skip the next handler in that run (the run iterates a copy). *Check:* unit test.
- **C-34** `afterEach` and `onError` handlers are called synchronously in registration order and not awaited. A handler that throws is caught and logged with `console.error('[quiver] afterEach handler threw', err)` / `'[quiver] onError handler threw'`, and the remaining handlers still run (D24). *Check:* unit test with a throwing first handler.

### 1.6 `createApp(options)` and `destroy()`

```js
/**
 * @param {CreateAppOptions} options
 * @returns {App}
 */
export function createApp(options)

/**
 * @typedef {Object} CreateAppOptions
 * @property {Element | string} target           element, or a selector for document.querySelector
 * @property {Record<string, Layout>} [layouts]   default {}
 * @property {string} [defaultLayout]             default 'default'
 * @property {LoadingView} [loading]              default bare view (C-45)
 * @property {ErrorView} [error]                  default bare view (C-45)
 *
 * @typedef {{ destroy: () => void }} App
 */

/** Tear down router, hooks, context, meta and the mounted app. Idempotent. */
export function destroy()
```

- Since 3.2, `createApp` also has an async two-argument form, `createApp(app, options)`, specified in §12.4 (C-73…C-75). The rules below are about the one-argument form.
- **C-40** `createApp()` before `initRouter()` resolved throws `createApp() needs a router. Call in this order: provide(), beforeEach()/afterEach()/onError(), await initRouter(), createApp().` (D26). *Check:* unit test.
- **C-41** A second `createApp()` before `destroy()` throws `createApp() was already called. Call destroy() first.` (D12). *Check:* unit test.
- **C-42** A selector `target` that matches nothing throws `createApp(): target "<selector>" not found.` A non-Element, non-string target throws `TypeError`. *Check:* unit test.
- **C-43** Mounting replaces the target's existing children (so a static placeholder or `<noscript>` disappears) and renders the outlet directly into `target`, with no wrapper element (D28). Mounting is synchronous; `createApp` stays sync (D27). *Check:* unit test asserts `target.firstElementChild` is the page's root element.
- **C-44** Hooks for the **initial** navigation fire inside `createApp()`, after the first synchronous mount: `onError` (if the initial navigation errored, or the first render throws) then `afterEach`. If `createApp()` is never called, they never fire. Later navigations fire hooks from the pipeline (§2). *Check:* unit test: rejecting initial loader → no `onError` call before `createApp()`, exactly one after.
- **C-45** Outlet rendering by route status:

  | status | renders |
  |---|---|
  | `'idle'`, `'loading'` | `loading()` |
  | `'error'` | `error({ message, error, retry })` |
  | `'not-found'` with a `notFound` page | that page inside its layout (C-47) |
  | `'not-found'` without `notFound` | `error({ message: 'No route matches "<path>".', error: null, retry })`, no `onError` call |
  | `'ready'` | the page inside its layout (C-47) |

  Bare defaults render no `class` (R2): `` html`<p>Loading…</p>` `` and `` html`<p role="alert">${message}</p>` ``. *Check:* unit test per row.
- **C-46** `message` is `error instanceof Error ? error.message : String(error)`. `error` is the original thrown value. `retry()` calls `navigation.reload({ info: { retry: true } })` and resolves when it finishes, so it re-runs guards, load and render for the current URL with `from === to`. *Check:* unit test: a loader that fails once then succeeds renders the page after `retry()`.
- **C-47** Layout selection: `name = meta.layout ?? defaultLayout`. If `layouts[name]` exists, render `layouts[name](Page())`. Otherwise render `Page()` bare, and `console.warn('[quiver] unknown layout "<name>"')` when the name came from `meta.layout` or from an explicitly passed `defaultLayout`. The implicit `'default'` with no such layout is silent (D28). The rendered result is keyed by the base-relative path. Since 3.1 (N160) the outlet makes those calls inside a private `component()` (the page scope) that is the slot value, keyed by the path, so `onCleanup` callbacks registered in the page and layout functions run when the scope is dropped: the next navigation's loading view, `retry()`, and `destroy()` step 6. A page that returns a `component()` has its factory run inside the scope (N162). Reads in the page and layout bodies are not tracked by the outlet (N161). *Check:* unit tests for each branch, including the silent case; page-scope tests in `app.test.js` (navigation, cancel, retry, layout body, component page, destroy) and the Chromium test in `tests/browser/`.
- **C-48** Render errors (D24 `phase: 'render'`): the outlet wraps the synchronous `Page()` and `Layout()` calls (inside the page scope, C-47) in `try/catch`. On a throw it records the error (status `'error'`), renders the error view, and the pipeline reports it (§2 step 7). Errors thrown later by nested components or reactive updates are not covered; the docs say so. *Check:* unit test with a throwing page: error view shown, one `onError` with `phase: 'render'`, `afterEach` gets `status: 'error'`.
- **C-49** `destroy()` does, in order (D25):
  1. bumps the navigation epoch, so in-flight loads and hooks are dropped
  2. removes the `navigate` listener
  3. clears guards, `afterEach` and `onError` handlers
  4. stops `useMeta` watchers and puts back the host page's title and description captured by `initRouter()` (N128)
  5. clears the `provide`/`inject` context
  6. unmounts the outlet: sets the mount's private `mounted` flag to `false` so Arrow drops the page scope (C-47) and runs its `onCleanup` callbacks, then `target.replaceChildren()`
  7. replaces router state with a fresh object `{ status: 'idle', path: '', params: {}, meta: {}, … }` and the base with `'/'`
  8. marks router and app as not initialised
  It is idempotent, and works when only `initRouter()` ran. After it, `initRouter()` + `createApp()` work again. **Caveat (Arrow 1.0.6, N64, N163):** step 6 runs the cleanups registered in the page and layout functions and in a page that returns a `component()`, with or without a layout (3.1, N160, N162). A `component()` nested inside a page's or layout's template is recycled with its parent and never gets `onCleanup`, on `destroy()` or on navigation. The docs say so; an upstream Arrow issue is drafted in N64. *Check:* unit tests: (a) a page component rendered without a layout has its `onCleanup` run on `destroy()`, and a plain page inside a layout too; (b) after `destroy()`, `useRoute().status()` is `'idle'`, `inject('k')` is `undefined`, a navigate event is not intercepted, target is empty; (c) a full second `initRouter` + `createApp` cycle renders.
- **C-50** Internal state objects (router state, the mount's `mounted` flag) are replaced, not mutated back to defaults, on `destroy()`, so watchers from the old mount subscribe to an abandoned object and can be collected. Arrow 1.0.6 has no public unmount (N30). *Check:* covered by C-49 (c): a navigation after re-init doesn't re-render into the old, detached outlet (spy on the old page function).

### 1.7 Route reading, navigation helpers, meta, context

```js
/**
 * Read-only reactive accessors. Works anywhere: components, guards, state modules.
 * @returns {{
 *   path: () => string,                     // base-relative, '' before initRouter
 *   params: () => Record<string, string>,
 *   status: () => RouteStatus,
 *   meta: () => PageMeta,
 * }}
 */
export function useRoute()

/**
 * @returns {{ go: typeof go, back: () => Promise<void>, forward: () => Promise<void> }}
 */
export function useRouter()

/**
 * @param {{ title?: MetaValue, description?: MetaValue }} [config]
 * @returns {void}
 */
export function useMeta(config)

/** @param {string} key @param {unknown} value @returns {void} */
export function provide(key, value)

/**
 * @template [T=unknown]
 * @param {string} key
 * @param {T} [fallback]  returned when the key is missing or null/undefined
 * @returns {T}
 */
export function inject(key, fallback)

/** @typedef {string | (() => string)} MetaValue */
/** @typedef {'idle' | 'loading' | 'ready' | 'not-found' | 'error'} RouteStatus */
```

- **C-60** `useRoute()` getters read the current router state object at call time (so they follow C-50 replacement). `params()` values are decoded with the 2.x `matchPath` fallback for malformed escapes. *Check:* unit test reads each getter inside a `watch()` and sees it update.
- **C-61** `useRouter().back()` / `forward()` call `navigation.back()` / `forward()`, resolve on `finished`, and swallow `AbortError` like `go()`. *Check:* unit test.
- **C-62** `useMeta` semantics are unchanged from 2.x (static strings set once, functions become `watch()`ers that core stops on every navigation and on `destroy()`). A page's static `meta.title` is applied by the router after load, before render. Every committed navigation first puts back the title and description the host page had at `initRouter()` (a description tag it didn't have is removed), and so does `destroy()` (N128). *Check:* existing 2.x `meta.test.js` cases, plus one for `destroy()`, plus `router-history.test.js`.
- **C-63** `provide`/`inject` keep 2.x semantics: one app-global map, last write wins. Core reserves no keys; `'app'` and `'currentUser'` become starter conventions. *Check:* existing `context.test.js`, plus one for `destroy()`.

---

## 2. Navigation pipeline

One pipeline handles in-app navigations, the initial load (C-15) and `retry()` (C-46). Steps, for a destination `to` (base-relative):

1. **Intercept filter** (in-app navigations only). The `navigate` handler returns without intercepting when any of these hold:
   - `!event.canIntercept`
   - `event.hashChange`
   - `event.downloadRequest !== null`
   - `event.formData !== null` (a form POST is left to the browser, N22)
   - `event.navigationType === 'reload'` without `event.info?.retry` (a script reload such as `location.reload()` or Vite's dev full reload is a real document reload, N73)
   - `event.info?.rollback` (guard-cancel rollback, 2.x; only `info` objects Quiver created count, N129). This one calls `event.intercept()` with no handler before returning, so the URL changes in place without a document load or a pipeline run (N72)
   - `stripBase(new URL(event.destination.url).pathname) === null` (outside the base, R3)
   
   Otherwise it calls `event.intercept({ handler })` and steps 2–8 run in the handler.
2. **Epoch.** `const nav = begin()`: a fresh navigation record becomes `currentNav`, carrying what the run still owes (its render errors, the initial load's report). After every `await`, a run with `nav !== currentNav` returns at once: no state writes, no hooks (R14, N171). Guard results for the initial load and in-app navigations are classified by one function, `decide()`.
3. **Guards** with `{ from: settledPath | null, to }`, where `settledPath` is the last committed route (N126). After each guard, a stale epoch stops: later guards don't run. A throw goes to step 6 with `phase: 'guard'` (N2). `false`: in-app, go back to the last committed route and stop, no hooks (N126): restore its router state if a superseded navigation had set `'loading'`, then `navigation.traverseTo(settledKey, { info: rollback })` when that entry still exists and isn't current (a push or traversal: no entry added or rewritten), else `navigation.navigate(settledUrl, { history: 'replace', info: rollback })` (a replace); query and hash survive (N67). With nothing committed yet, and on the initial load, `false` redirects to `/`. A string whose normalised path equals `to` doesn't stop the guards: the next one runs (C-16, N66, N250). If it names a query or fragment that differs from the URL being navigated to, it is a redirect like any other string, and on the new URL the same return changes nothing; a bare path changes nothing. A string that isn't a same-origin path inside the base after `url()` goes to step 6 with `phase: 'guard'` (N129). Any other string: `navigation.navigate(url(result), { history: 'replace', info: { redirects: n + 1 } })` (initial load: `history.replaceState`) and stop; the new navigation runs its own pipeline, and the caller's `go()` waits for it (N127).
4. **Load.** Clear meta watchers, set state `{ status: 'loading', path: to, params: {}, meta: {}, error: null }`. Pick the first sorted route (M-6) whose pattern matches; otherwise the `notFound` loader; otherwise not-found without a page. `await loader()`. A rejection, or a module whose `default` isn't a function, goes to step 6 with `phase: 'load'`. The bad-export message names the pattern: `Route "/users/:id" must default export a page function.` (D21).
5. **Commit.** Set state `{ status: 'ready' | 'not-found', page, params, meta, layout }`, put back the host title and description, then apply a static `meta.title` (N128). Record the current entry and state as the settled route (N126).
6. **Error commit** (from 3 or 4). Set state `{ status: 'error', error, page: null, meta: {} }`, put back the host title and description, record it as the settled route. Queue `onError({ error, from, to, phase })`.
7. **Render.** `await nextTick()`. Arrow re-renders the outlet. A synchronous render throw (C-48) sets status `'error'` and queues `onError` with `phase: 'render'`.
8. **Hooks.** Call queued `onError` handlers, then `afterEach({ from, to, status })` with the final status (`'ready'`, `'not-found'` or `'error'`). For the initial load, step 7 and 8 happen inside `createApp()` (C-44).

Rules:

- **C-25** A navigation fires `afterEach` exactly once if it reaches step 5 or 6, and never if it is cancelled (`false`), redirected (the redirect target fires instead), or superseded. *Check:* unit tests for each case.
- **C-26** Every error reaches the error view before `onError` runs (D24). *Check:* in the `onError` handler, the test asserts the error view's text is already in the target.
- **C-27** Redirects are capped at 10 consecutive hops, counted through `info.redirects` (in-app) or the loop counter (initial load). The 11th hop goes to step 6 with `phase: 'guard'` and `Error('Too many redirects (10) from "<first to>".')`. 2.x only capped the initial load (N23). A redirect to the current normalised `to` that changes no query or fragment is not a hop: the next guard runs, on the initial load and in-app alike (C-16, N66, N250), so the cap only catches real cycles. *Check:* unit test with a guard that always redirects to a new path, and one with an unconditional `return '/login'` reaching `/login` both ways.
- **C-28** A rollback, redirect or `retry()` never remounts a page that didn't change, and query-only changes re-run the pipeline (2.x behaviour); since 3.3 they run the guards and keep the page mounted (§13, C-84). *Check:* existing 2.x rollback test, ported.

---

## 3. Route manifest

```js
/** @typedef {() => PageModule | Promise<PageModule>} RouteLoader */
/** @typedef {Record<string, RouteLoader>} RouteManifest */
/** @typedef {{ default: Page, meta?: PageMeta }} PageModule */
/** @typedef {() => import('@arrow-js/core').ArrowRenderable} Page */
/** @typedef {{ layout?: string, title?: string, [key: string]: unknown }} PageMeta */
/** @typedef {(content: import('@arrow-js/core').ArrowRenderable) => import('@arrow-js/core').ArrowRenderable} Layout */
/** @typedef {() => import('@arrow-js/core').ArrowRenderable} LoadingView */
/** @typedef {(props: { message: string, error: unknown, retry: () => Promise<void> }) => import('@arrow-js/core').ArrowRenderable} ErrorView */
```

Example, hand-written (Audition can use this from P3):

```js
import Home from './pages/index.js'                    // eager import is fine (D21)
export default {
  '/': () => ({ default: Home }),
  '/runs': () => import('./pages/runs/index.js'),
  '/runs/:id': () => import('./pages/runs/[id].js'),
}
```

Validation (C-12), each failure a `TypeError` naming the key:

- **M-1** `routes` is a plain object; every value is a function.
- **M-2** Every key starts with `/`, has no trailing slash (except `/` itself), no empty segment (`//`), no `?` or `#`.
- **M-3** A segment starting with `:` is a parameter whose name matches `/^[A-Za-z_$][\w$]*$/`, unique within the pattern. No wildcards, no optional segments.
- **M-4** Two keys that differ only in parameter names (`/u/:id`, `/u/:slug`) are rejected: one could never match. So are two spellings of one route (`/café`, `/caf%C3%A9`; static segments compared canonical, M-8).
- **M-5** `notFound`, if given, is a function. There is no reserved 404 key (D21): a literal `/not-found` key is an ordinary route.

Matching:

- **M-6** Routes are sorted once at `initRouter()` by `scoreRoute` descending (2.x: static segment 10, param 1), ties broken by comparing segments left to right with a static segment beating a param, then by key in code-unit order. Key order in the object never affects the result (D21, N20). *Check:* unit test: the same manifest in two key orders gives the same sorted list; `/a/:b` beats `/:a/b` for `/a/b`.
- **M-7** `matchPath` keeps 2.x semantics: segment counts equal, statics equal (canonical, M-8), params decoded with the raw-segment fallback (not normalised). Matching runs on the base-relative normalised path.
- **M-8** One representation for a static segment (R05, N135): `canonicalSegment(s)` decodes percent-escapes (a malformed one keeps the segment as written), then Unicode NFC. Keys may spell a segment literally (`/release notes`, `/café`) or encoded (`/release%20notes`); the browser's encoded pathname matches either. Paths are split on `/` before decoding, so `%2F` never splits a segment.

*Check for M-1…M-5:* one unit test per rule.

---

## 4. Scanner contract (Vite plugin, Bun plugin, CLI)

One module, `packages/quiver/src/node/scanner.js`, used by all three front-ends. It runs in Node ≥ 22.12 and Bun ≥ 1.4.4, uses only `node:fs/promises` and `node:path` (no `Bun.Glob`, so the Vite plugin runs under Node), and is never imported by browser code (C-4).

### 4.1 API (internal, not in `exports`)

```js
/**
 * @typedef {{ pattern: string, file: string }} ScanRoute     // file: POSIX path relative to dir
 * @typedef {{ routes: ScanRoute[], notFound: string | null }} ScanResult
 */

/** @param {string} dir absolute pages directory @returns {Promise<ScanResult>} */
export async function scanPages(dir)

/**
 * @param {ScanResult} scan
 * @param {(file: string) => string} specifier  maps a ScanResult file to an import specifier
 * @returns {string} ES module source
 */
export function generateManifest(scan, specifier)

/** @param {string} file POSIX path relative to the pages dir @returns {string} */
export function fileToRoutePath(file)
```

### 4.2 Rules

- **S-1** Includes every `*.js` file under `dir`, recursively. Skips any file or directory whose name starts with `.` or `_`. No other filter (2.x included every `.js`).
- **S-2** `fileToRoutePath` keeps 2.x semantics: strip `.js`, `/index` → parent (`index.js` → `/`), `[name]` → `:name`. The pattern is Unicode NFC (M-8); the import specifier keeps the name as stored on disk.
- **S-3** `not-found.js` at the root of `dir` becomes `notFound`. A `not-found.js` anywhere deeper is an error (`Nested not-found.js is not supported: users/not-found.js`); 2.x silently dropped it (N25).
- **S-4** Two files that map to the same pattern (`users.js` + `users/index.js`, or `café.js` stored once as NFC and once as NFD), or that differ only in parameter names (M-4), are an error naming both files.
- **S-5** A pattern that fails M-2/M-3 is an error naming the file. So is a `%` in a name (a file name is the decoded text, so `%` would read as an escape) or a `\` (a browser turns it into `/`) (N135).
- **S-6** `routes` is sorted by `pattern` in code-unit order (stable diffs; core sorts for matching, M-6). Files are POSIX paths whatever the OS.
- **S-7** Errors are thrown as `Error` with message prefix `[quiver] `. The scan collects all errors and throws once, listing each on its own line.
- **S-8** `generateManifest` output, byte for byte except specifiers:
  ```js
  // Generated by Quiver. Do not edit.
  export default {
    '/': () => import('<specifier(index.js)>'),
    '/users/:id': () => import('<specifier(users/[id].js)>'),
  }
  export const notFound = () => import('<specifier(not-found.js)>')
  ```
  With no root `not-found.js`: `export const notFound = undefined`. Keys and specifiers are emitted with `JSON.stringify` then re-quoted as single quotes; LF line endings; trailing newline.

App usage is the same for all three front-ends:

```js
import routes, { notFound } from 'quiver:routes'   // or './routes.gen.js'
await initRouter({ routes, notFound })
```

### 4.3 Vite plugin (`@go4cas/quiver/vite`)

```js
/**
 * @param {{ dir?: string }} [options]  pages dir, relative to Vite root; default 'src/pages'
 * @returns {VitePluginLike}
 */
export default function quiver(options)
```

- **S-10** Resolves the id `quiver:routes` to `\0quiver:routes` and loads `generateManifest(scan, f => toPosix(path.join(absDir, f)))` (absolute paths).
- **S-11** In dev, adding or removing a `.js` file under `dir` invalidates the virtual module and triggers a full reload, unless the scanner skips it (a path segment starting with `_` or `.`, S-1; 3.0.1, N124). Editing a page uses Vite's normal HMR.
- **S-12** Scan errors fail `vite build` and show the Vite error overlay in dev.
- **S-13** The return type is a local structural typedef (`{ name, configResolved, resolveId, load, configureServer }`; `configResolved` resolves `dir` against Vite's root, N75), not `import('vite').Plugin`, so the published `.d.ts` needs no `vite` types and `vite` is not a peer (§9 rule 5).

### 4.4 Bun plugin (`@go4cas/quiver/bun`)

```js
/**
 * @param {{ dir?: string }} [options]  pages dir, relative to process.cwd(); default 'src/pages'
 * @returns {BunPluginLike}
 */
export default function quiver(options)
```

- **S-20** `setup(build)` registers `onResolve({ filter: /^quiver:routes$/ })` → namespace `quiver`, and `onLoad({ filter: /.*/, namespace: 'quiver' })` → `{ contents: generateManifest(scan, absolute), loader: 'js' }`.
- **S-21** Works with `Bun.build({ splitting: true })` on Bun 1.4.4, emitting one chunk per page (SPEC appendix spike; P4 re-proves it with a test).
- **S-22** Return type is a local structural typedef (no `bun-types`), same reason as S-13. Bun's dev server and `bunfig.toml` plugins are not covered in v3.

### 4.5 CLI (`quiver routes`)

```
quiver routes [--dir <pages dir>] [--out <file>] [--watch]
  --dir    default src/pages    (relative to cwd)
  --out    default src/routes.gen.js
  --watch  rescan on add/remove/rename under --dir
```

- **S-30** Writes `generateManifest(scan, f => relative specifier from dirname(out))`. Specifiers always start with `./` or `../`.
- **S-31** Writes only when the content changed (no mtime churn under `--watch`), through a sibling temporary file (`.<name>.<pid>.tmp`) renamed over `--out`, so a reader never sees a partial manifest (N136).
- **S-32** Exit codes: `0` success; `1` scan error (messages on stderr), or under `--watch` a `--dir` that can't be watched (S-33); `2` usage error (unknown command or flag, or an `--out` `.js` file inside `--dir` that the scanner would pick up as a page, N114; prints usage). `quiver --help` and `quiver routes --help` print usage and exit `0`.
- **S-33** `--watch` uses `fs.watch(dir, { recursive: true })`, debounced 50 ms, started before the first write (N114). Scans run one at a time; changes during a scan queue one more, so the last scan starts after the last change. Events for names S-1 skips are ignored. A scan error under `--watch` is printed, the last good manifest stays, and the watcher keeps running. A missing or unreadable `--dir`, or a watcher error, prints one `[quiver] ` line and exits `1` (N136).
- **S-34** `bin/quiver.js` starts with `#!/usr/bin/env node` and uses no Bun-only API, so it runs on Node ≥ 22.12 (D20) and on Bun.

### 4.6 Parity (P4 Done-when)

- **S-40** One fixture `packages/quiver/tests/fixtures/pages/` (static, nested, index, dynamic, nested dynamic, a name with a space and one with a non-ASCII letter (N135), root `not-found.js`, a `_partial.js` and a `.hidden.js` that must be skipped) produces, through each front-end, a module whose source is identical after replacing every import specifier with the fixture-relative file. *Check:* one Vitest test calls the Vite plugin's `load`, the Bun plugin's `onLoad` callback (with a fake `build`), and the CLI (spawned with `node` into a temp dir), normalises specifiers, and compares the three strings with each other and with a committed snapshot. Error rules S-3…S-5 each have a broken fixture.

---

## 5. Package exports

Common rules for both published packages (D20):

- **X-1** `"type": "module"`, `"license": "MIT"`, a `LICENSE` file, `"sideEffects": false`, an `exports` map with `"types"` first and `"default"` second in each condition object, `"./package.json"` exported. No `main`, `module` or `browser` field. Core also sets a top-level `"types"` equal to `exports["."].types`, for TypeScript's `moduleResolution: node10`, which ignores `exports` (3.0.1, N124). The scoped `@go4cas/quiver` sets `"publishConfig": { "access": "public" }` (N120); the unscoped `arrow-use` needs none.
- **X-2** `peerDependencies` is exactly `{ "@arrow-js/core": "^1.0.6" }`. `dependencies` is absent. `@arrow-js/core` is also in `devDependencies` for tests.
- **X-3** Published runtime files are the untouched source. `prepack` only adds generated files (`types/`, and for core `recipes/`); `postpack` removes them. Both paths are in `.gitignore`.
- **X-4** Every `exports` target and every `files` entry exists after `prepack`. *Check:* a test (P8) runs `npm pack --dry-run --json` per package and asserts the file list: runtime files, `.d.ts` per runtime file, `LICENSE`, `README.md`, and for core `AGENTS.md`, `llms.txt`, `recipes/**`, `bin/quiver.js`, `client.d.ts`.

### 5.1 `@go4cas/quiver` (`packages/quiver/package.json`)

```json
{
  "name": "@go4cas/quiver",
  "version": "3.0.3",
  "type": "module",
  "license": "MIT",
  "sideEffects": false,
  "types": "./types/index.d.ts",
  "exports": {
    ".":      { "types": "./types/index.d.ts",     "default": "./src/index.js" },
    "./vite": { "types": "./types/node/vite.d.ts", "default": "./src/node/vite.js" },
    "./bun":  { "types": "./types/node/bun.d.ts",  "default": "./src/node/bun.js" },
    "./client": { "types": "./client.d.ts" },
    "./package.json": "./package.json"
  },
  "bin": { "quiver": "./bin/quiver.js" },
  "files": ["src", "types", "bin", "client.d.ts", "recipes", "AGENTS.md", "llms.txt", "README.md", "LICENSE"],
  "peerDependencies": { "@arrow-js/core": "^1.0.6" },
  "engines": { "node": ">=22.12" },
  "scripts": {
    "typecheck": "tsc -p jsconfig.json && tsc -p jsconfig.node.json",
    "test": "vitest run",
    "prepack": "node scripts/prepack.js",
    "postpack": "node scripts/postpack.js"
  }
}
```

- **X-10** `recipes/` lives at the repo root (D19) and is copied into `packages/quiver/recipes/` by `prepack`, because npm's `files` can't reach outside the package folder (N24). The copy excludes each recipe's tests and the recipes workspace's `package.json`/`jsconfig.json`. Recipes are not in `exports` (D32).
- **X-11** `prepack` emits `.d.ts` into `types/` with `tsc -p jsconfig.types.json` (`declaration`, `emitDeclarationOnly`, `outDir: types`, includes `src`). TS 7.0.2 emits declarations from the 2.x JSDoc cleanly (N26). The emitted `.d.ts` name no DOM type that TypeScript 5.x's lib lacks (such as `NavigationResult`), so consumers on TS 5.x or 7 with `skipLibCheck: false` check cleanly under `bundler`, `nodenext` and (main entry) `node10`. *Check:* `bun run pack:types` (N125).
- **X-13** `./client` is a types-only entry: the hand-written `client.d.ts` declares the virtual module `quiver:routes` (default `RouteManifest`, `notFound: RouteLoader | undefined`). Apps add `"@go4cas/quiver/client"` to `compilerOptions.types` (N74, agreed with P4).
- **X-12** The version is `3.0.0` from P2 on (`3.0.1` since the first patch, `3.0.3` since the audit fixes), not a prerelease. Bun links the starter's `^3.0.0` to the workspace only when the workspace version satisfies the range; `3.0.0-alpha.0` makes `bun install` go to npm and fail (N18).

### 5.2 `arrow-use` (`packages/arrow-use/package.json`)

```json
{
  "name": "arrow-use",
  "version": "0.1.2",
  "type": "module",
  "license": "MIT",
  "sideEffects": false,
  "exports": {
    ".": { "types": "./types/index.d.ts", "default": "./src/index.js" },
    "./package.json": "./package.json"
  },
  "files": ["src", "types", "README.md", "LICENSE"],
  "peerDependencies": { "@arrow-js/core": "^1.0.6" },
  "scripts": {
    "typecheck": "tsc -p jsconfig.json",
    "test": "vitest run",
    "prepack": "tsc -p jsconfig.types.json",
    "postpack": "node -e \"fs.rmSync('types',{recursive:true,force:true})\""
  }
}
```

- **X-20** One entry (`.`). No per-composable subpaths in 0.1; `sideEffects: false` lets bundlers drop unused ones, and the no-build import map needs one line.
- **X-21** The name appears only in `package.json`, imports and docs, so a switch to `@go4cas/arrow-use` is one find-and-replace (D4). *Check:* P8 greps for it.

---

## 6. Workspace layout

```
package.json            private root: workspaces, fan-out scripts, shared devDependencies
jsconfig.base.json      shared compilerOptions (strict, checkJs, es2022, bundler resolution)
vitest.config.js        root project: tests/repo/** only
tests/repo/             repo-wide checks (W-10)
packages/quiver/
  src/                  browser code: index.js, router.js, base.js, match.js, state.js,
                        app.js, context.js, meta.js, route.js (useRoute/useRouter)
  src/node/             scanner.js, vite.js, bun.js (Node/Bun only)
  bin/quiver.js
  scripts/              prepack.js, postpack.js
  tests/                unit tests + fixtures/
  jsconfig.json         src/ minus src/node/, types: []
  jsconfig.node.json    src/node/, bin/, scripts/, types: ["node"]
  jsconfig.types.json   declaration emit
  vitest.config.js      environment: 'jsdom'
  AGENTS.md  llms.txt  README.md  LICENSE
packages/arrow-use/
  src/                  index.js, useFetch.js, useStorage.js, useMediaQuery.js, useEventListener.js,
                        useDebounce.js, useAsyncState.js (0.2), errorMessage.js (internal)
  tests/  example/      vanilla Arrow app (U-11)
  jsconfig.json  jsconfig.types.json  vitest.config.js  README.md  LICENSE
recipes/                private workspace "quiver-recipes": typecheck + tests only, never published
  <name>/               <name>.js, <name>.css, README.md, tests/
starter/                private "quiver-starter": the degit target
  src/  public/  tests/{unit,e2e}/  index.html  vite.config.js  playwright.config.js
  jsconfig.json  vitest.config.js  CLAUDE.md  package.json
examples/vite/  examples/bun/  examples/no-build/   private, each with tests/e2e/
docs/                   private "quiver-docs": VitePress, builds to docs/.vitepress/dist
planning/               not a workspace
plugins/quiver/         Claude Code plugin with the /add-* commands (P7, N101); .claude-plugin/marketplace.json at the root lists it
```

- **W-1** Root `package.json`: `"private": true`, `"workspaces": ["packages/*", "recipes", "starter", "examples/*", "docs"]`, `engines.bun: ">=1.4.4"` (D34).
- **W-2** Root scripts (D33). `bun run --filter '*' <script>` runs the script in every workspace that has it, skips the rest, and orders by dependency (N27):
  ```json
  "typecheck": "bun run --filter '*' typecheck",
  "test":      "vitest run && bun run --filter '*' test",
  "test:e2e":  "bun run --filter '*' test:e2e",
  "dev":       "bun run --filter quiver-starter dev",
  "build":     "bun run --filter quiver-starter build",
  "docs:dev":  "bun run --filter quiver-docs dev",
  "docs:build":"bun run --filter quiver-docs build"
  ```
  So §9 rule 4's `bun run typecheck && bun run test && bun run test:e2e` works unchanged from the root, and `docs.yml`'s `bun run docs:build` still writes `docs/.vitepress/dist` (D19).
- **W-3** Shared dev tools (`typescript`, `vitest`, `jsdom`, `@playwright/test`) are root `devDependencies`. The starter also lists the ones it uses (`vite`, `vitest`, `jsdom`, `@playwright/test`, `typescript`), because a degit copy has no root. Nothing new is added beyond §11 Q-A.
- **W-4** Workspace dependencies use real ranges, never `workspace:` in the starter (D19, D34). Examples and recipes use `"@go4cas/quiver": "^3.0.0"` and `"arrow-use": "^0.1.0"` too, so copied examples install.
- **W-5** Each workspace has its own `jsconfig.json`. The published packages' configs extend `../../jsconfig.base.json`; core's browser config has `"types": []`, so `import.meta.glob`/`.hot` fail typecheck (D33, R1). The starter's config is self-contained (the base's compiler options copied in, plus `"types": ["vite/client"]`), because a degit copy of `starter/` has no parent config to extend (N56; accepted with P2).
- **W-6** Starter `main.js` passes `base: import.meta.env.BASE_URL` to `initRouter`, and `vite.config.js` sets `base: process.env.QUIVER_BASE ?? '/'`. This is how the sub-path e2e runs without changing app code.
- **W-7** Recipes (P7, N105): `recipes/index.json` is the registry (per recipe: `files` copied into apps, `css` load order, `requires`, `packages`, `aliases`), checked by `recipes/tests/registry.test.js`. Apps install a recipe by copying its `files` to `src/quiver/<name>/`; the starter holds exact copies (`bun run recipes:sync`, `tests/repo/recipes-sync.test.js`).

Repo-wide checks (D34), all plain Vitest tests reading files, in `tests/repo/`:

- **W-10** `boundaries.test.js`: nothing under `packages/quiver/` imports from `starter/`, `recipes/` or `examples/`; nothing under `packages/arrow-use/` imports `@go4cas/quiver` or a relative path outside the package; nothing under `recipes/useForm/` imports `@go4cas/quiver` (D32).
- **W-11** `starter-deps.test.js`: no value in `starter/package.json` starts with `workspace:`.
- **W-12** `tailwind.test.js`: the R7 grep. Walks the repo excluding `.git/`, `node_modules/`, `planning/`, `bun.lock` and build output; matches only in `CHANGELOG.md`, the Tailwind guide, the layer-order note (D29), `docs/guide/migration.md`, and exactly one line of `docs/.vitepress/config.js` (the sidebar link to the Tailwind guide, N116). Active from P1.
- **W-13** `packages.test.js`: X-1, X-2 and engines rules for both published packages.

---

## 7. CI layout

`.github/workflows/test.yml` (triggers: push to `main`, pull requests, and from P1 a manual `workflow_dispatch` for `screenshots-update`):

| Job | Steps | From |
|---|---|---|
| `unit` | setup-bun `1.4.x` · `bun install --frozen-lockfile` · `bun run typecheck` · `bun run test` · setup-node `22` · `node packages/quiver/bin/quiver.js routes --dir packages/quiver/tests/fixtures/pages --out "$RUNNER_TEMP/routes.gen.js"` (proves S-34 on Node) | P2 (CLI step P4) |
| `e2e` | setup-bun · install · `bunx playwright install --with-deps chromium` · `bun run test:e2e` | now |
| `screenshots` | runs in the container `mcr.microsoft.com/playwright:v<bun.lock version>-noble` (DESIGN §8.3) · apt `unzip` · setup-bun · install · `bun run test:visual`; baselines live in the repo and are only updated on CI (D35) | P1 |
| `screenshots-update` | only on a manual `workflow_dispatch` with `update-screenshots` (added to the triggers in P1), never on `main`; same container; `test:visual --update-snapshots=changed`, then commits the PNGs to the branch. The only job with `contents: write` | P1 |
| `pack` | setup-bun · setup-node `22` · install · `bun run pack:check` (the X-4 `npm pack --dry-run --json` test for both packages, `tests/pack/`) · `bunx playwright install --with-deps chromium` · `bun run pack:try` (the examples and the starter, copied out, typecheck and e2e against the packed tarballs, N119) · `bun run pack:types` (the packed `.d.ts` in fresh TS 5.9 and repo-TS projects, `skipLibCheck: false`, N125) | P8 |

`.github/workflows/docs.yml` doesn't change (W-2 keeps its command and output path).

- **CI-1** Playwright configs live per workspace; each `webServer` uses a fixed port with `--strictPort` so `--filter` runs can't collide: starter `5173`, starter sub-path `5174`, `examples/vite` `5180`, `examples/bun` `5181`, `examples/no-build` `5182`, and each example's base-path project 10 higher (`5190`, `5191`, `5192`; N81). The `arrow-use` example (U-11) uses `5183` and has no base-path project, as it has no router (N93). The recipes' plain Arrow app (`recipes/e2e/`, P7) uses `5184`, also without a base-path project (N112). `examples/basecoat` uses `5187`/`5197`.
- **CI-2** The starter's Playwright config has two projects: `root` (`baseURL: http://localhost:5173/`) and `subpath` (`baseURL: http://localhost:5174/sub/app/`, server started with `QUIVER_BASE=/sub/app/`). The whole starter suite runs in both (P3 Done-when).
- **CI-3** E2E tests navigate with relative URLs (`page.goto('users/1')`, `page.goto('./')`), never a leading `/`, because Playwright resolves `/…` against the origin and would drop `/sub/app/`. *Check:* a repo test greps `starter/tests/e2e` and `examples/*/tests` for `goto('/`; zero matches.
- **CI-4** The sub-path project also has (P3): a deep link (`goto('users/1')` renders the user), back/forward, a link outside the base (the test sets `window.__quiverMarker = 1`, clicks a link to `/outside`, waits for load, and asserts the marker is gone, which proves a full document load), and Cmd/Ctrl-click (`click({ modifiers: ['ControlOrMeta'] })` opens a new page via `context.waitForEvent('page')` and the original URL doesn't change).
- **CI-5** Examples (P5) each run a smoke test at `/` and one project under a base path. `examples/no-build` is served by a small `Bun.serve` script with an SPA fallback (no new dependency) and an import map that maps only `@go4cas/quiver` and `@arrow-js/core` (one Arrow copy, R5/R6). Its test asserts that exactly one `@arrow-js/core` entry URL was requested (Arrow's `dist/index.mjs` imports its own internal chunk, so the package serves two files; N82) and nothing came from another origin. `examples/vite` runs the dev server at `/` and a production build (`vite build` + `vite preview`) under `/sub/app/`; `examples/bun` and `examples/no-build` take the base from `<base href>`, which their server fills in from `QUIVER_BASE` (N83).

---

## 8. Composables conventions (`arrow-use`), as testable rules

These turn SPEC §7 "Composables" (D7, D8) into checks. P6 implements them; the review checks each **Check**.

- **U-1 Peer only.** `package.json` matches X-2. *Check:* W-13.
- **U-2 Public Arrow only.** Every import specifier in `src/` is relative or exactly `@arrow-js/core`. No `@arrow-js/core/internal`, no `@go4cas/quiver`, nothing else. *Check:* W-10 plus a package-local regex test.
- **U-3 Nothing at import.** Importing `src/index.js` under Vitest `environment: 'node'` (no `window`, `document`, `localStorage`, `matchMedia`) succeeds, and module top levels contain only imports, exports and declarations. *Check:* node-environment test.
- **U-4 Guarded at call time.** Each composable called in the node environment returns its full shape without throwing, and its getters return the documented no-browser default (table below). *Check:* one test per composable.
- **U-5 Inside and outside components.** Each composable called outside `component()` doesn't throw and returns `stop()`. Called inside a mounted `component()`, its cleanup runs when the component unmounts (Arrow's `onCleanup` throws outside a component, so it's registered with `try { onCleanup(stop) } catch {}`). *Check:* two tests per composable: outside → `stop()` releases (listener removed, request aborted); inside → unmount releases without calling `stop()`.
- **U-6 Getters, plus `stop`.** The return value is a plain object. Every state member is a zero-argument function; there are no raw values and no exposed `reactive()` objects. Every return includes `stop()`, which is idempotent and leaves getters returning their last value, except that a request in flight is aborted, so `useFetch().loading()` is `false` after `stop()`. *Check:* a shape test iterates the returned object: every member is a function, and `stop` is present.
- **U-7 Options last.** Signatures are `useX(required…, options = {})`; every option is optional with a default in JSDoc. *Check:* review against the JSDoc; typecheck catches missing defaults under `strict`.
- **U-8 One file per composable.** `src/useX.js` exports a named `useX`; `src/index.js` re-exports each and nothing else; no default exports. *Check:* a test lists `src/use*.js` and compares with `Object.keys(await import('../src/index.js'))`.
- **U-9 Typed.** Every export has `@param`/`@returns` JSDoc and the package typechecks under `strict` + `checkJs`; `prepack`'s `.d.ts` has no `any` on exported signatures except where the JSDoc says `any` on purpose (`useFetch` `data()`). *Check:* `bun run typecheck`; P8 inspects the `.d.ts`.
- **U-10 Plain ESM + JSDoc, no build** (D16). *Check:* X-3.
- **U-11 Vanilla Arrow example.** `packages/arrow-use/example/` uses every composable (0.2: including a debounced search, `useDebounce` feeding a `useFetch` URL function) with only `@arrow-js/core` and `arrow-use` behind an import map, and an e2e smoke test runs in CI. *Check:* the test.
- **U-12 Function inputs** (0.2, N260). An input that can change may be a function. It is read inside Arrow's `watch(fn, after)`, so the composable follows the `reactive()` values it reads; `after` compares with the last value (Arrow calls it again on every write, even of the same value), a throwing function never throws into Arrow, and `stop()` and unmounting stop the watcher. Applies to `useFetch`'s `url` and `useDebounce`'s `source`; `useEventListener`'s target function stays read once (Arrow has no element ref to watch). *Check:* per-composable tests that a change re-runs, a same-value write doesn't, and `stop()`/unmount stop following.
- **U-13 `supported()`** (0.2, N260). A composable whose browser API may be missing returns `supported(): boolean`, so a no-browser default (`matches()` is `false`) can be told apart from a real value: `useFetch` (a global `fetch`), `useStorage` (the storage area could be opened), `useMediaQuery` (`matchMedia`). Composables that need no browser API (`useDebounce`, `useAsyncState`) and `useEventListener` (whose target is the caller's) have none. *Check:* the no-browser test expects `false`, the jsdom tests `true`.

### 8.1 v0.1 signatures

```js
/**
 * @param {string} url
 * @param {{ immediate?: boolean, transform?: (raw: any) => any } & RequestInit} [options]  immediate default true
 * @returns {{ data: () => any, loading: () => boolean, error: () => string | null,
 *             status: () => number | null, refetch: () => Promise<void>, reset: () => void, stop: () => void }}
 */
export function useFetch(url, options)
// 2.x behaviour kept (abort on refetch, supersession, AbortSignal.any). New: stop() aborts and ignores later refetch().

/**
 * @template T
 * @param {string} key
 * @param {T} initial
 * @param {{ storage?: 'local' | 'session', serializer?: { read: (raw: string) => T, write: (value: T) => string } }} [options]
 *   storage default 'local'; serializer default JSON
 * @returns {{ value: () => T, set: (value: T) => void, remove: () => void, stop: () => void }}
 */
export function useStorage(key, initial, options)
// Syncs across tabs through the 'storage' event. Storage that throws (private mode, blocked) falls back to memory.

/**
 * @param {string} query
 * @returns {{ matches: () => boolean, stop: () => void }}
 */
export function useMediaQuery(query)

/**
 * @param {EventTarget | (() => EventTarget | null | undefined) | null | undefined} target
 * @param {string} type
 * @param {(event: Event) => void} handler
 * @param {AddEventListenerOptions} [options]
 * @returns {{ stop: () => void }}
 */
export function useEventListener(target, type, handler, options)
// A getter target is read once at call time (Arrow has no ref type to watch).
```

| Composable | No-browser default (U-4) |
|---|---|
| `useFetch` | `data() === null`, `loading() === false`; with `immediate`, no request is made when `fetch` is undefined |
| `useStorage` | `value() === initial`; `set` updates the in-memory value |
| `useMediaQuery` | `matches() === false` |
| `useEventListener` | no listener; `stop()` is a no-op |

### 8.2 v0.2 additions (N260)

```js
/**
 * @param {string | (() => string | null | undefined)} url  a function is followed (U-12); null/undefined/'' requests nothing
 * @returns {{ …v0.1, supported: () => boolean }}
 */
export function useFetch(url, options)
// useStorage and useMediaQuery also return supported() (U-13).

/**
 * @template T
 * @param {() => T} source  read inside watch (U-12)
 * @param {{ delay?: number }} [options]  delay default 300 (ms)
 * @returns {{ value: () => T, flush: () => void, stop: () => void }}
 */
export function useDebounce(source, options)

/**
 * @template T
 * @param {(signal: AbortSignal) => T | Promise<T>} task
 * @param {T} initial  data() before the first success and after reset()
 * @param {{ immediate?: boolean }} [options]  immediate default true
 * @returns {{ data: () => T, loading: () => boolean, error: () => string | null,
 *             execute: () => Promise<void>, reset: () => void, stop: () => void }}
 */
export function useAsyncState(task, initial, options)
// useFetch's rules: a new run aborts the previous signal, a superseded run never writes, errors become
// messages ('Task failed' for null/undefined/message-less objects), execute() never rejects.
```

| Composable | No-browser default (U-4) |
|---|---|
| `useDebounce` | same as in a browser (needs only `setTimeout`) |
| `useAsyncState` | same as in a browser |

---

## 9. Typedef index

All in `packages/quiver/src/types.js` (JSDoc only, no runtime code), re-exported for `.d.ts` consumers: `RouteManifest`, `RouteLoader`, `PageModule`, `Page`, `PageMeta`, `Layout`, `LoadingView`, `ErrorView`, `ErrorViewProps`, `InitRouterOptions`, `CreateAppOptions`, `App`, `NavigationGuard`, `GuardContext` (`{ from: string | null, to: string }`), `AfterEachHook` / `AfterEachContext` (`{ from: string | null, to: string, status: 'ready' | 'not-found' | 'error' }`), `ErrorHook` / `ErrorContext` (`{ error: unknown, from: string | null, to: string, phase: ErrorPhase }`), `ErrorPhase` (`'guard' | 'load' | 'render'`), `RouteStatus`, `MetaValue`.

Apps import them as `/** @typedef {import('@go4cas/quiver').RouteManifest} RouteManifest */`.

---

## 10. Choices this spec makes beyond DECISIONS.md

Accept or change these in the review of this PR. Each is the smallest rule that closes a gap found while writing the signatures; none adds scope.

| # | Choice | Why |
|---|---|---|
| T1 | `destroy` is also a named export, and `app.destroy === destroy` | the coordinator brief lists `destroy` among core functions; tests and HMR can tear down without holding `app` |
| T2 | `initRouter` twice, `go()` before init, unknown target, initial URL outside base all throw (C-11, C-14, C-31, C-42) | fail loud on misconfiguration, matching D26's startup-order error |
| T3 | Not-found without a `notFound` page renders the error view with `No route matches "<path>".`, status stays `'not-found'`, no `onError` (C-45) | D28 defines only loading/error views; a third bare view would be new API |
| T4 | Initial-navigation hooks fire inside `createApp()` after mount (C-44) | D24 says the error view shows before `onError`, and there is no view before mount (N28) |
| T5 | `retry()` is `navigation.reload()` (C-46) | reuses the pipeline, re-runs guards so a guard error can be retried |
| T6 | `go()` and redirect strings keep query and hash (C-30, C-32) | 2.x dropped them through `normalizePath` (N21); D18 already keeps them in `url()` |
| T7 | Form POST and download navigations are not intercepted (§2 step 1) | 2.x would swallow a POST (N22) |
| T8 | In-app redirect cap of 10 (C-27) | 2.x could loop forever on in-app redirects (N23) |
| T9 | Deterministic tie-break in route sorting (M-6), and M-4 rejects param-name-only duplicates | D21 says key order doesn't matter, but `scoreRoute` has ties (N20) |
| T10 | Scanner skips `_*` and `.*`, rejects nested `not-found.js` (S-1, S-3) | 2.x silently dropped nested ones (N25); `_` gives pages folders a place for partials |
| T11 | `createApp` replaces the target's existing children (C-43) | a static placeholder would otherwise sit above the app |
| T12 | `src/node/` split, two core jsconfigs (W-5) | keeps `node:` out of browser code and lets C-4 be a typecheck failure |
| T13 | `recipes/` is a private workspace for tests and typecheck, copied into the core tarball at `prepack` (X-10) | D19 says "not a package" (not published); npm `files` can't reach outside the package (N24) |
| T14 | `arrow-use` v0.1 signatures in §8.1, including `stop()` on `useFetch` and `useStorage`'s `storage: 'local' \| 'session'` | SPEC §7 rule 2 requires `stop()`; P6 needs a fixed API to build against |
| T15 | Plugin return types are local structural typedefs (S-13, S-22) | keeps `vite`/`bun-types` out of the published `.d.ts` and out of peers |
| T16 | `srcDir` option (default `src`) on both plugins, `--src` on the CLI; `dir` keeps meaning the pages directory (S-60, S-62, S-63) | Nuxt's name for the same thing; a `root` option would be confused with Vite's `root` |
| T17 | A built-in literal reader for page `meta` instead of a JS parser (S-56) | §9 rule 5 forbids a new dependency; every starter `meta` is a literal (N186) |
| T18 | A `quiver app` CLI command rather than a `--app` flag on `quiver routes` (S-63) | the module has its own inputs (`--src`) and output; one command per generated module keeps `quiver routes` unchanged |
| T19 | The async `createApp` form is chosen by argument count (C-73) | the two shapes share no required key, and a count can't be mistaken; JSDoc `@overload` types both |
| T20 | Global middleware and section middleware run after `beforeEach` guards (C-71) | code-registered guards are the app's escape hatch and should see every navigation first |
| T21 | Layout and middleware folders read one level deep, other subfolders are errors (S-51, S-52) | a silently ignored `middleware/admin/auth.js` would be a guard that never runs |
| T22 | A failed two-argument `createApp` undoes its own `provide()` calls (C-74) | lets a caller fix the options and retry without `destroy()` |

---

## 11. Open questions for Cas

- **Q-A (new dev dependency).** *Answered: yes (Cas, 2026-11-10); P4 adds it (N80).* The scanner, both plugins and the CLI import `node:fs/promises` and `node:path`. Under `checkJs` + `strict`, `tsc` fails with TS2591 ("Cannot find name 'node:fs/promises'… install type definitions for node") without `@types/node` (N19). Recommendation: add `@types/node` (22.x) as a **dev** dependency of `packages/quiver` only, used by `jsconfig.node.json`. The alternative is leaving `src/node/` and `bin/` out of typecheck, which weakens CI. This needs your OK under §9 rule 8.
- **Q-B (plugin location).** *Answered by P7: `plugins/quiver/`, with a root `.claude-plugin/marketplace.json` (N101).* P7 must pick where the Claude Code plugin lives (`plugins/quiver/` vs a root `.claude-plugin/`). It doesn't affect any API here, so it's left to P7 unless you have a preference.

---

## 12. Conventions layer (3.2, P9, D37–D44)

Additive to §1–§4: nothing above changes shape, and an app that uses `quiver:routes` with the 3.1 startup order keeps working. Rule IDs continue each prefix (`C-70…`, `M-20…`, `S-50…`). Choices this section makes beyond D37–D44 are T16–T22 in §10.

### 12.1 App folders

All paths are relative to the source directory `srcDir` (default `src`, T16). Every folder and `app.config.js` is optional except `pages/`.

| Path | Holds | Becomes |
|---|---|---|
| `pages/` | routes (§4, unchanged) | `routes`, `notFound` |
| `pages/**/_middleware.js` | a section guard | `middleware.sections[<folder pattern>]` |
| `layouts/<name>.js` | a `Layout` (default export) | `layouts[<name>]` |
| `middleware/<file>.js` | a global guard (default export) | `middleware.global`, in file-name order |
| `views/loading.js`, `views/error.js` | a `LoadingView`, an `ErrorView` | `views.loading`, `views.error` |
| `app.config.js` | a plain object (default export) | `config` |
| each page's literal `meta.nav` | `{ label, order? }` | `nav` |

### 12.2 The app manifest (`quiver:app`)

```js
/**
 * @typedef {Object} AppManifest
 * @property {RouteManifest} routes
 * @property {RouteLoader} [notFound]
 * @property {Record<string, Layout>} layouts
 * @property {MiddlewareManifest} middleware
 * @property {{ loading?: LoadingView, error?: ErrorView }} views
 * @property {NavItem[]} nav
 * @property {Record<string, unknown>} config
 *
 * @typedef {{ global?: NavigationGuard[], sections?: Record<string, NavigationGuard[]> }} MiddlewareManifest
 * @typedef {{ to: string, label: string }} NavItem
 */
```

- **M-20** The typedefs `AppManifest`, `MiddlewareManifest` and `NavItem` live in `types.js` and are re-exported from the entry as types only; C-1's 13 runtime names don't change. *Check:* C-1 still passes; `pack:types` compiles a consumer that imports the three types.
- **M-21** `middleware.sections` keys are route patterns that pass M-2/M-3 (`'/'` covers every route). A section applies to a matched route when the section's segments are a prefix of the route pattern's segments, comparing static segments canonically (M-8) and treating any two parameter segments as equal. Sections apply in order of segment count, outermost first. *Check:* unit tests: `/admin` covers `/admin` and `/admin/users/:id`, not `/administrator`; `/users/:id` covers `/users/:slug/edit`.
- **M-22** Hand-written app manifests are valid: everything the generator emits can be written by hand, so no-build apps without the CLI can use the async `createApp` form too.

### 12.3 Scanner (`scanApp`)

```js
/**
 * @typedef {Object} AppScanResult
 * @property {ScanResult} pages                  §4.1, unchanged
 * @property {{ name: string, file: string }[]} layouts
 * @property {string[]} middleware               files, in run order
 * @property {{ pattern: string, file: string }[]} sections
 * @property {{ loading: string | null, error: string | null }} views
 * @property {string | null} config
 * @property {NavItem[]} nav
 * @property {string[]} warnings                 each prefixed `[quiver] `
 */
/** @param {string} srcDir @param {{ pagesDir?: string }} [options] @returns {Promise<AppScanResult>} */
export async function scanApp(srcDir, options)
/** @param {AppScanResult} scan @param {(file: string) => string} specifier @returns {string} */
export function generateApp(scan, specifier)
```

- **S-50** `scanApp` runs `scanPages` (§4) on `pagesDir` (default `<srcDir>/pages`) with every rule S-1…S-7 unchanged, and the same collect-then-throw error reporting (S-7) for the rules below.
- **S-51** `layouts/`: each `*.js` file directly inside is a layout named after the file without `.js`. Names match `/^[A-Za-z0-9][A-Za-z0-9-]*$/`; another name is an error naming the file. Names starting with `_` or `.` are skipped (S-1), so `layouts/_parts/` holds helpers. Any other subdirectory is an error naming it.
- **S-52** `middleware/`: each `*.js` file directly inside is global middleware, sorted by file name in code-unit order (S-6). `_`/`.` names are skipped; another subdirectory is an error. The docs recommend two-digit prefixes (`01.auth.js`), since `10.x.js` sorts before `2.x.js`.
- **S-53** `pages/**/_middleware.js` is a section guard for its folder's pattern (`fileToRoutePath` of the folder, so `pages/users/[id]/_middleware.js` → `/users/:id`, `pages/_middleware.js` → `/`). It is the one `_` name the scanner reads; S-1 still keeps it out of `routes`. A section whose folder holds no route is allowed (it guards nothing until one is added).
- **S-54** `views/`: only `loading.js` and `error.js` are read; another `*.js` name directly inside is an error naming the two allowed names. `_`/`.` names are skipped.
- **S-55** `app.config.js` directly in `srcDir`, if present. The scanner does not read its contents.
- **S-56** Literal `meta` reading (D41, D43, T17): for each page, the scanner looks for one `export const meta =` and reads the value with a small built-in reader that accepts object and array literals, single- or double-quoted strings without `${}`, numbers, `true`, `false`, `null`, quoted or bare keys, trailing commas and comments. Anything else (a call, an identifier, a template literal, a spread) makes the whole `meta` unreadable. No parser dependency (§9 rule 5).
- **S-57** `nav`: a page whose readable `meta.nav` is `{ label: string, order?: number }` contributes `{ to: <pattern>, label }`. Items sort by `order` ascending (missing `order` sorts last), then by pattern (S-6). A `meta.nav` of another shape, on a pattern with a parameter, or on `not-found.js`, is a warning and is skipped.
- **S-58** Warnings (never errors) are collected in `warnings`: an unreadable `meta` that mentions `nav` or `layout` (S-56), a skipped `nav` (S-57), and a readable `meta.layout` naming no file in `layouts/` when `layouts/` exists (D43), worded `[quiver] users.js: unknown layout "menuu" (layouts: default, menu)`.
- **S-59** `generateApp` output, byte for byte except specifiers (LF, trailing newline; identifiers numbered in output order):
  ```js
  // Generated by Quiver. Do not edit.
  import config from '<app.config.js>'
  import layout0 from '<layouts/default.js>'
  import layout1 from '<layouts/menu.js>'
  import middleware0 from '<middleware/01.auth.js>'
  import section0 from '<pages/admin/_middleware.js>'
  import loading from '<views/loading.js>'
  import error from '<views/error.js>'
  export default {
    routes: {
      '/': () => import('<pages/index.js>'),
    },
    notFound: () => import('<pages/not-found.js>'),
    layouts: { 'default': layout0, 'menu': layout1 },
    middleware: { global: [middleware0], sections: { '/admin': [section0] } },
    views: { loading, error },
    nav: [{ to: '/', label: 'Dashboard' }],
    config,
  }
  ```
  An absent part is emitted empty: no `app.config.js` → `config: {}` and no import; `notFound: undefined`; `layouts: {}`; `views: {}`; `nav: []`.
- **S-60** Vite plugin: `quiver({ dir?, srcDir? })` also resolves `quiver:app` to `\0quiver:app` and loads `generateApp(scanApp(...), absolute)`. `quiver:routes` is unchanged (S-10). Warnings go through the plugin context's `warn` (build and dev terminal). S-13 still holds.
- **S-61** Vite dev: adding or removing a file that changes `scanApp`'s file lists (a page, a `_middleware.js`, a file in `layouts/`, `middleware/` or `views/`, or `app.config.js`) invalidates both virtual modules and full-reloads. Editing a page re-scans, and if `generateApp`'s output changed (its `meta.nav` or `meta.layout`), invalidates `quiver:app` and full-reloads; otherwise normal HMR (S-11).
- **S-62** Bun plugin: `quiver({ dir?, srcDir? })` also resolves `quiver:app` (S-20), warnings to `console.warn`.
- **S-63** CLI: a new command `quiver app [--src <dir>] [--out <file>] [--watch]` (T18), defaults `--src src`, `--out src/app.gen.js`, writing `generateApp` with relative specifiers (S-30). It shares S-31…S-34: atomic, content-compared writes; exit `1` on scan errors; `2` on usage errors, including an `--out` inside `pages/`, `layouts/`, `middleware/` or `views/`; `--watch` watches `--src` recursively. Warnings go to stderr with exit `0`. `quiver routes` is unchanged.
- **S-64** `@go4cas/quiver/client` also declares `quiver:app` with a default export typed `AppManifest`.
- **S-65** Parity (S-40 extended): the fixture gains `layouts/`, `middleware/`, `views/`, `app.config.js`, a `_middleware.js` and `meta.nav` on two pages; the Vite plugin, the Bun plugin and `quiver app` produce identical `quiver:app` sources, compared with a committed snapshot. Each error rule S-51…S-54 has a broken fixture, and each warning in S-58 a test.
- **S-66** `scanApp`, `generateApp` and the literal reader live in `src/node/` and are not exported (§4.1).

### 12.4 Core: middleware and the `createApp(app, options)` form

```js
/**
 * @overload
 * @param {CreateAppOptions} options
 * @returns {App}
 */
/**
 * @overload
 * @param {AppManifest} app
 * @param {AppOptions} options
 * @returns {Promise<App>}
 */
export function createApp(appOrOptions, options)

/**
 * @typedef {Object} AppOptions
 * @property {Element | string} target
 * @property {string} [base]                   as InitRouterOptions.base
 * @property {Record<string, Layout>} [layouts] merged over app.layouts
 * @property {string} [defaultLayout]          default 'default'
 * @property {LoadingView} [loading]           wins over app.views.loading
 * @property {ErrorView} [error]               wins over app.views.error
 */
```

- **C-70** `InitRouterOptions` gains `middleware?: MiddlewareManifest`. `initRouter` validates it with C-12's other checks: every entry a function, every section key a valid pattern (M-21), each failure a `TypeError` naming the key or index. *Check:* unit test per failure.
- **C-71** Pipeline step 3 (§2) runs, in order: `beforeEach` guards, then `middleware.global`, then the sections that apply to the route `to` matches (M-21), outermost first. Each gets `{ from, to }` and has `beforeEach`'s outcomes, stale-epoch stop, error phase `'guard'`, redirect rules and cap (C-16, C-27), all classified by `decide()`. A path that matches no route (not-found) runs global middleware only. Matching for this step uses the same sorted routes as step 4 and loads nothing. *Check:* unit tests for order, a section `false` (rollback), a section redirect, not-found, and a throwing middleware (`onError` with `phase: 'guard'`); browser suite: a section redirect and a section cancel at `/` and `/sub/app/` in all three engines.
- **C-72** Middleware registered through `initRouter` is cleared by `destroy()` (C-49 step 3) and can't be added later. *Check:* unit test: after `destroy()` + re-init without middleware, the old guard doesn't run.
- **C-73** `createApp(app, options)` is chosen when called with two arguments; the one-argument call is the 3.1 form, unchanged (C-40…C-50). The two-argument form: (1) `provide(key, value)` for each own enumerable key of `app.config`; (2) `provide('nav', app.nav)` unless `app.config` has an own `nav` key; (3) `await initRouter({ routes, notFound, base, middleware })`; (4) the one-argument `createApp({ target, layouts: { ...app.layouts, ...options.layouts }, defaultLayout, loading: options.loading ?? app.views.loading, error: options.error ?? app.views.error })`; it resolves to that `App`. *Check:* unit tests for each step, including a config `nav` winning and an `options.layouts` entry winning.
- **C-74** The two-argument form rejects with the error `initRouter` or the mount would throw (C-10…C-14, C-41, C-42), after undoing its own `provide()` calls, so a caller can fix and retry without `destroy()`. `provide()`, `beforeEach()`, `afterEach()` and `onError()` calls made before it still count (startup order §1.2 steps 1–2). *Check:* unit test: a bad target rejects and a second call with a good target mounts.
- **C-75** The overloads type-check in both `jsconfig` setups and in `pack:types` (TS 5.9 and repo TypeScript, `skipLibCheck: false`): one argument returns `App`, two return `Promise<App>`. *Check:* `pack:types` consumer calls both.
- **C-76** The docs and the starter teach only the two-argument form. A "Manual setup" page documents `initRouter` + the one-argument form for apps that need their own order. *Check:* `docs.test.js` finds the page.
- **C-77** Core still renders no `class` (C-5) and imports nothing new (C-4).

---

## 13. Query and hash (3.3)

Status: accepted (PR #76, 2026-12-18; Q-C and Q-D as recommended); C-80…C-89 implemented with N280–N283, C-90 (starter) follows in its own PR. Source: the December 2026 review triage, F3, which Cas accepted on 2026-12-18: `useRoute().query()` and `hash()`, `go(path, { replace })`, and a navigation that only changes the query or hash keeps the page mounted. No new export: the public entry stays at 13 names (C-1). Rule IDs continue at `C-80`. Choices beyond the triage are T23–T28 in the table at the end of this section; Q-C and Q-D are open.

Until now a query-only `go('/posts?page=2')` runs the whole pipeline: the page's module is loaded again, the outlet shows the loading view, and the page is remounted with fresh state and its `onCleanup` callbacks run. That makes search boxes, tabs, filters and pagination in the URL lose focus, scroll and local state on every keystroke or click. Nothing in core lets a page read the query either, so apps parse `location.search` by hand and get no reactivity.

### 13.1 API

```js
/**
 * @returns {{
 *   path: () => string,
 *   params: () => Record<string, string>,
 *   query: () => URLSearchParams,          // new
 *   hash: () => string,                    // new
 *   status: () => RouteStatus,
 *   meta: () => PageMeta,
 * }}
 */
export function useRoute()

/**
 * @param {string} path   base-relative path, or an absolute URL; '?…' and '#…' are relative to the current path (Q-C)
 * @param {GoOptions} [options]
 * @returns {Promise<void>}
 */
export function go(path, options)

/**
 * @typedef {Object} GoOptions
 * @property {boolean} [replace]  replace the current history entry instead of pushing one (default false)
 */
```

`useRouter().go` is the same function, so it takes the options too. `GoOptions` is a new typedef in `types.js`, re-exported for `.d.ts` consumers like the others (§9); it is a type, not a runtime export.

- **C-80** `useRoute().query()` returns a **new** `URLSearchParams` built from the current route's search string on every call. Mutating it changes nothing (to change the query, navigate). Repeated keys keep their order (`getAll('tag')`), and decoding is the platform's (`+` is a space). Before `initRouter()` and after `destroy()` it is empty. *Check:* unit test: values, a repeated key, a mutation that doesn't leak into the next call, empty before init.
- **C-81** `useRoute().hash()` returns the current route's fragment as `URL.hash` gives it: with the leading `#`, percent-encoded as in the URL, `''` when there is none (T24). *Check:* unit test.
- **C-82** Both getters are reactive like `path()` (C-60): read inside a `() =>` slot or a `watch()`, they update after a navigation commits a new query or hash. They read two new private fields of the router state, `search` (`URL.search`, with `?`, or `''`) and `hash`, set together with `path` in step 5 (§2) and in step 6, so a page never sees a new query with an old path. *Check:* unit test with `watch()`; the outlet test in C-84 asserts the page body itself isn't re-run.
- **C-83** `go(path, { replace: true })` calls `navigation.navigate(url, { history: 'replace', info })`; without it, or with `replace: false`, `history` is `'auto'`, as today. Everything else about `go()` is unchanged (C-30, C-31). An `options` that isn't an object or `undefined` throws `TypeError('go(): options must be an object.')`. *Check:* unit test: entries count after a replace and after a push; the browser suite repeats it in all three engines.

### 13.2 Same-page navigations

A navigation is **same-page** when, after its guards have run (and any redirect has been followed), its destination path `to` equals the settled route's path, the settled route's status is `'ready'` or `'not-found'`, and it isn't a `retry()`. Only the query or the hash differ, or nothing does (a link to the current URL).

- **C-84** A same-page navigation runs step 3 (guards and middleware, with `from === to`, C-71) and skips step 4: it loads no module, doesn't set `'loading'`, keeps `page`, `params`, `meta` and `layout`, and doesn't touch the outlet, so the page and layout stay mounted with their state, and no `onCleanup` callback runs. Step 5 writes only `search` and `hash`, records the settled route (the new entry), and step 8 fires `afterEach({ from, to, status })` once, with the unchanged status. *Check:* unit tests: a page function and its `onCleanup` spy are called once across `go('/posts?page=2')`; `afterEach` fires once with `from === to`; the loading view never appears.
- **C-85** A same-page navigation keeps the page's metadata: `useMeta` watchers aren't stopped and the host title isn't put back (an exception to C-62's "every committed navigation"). A page whose title depends on the query uses a function title that reads `query()`. *Check:* unit test: a function title that reads `query()` updates; a static `useMeta` title survives.
- **C-86** Guard outcomes on a same-page navigation are the usual ones: `false` rolls back to the previous query and hash (step 3, N126, N201); a redirect to another page leaves it and runs that page's pipeline; an error commits the error view (step 6). *Check:* unit tests for each; browser suite: a cancelled query change keeps the old query in all three engines.
- **C-87** A same-page navigation that supersedes a load still in flight for another page (the user clicked away, then changed the query before it loaded) first puts back the settled route's state and metadata, as a rollback does (N126), then commits its query and hash. *Check:* unit test with a slow loader.
- **C-88** Focus and scroll (T25). A navigation whose destination path equals the settled path when its `navigate` event fires is intercepted with `focusReset: 'manual'` and `scroll: 'manual'`, so typing in a search box that calls `go('?q=…', { replace: true })` keeps focus and the scroll position. If it stays same-page, the router calls `event.scroll()` only when the new URL has a hash; if a guard sends it to another page instead, it calls `event.scroll()` after rendering that page. For a same-page traversal (Back/Forward) the router puts back the scroll position it saved when that entry was left, since Firefox restores none for a same-document traversal (N283); with nothing saved, it calls `event.scroll()`. Every other navigation keeps the Navigation API defaults, as today. *Check:* browser suite in all three engines: focus stays in an input across a replace, a `?tab=b#details` change scrolls to `#details`, Back restores the scroll position.
- **C-89** A fragment change the browser handles itself (a `#top` link, `location.hash = …`, §2 step 1) also updates `hash()` once it commits, through the same entry-change listener that follows it for cancels (N201). No guard runs for it, as today. *Check:* unit test with the jsdom fake; browser suite.
- **C-28 (amended)** "query-only changes re-run the pipeline (2.x behaviour)" becomes: query- and hash-only changes run the guards and keep the page mounted (C-84). The rest of C-28 stands. `retry()` still remounts (C-46).

Guards still receive paths only (`{ from, to }`, C-32): a guard that needs the query reads it after the navigation, or the page redirects. Adding the destination URL to the guard context is left for later (T27).

### 13.3 Starter, docs, release

- **C-90** The starter gets a search page, `src/pages/search.js` (`meta.nav: { label: 'Search' }`), that filters the demo users by `?q=`: the input's value comes from `query().get('q')`, and typing calls `go('?q=…', { replace: true })` through arrow-use's `useDebounce` (arrow-use 0.2.0, released first). Its e2e test checks that the input keeps focus while typing, that the URL and the list follow, that a reload restores the filter, and that Back goes to the page before search, not to each keystroke. The visual suite gets its screenshots. *Check:* e2e and visual tests, both projects (`root`, `subpath`).
- **C-91** Docs, in the same PR as the code (Cas's standing rule, 2026-12-18: every change updates all the docs it touches): the routing guide gets a "Query and hash" section (reading, linking with `url()`, `go(…, { replace })`, same-page navigations and what they keep, a debounced search); the guards guide notes that guards see paths only and run on query changes; `docs/api/` documents `query()`, `hash()`, `GoOptions`; the docs landing page, the root `README.md` and `packages/quiver/README.md` mention query state where they list what the router does; AGENTS.md (repo and package), `llms.txt` and the CHANGELOG list the new getters and the option; the starter's `README`/home page link the search page. *Check:* `docs.test.js` (headings), `docs:build`, a grep in review for every page that lists `useRoute()`'s getters.
- **C-92** 3.3.0 is a minor release: no rule above changes behaviour an app could rely on, except that a query-only navigation no longer remounts the page (C-28 amended), which is the point of the feature and goes in the CHANGELOG under "Changed". The core size budget added in 3.2.2 still holds. *Check:* the 3.2.2 size test.

Order: this section (spec PR) → the 3.2.2 fix for F1 (C-16, C-27, N250; already on `main`) comes first, since both touch `decide()`. Under it a guard that returns the same path with a different query is a redirect, so its target is a same-page navigation (C-84) and keeps the page → arrow-use 0.2.0 (`useDebounce`) → the core PR (C-80…C-89) → the starter and docs PR (C-90, C-91) → release.

### 13.4 Choices beyond the triage

| # | Choice | Why |
|---|---|---|
| T23 | `query()` returns a fresh `URLSearchParams`, not a `Record<string, string>` or a reactive object | the platform type handles repeated keys and encoding; a fresh copy can't be mutated into a state the URL doesn't have |
| T24 | `hash()` includes the `#`, like `URL.hash` and `location.hash` (Nuxt's `route.hash` does too) | one rule to remember; `''` still means none |
| T25 | Same-page navigations keep focus and scroll by default (C-88) | the Navigation API's defaults reset focus to `<body>` and scroll to the top after every intercepted navigation, which breaks a search box; the decision is made from the path before guards, because the `intercept()` options are fixed then |
| T26 | "Same-page" is decided by path and status, not by the route pattern: `/users/1` → `/users/2` still remounts | a new param is a new page with new data; keeping it mounted would make every `[id].js` page watch its params |
| T27 | Guards keep `{ from, to }` as paths | a wider guard context is a public API change with no use case yet |
| T28 | No `replace()` method on `useRouter()` | one option on `go()` covers it and keeps the surface as it is |

### 13.5 Open questions

- **Q-C (relative query paths).** Should `go('?page=2')` and `go('#details')` resolve against the current path, the way `<a href="?page=2">` already does in the browser? Today `go()` passes every path through `url()`, which treats `'?page=2'` as relative to the base, so it lands on the home page. Recommendation: yes, in `go()` only; `url()` keeps its rules (C-21), since an `href` of `?page=2` already works without it.
- **Q-D (hash-only `go()`).** A `go('#details')` is a fragment navigation, which the router leaves to the browser (§2 step 1): no guards run and `go()` resolves when the browser has scrolled. Recommendation: keep that, so `go('#x')` and a `#x` link behave the same; C-89 keeps `hash()` up to date.
