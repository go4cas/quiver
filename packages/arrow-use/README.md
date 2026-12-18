# arrow-use

Composables for [Arrow.js](https://arrow-js.com): small functions that wrap a browser API in reactive getters and a `stop()` that releases them, called for you when the owning `component()` unmounts (with one Arrow limitation, see "Cleanup and nested components" below). They need only `@arrow-js/core`, so they work in any Arrow app, with or without [Quiver](https://github.com/go4cas/quiver). Docs: <https://go4cas.github.io/quiver/arrow-use/>.

```js
import { html, component } from '@arrow-js/core'
import { useFetch, useStorage, useMediaQuery, useEventListener } from 'arrow-use'

const Posts = component(() => {
  const posts = useFetch('/api/posts')
  const dense = useStorage('dense', false)
  const dark = useMediaQuery('(prefers-color-scheme: dark)')
  useEventListener(() => window, 'keydown', (e) => {
    if (/** @type {KeyboardEvent} */ (e).key === 'r') posts.refetch()
  })

  return html`
    <p>${() => (posts.loading() ? 'Loading…' : posts.error() ?? '')}</p>
    <ul data-dense="${() => dense.value()}" data-dark="${() => dark.matches()}">
      ${() => (posts.data() ?? []).map((p) => html`<li>${p.title}</li>`.key(p.id))}
    </ul>
    <button @click="${() => dense.set(!dense.value())}">Toggle density</button>
  `
})
```

## Composables

| Composable | Returns | Without a browser |
|---|---|---|
| `useFetch(url, { immediate = true, transform, ...fetchOptions })` | `data()`, `loading()`, `error()`, `status()`, `refetch()`, `reset()`, `stop()`, `supported()` | no request; `data()` is `null`, `loading()` is `false` |
| `useStorage(key, initial, { storage = 'local', serializer = JSON })` | `value()`, `set(value)`, `remove()`, `stop()`, `supported()` | `value()` is `initial`; `set()` keeps the value in memory |
| `useMediaQuery(query)` | `matches()`, `stop()`, `supported()` | `matches()` is `false` |
| `useEventListener(target, type, handler, options = {})` | `stop()` | no listener; `stop()` does nothing |
| `useDebounce(source, { delay = 300 })` | `value()`, `flush()`, `stop()` | works the same (needs only `setTimeout`) |
| `useAsyncState(task, initial, { immediate = true })` | `data()`, `loading()`, `error()`, `execute()`, `reset()`, `stop()` | works the same; the task decides what it uses |

- **`useFetch`** fetches JSON. `refetch()` aborts the request in flight, and a superseded response never writes its result. A `signal` in the options can abort it too. Errors become `error()` messages (`'HTTP 404'`, `'Failed to fetch'`), never exceptions, whatever was thrown; an abort (including your own `signal`) is not an error. `transform` is synchronous. Any runtime with a global `fetch` (Node, Bun, Deno) makes real requests. `reset()` aborts and clears every value; `stop()` aborts and makes later `refetch()` calls do nothing. `url` may be a function, read inside Arrow's `watch`: when a `reactive()` value it reads changes and it returns a different URL, the request in flight is aborted and the new URL fetched; while it returns `null`, `undefined` or `''`, nothing is requested.
- **`useStorage`** keeps a value in `localStorage` (or `sessionStorage` with `storage: 'session'`) as JSON, or with your own `serializer: { read, write }`. It follows writes from other tabs through the `storage` event (for `sessionStorage`, only other frames of the same tab). Creating it only reads. When storage is missing or a read or write throws (private mode, blocked storage, a full quota), that operation falls back to memory, so a stored value still loads when only writes fail. It doesn't write `initial`, and two `useStorage` calls for one key in the same tab don't sync with each other.
- **`useMediaQuery`** tracks a CSS media query, such as `'(min-width: 40rem)'`.
- **`useEventListener`** adds a listener and removes it on `stop()` or unmount. `target` is an element, `window`, any `EventTarget`, or a function returning one. A function is called once, at call time, so `() => window` is safe outside a browser.
- **`useDebounce`** gives a debounced copy of a reactive value: `value()` follows `source()` once it has stayed the same for `delay` ms; each change restarts the wait. `flush()` applies a pending change now. Feed it to a `useFetch` URL function for search as you type:

  ```js
  const search = reactive({ term: '' })
  const term = useDebounce(() => search.term, { delay: 250 })
  const results = useFetch(() => (term.value() ? `/api/search?q=${encodeURIComponent(term.value())}` : null))
  ```
- **`useAsyncState`** runs any async `task(signal)` with `useFetch`'s rules: `execute()` aborts the previous run's signal, a superseded run never writes, failures become `error()` messages and `execute()` never rejects. `data()` is `initial` until a run succeeds and after `reset()`.
- **`supported()`** on `useFetch`, `useStorage` and `useMediaQuery` says whether the browser API they wrap exists (for `useStorage`: the storage area could be opened), so a fallback value can be told apart from a real one.

Types: each composable's options and return shapes are exported as types too, e.g. `/** @type {import('arrow-use').UseFetchReturn} */`.

## Conventions

Every composable here follows the same rules, and so should one you add:

1. **Arrow only.** `@arrow-js/core` is the only peer dependency, and only its public exports are used. No Quiver imports: anything that needs a router belongs in the app or in Quiver.
2. **Getters, not values.** The return value is a plain object of functions. State is read with getters (`data()`, `value()`), so `${() => posts.data()}` stays reactive. No `reactive()` object is exposed, and getters return plain values, not reactive proxies.
3. **Always `stop()`.** Every composable returns `stop()`, which releases its listeners and requests. Calling it twice is fine, and the getters keep their last values afterwards (a request in flight is aborted, so `useFetch().loading()` becomes `false`).
4. **Inside or outside a component.** Called inside `component()`, cleanup runs when the component unmounts. Called in a Quiver 3.1+ page or layout function, cleanup runs when the page is left. Called anywhere else (module scope, a plain function, a test), nothing throws, and you call `stop()` yourself.
5. **Nothing at import.** Importing the package runs no code. Browser APIs are checked when the composable is called, so the package can be imported on a server or in tests.
6. **Options last.** `useX(required…, options = {})`, every option optional with a default.
7. **One file per composable.** `src/useX.js` exports `useX`; `src/index.js` re-exports them, plus their typedefs.
8. **Plain ESM and JSDoc.** No build step. The published files are the source, and `.d.ts` files are generated from the JSDoc when the package is packed.
9. **Functions as inputs.** An input that can change may be a function, read inside Arrow's `watch`, so the composable follows the `reactive()` values it reads. `stop()` stops the watching too.
10. **`supported()` where it matters.** A composable whose browser API may be missing returns `supported()`.

### Cleanup and nested components

Arrow runs a component's `onCleanup` only when that component is itself what a slot drops, as in `${() => (show ? Panel() : html``)}`. A component rendered inside another template isn't cleaned up when its parent goes away (Arrow 1.0.6). If a composable there holds something that must be released, call `stop()` yourself. In a Quiver 3.1+ app, composables called in a page or layout function are cleaned up when the page is left, inside a layout too.

## Example

[`example/`](example/) is a vanilla Arrow app (no bundler, no Quiver) that uses every composable through an import map, including a debounced search. Run it from this folder with `bun example/serve.js` (a local server on `127.0.0.1` that serves only the example and the files its import map needs), then open <http://127.0.0.1:3000/>. `bun run test:e2e` runs its Playwright smoke test.

With no bundler, map both packages to their files, so `arrow-use` and your app share one copy of Arrow:

```html
<script type="importmap">
  {
    "imports": {
      "@arrow-js/core": "https://cdn.jsdelivr.net/npm/@arrow-js/core@1/dist/index.mjs",
      "arrow-use": "https://cdn.jsdelivr.net/npm/arrow-use@0.2/src/index.js"
    }
  }
</script>
```

MIT licensed.
