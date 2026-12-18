# arrow-use

Composables for [Arrow.js](https://arrow-js.com): small functions that wrap a browser API in reactive getters and a `stop()` that releases them, called for you when the owning `component()` unmounts (with one Arrow limitation, see "Cleanup and nested components" below). They need only `@arrow-js/core`, so they work in any Arrow app, with or without Quiver's router.

```bash
bun add arrow-use @arrow-js/core
```

```js
import { component, html } from '@arrow-js/core'
import { useFetch, useStorage, useMediaQuery, useEventListener } from 'arrow-use'

export const Posts = component(() => {
  const posts = useFetch('/api/posts')
  const dense = useStorage('dense', false)
  const wide = useMediaQuery('(min-width: 60rem)')
  useEventListener(() => window, 'keydown', (e) => {
    if (/** @type {KeyboardEvent} */ (e).key === 'r') posts.refetch()
  })

  return html`
    <ul data-dense="${() => dense.value()}" data-wide="${() => wide.matches()}">
      ${() => (posts.data() ?? []).map((p) => html`<li>${p.title}</li>`.key(p.id))}
    </ul>
    <button @click="${() => dense.set(!dense.value())}">Toggle density</button>
  `
})
```

| Composable | For | Returns |
|---|---|---|
| [`useFetch`](./useFetch) | JSON from an API, with loading and error state | `data()`, `loading()`, `error()`, `status()`, `refetch()`, `reset()`, `stop()` |
| [`useStorage`](./useStorage) | a value persisted in `localStorage`/`sessionStorage`, synced across tabs | `value()`, `set()`, `remove()`, `stop()` |
| [`useMediaQuery`](./useMediaQuery) | a CSS media query as a reactive boolean | `matches()`, `stop()` |
| [`useEventListener`](./useEventListener) | an event listener that removes itself | `stop()` |
| [`useDebounce`](./useDebounce) | a value that follows another once it stops changing (search as you type) | `value()`, `flush()`, `stop()` |
| [`useAsyncState`](./useAsyncState) | any async task, with the same abort and stale-result rules as `useFetch` | `data()`, `loading()`, `error()`, `execute()`, `reset()`, `stop()` |

`useFetch`, `useStorage` and `useMediaQuery` also return `supported()`, which says whether the browser API they wrap exists. `useDebounce`, `useAsyncState`, `supported()` and a function as `useFetch`'s URL are new in 0.2.0.

## Without a bundler

Map both packages to their files in an import map, so `arrow-use` and your app share one copy of Arrow:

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

The package's [example](/examples#arrow-use) is a vanilla Arrow app set up this way.

## Conventions

Every composable here follows these rules, and so should one you write:

1. **Arrow only.** `@arrow-js/core` is the only peer dependency, and only its public exports are used. No Quiver imports.
2. **Getters, not values.** The return value is a plain object of functions. Read state with getters (`data()`, `value()`), so `${() => posts.data()}` stays reactive. Getters return plain values, never `reactive()` proxies.
3. **Always `stop()`.** Every composable returns `stop()`, which releases its listeners and requests. Calling it twice is fine, and the getters keep their last values (a request in flight is aborted, so `loading()` becomes `false`).
4. **Inside or outside a component.** Inside `component()`, cleanup runs when the component unmounts. In a Quiver 3.1+ page or layout function, cleanup runs when the page is left. Anywhere else (module scope, a plain function, a test), nothing throws, and you call `stop()` yourself.
5. **Nothing at import.** Importing the package runs no code; browser APIs are checked when a composable is called, so it imports fine on a server or in tests.
6. **Options last.** `useX(required…, options = {})`, every option optional with a default.
7. **One file per composable.** `src/useX.js` exports `useX`; `src/index.js` re-exports them and their types.
8. **Plain ESM and JSDoc.** No build step: the published files are the source, and `.d.ts` files are generated when the package is packed.
9. **Functions as inputs.** Where an input can change, it may be a function, read inside Arrow's `watch`: the composable follows the `reactive()` values it reads (`useFetch(() => url)`, `useDebounce(() => term)`). Stopping stops the watching too.
10. **`supported()` where it matters.** A composable that wraps a browser API which may be missing returns `supported()`, so a fallback value (`matches()` is `false`) can be told apart from a real one.

### Cleanup and nested components

Arrow 1.0.6 runs a component's `onCleanup` only when that component is itself what a slot drops, as in `${() => (show ? Panel() : html``)}`. A component inside another template isn't cleaned up when its parent goes away. If a composable there holds something that must be released, call `stop()` yourself. In a Quiver 3.1+ app, composables called in a page or layout function are cleaned up when the page is left, inside a layout too ([page cleanup](/guide/troubleshooting#cleanup-never-runs)).

### One `useStorage` per key

Two `useStorage` instances for one key in the same tab don't see each other's writes: the `storage` event only fires in other tabs. For shared state, create one instance in a module and import it ([State](/guide/state#persisted-state)).
