# useDebounce

A debounced copy of a reactive value: it follows the value once it has stopped changing for a while. Use it to wait until someone stops typing before you search. New in `arrow-use` 0.2.0.

```js
import { useDebounce } from 'arrow-use'
```

```ts
useDebounce<T>(source: () => T, options?: UseDebounceOptions): UseDebounceReturn<T>
```

## Example

A search box that requests once typing pauses. The [`useFetch`](./useFetch#a-url-that-changes) URL is a function of the debounced term, so each new term fetches again and aborts the request it replaces:

```js
import { component, html, reactive } from '@arrow-js/core'
import { useDebounce, useFetch } from 'arrow-use'

export const Search = component(() => {
  const search = reactive({ term: '' })
  const term = useDebounce(() => search.term.trim(), { delay: 250 })
  const results = useFetch(() => (term.value() ? `/api/search?q=${encodeURIComponent(term.value())}` : null))

  return html`
    <input type="search" aria-label="Search"
      @input="${(e) => { search.term = e.target.value }}"
      @keydown="${(e) => { if (e.key === 'Enter') term.flush() }}" />
    ${() => (results.loading() ? html`<p>Searching…</p>` : html``)}
    <ul>${() => (results.data() ?? []).map((r) => html`<li>${r.title}</li>`.key(r.id))}</ul>
  `
})
```

## Options

| Option | Type | Default | |
|---|---|---|---|
| `delay` | `number` | `300` | milliseconds `source()` must stay the same before `value()` follows |

## Returns

| Member | Type | |
|---|---|---|
| `value()` | `T` | the source's value once it has been still for `delay` ms; starts as `source()` |
| `flush()` | `() => void` | applies a pending change now, for an Enter key or a submit button |
| `stop()` | `() => void` | drops a pending change and stops following `source`; `value()` keeps its last value; idempotent |

## Behaviour

- **`source` is a function.** It runs inside Arrow's `watch`, so it follows any `reactive()` value it reads: `() => search.term`, `() => route.params().id`. Each change restarts the wait; only the last value lands.
- **No change, no update.** A pending change that ends where it started (typing a letter and deleting it) leaves `value()` as it was, so nothing that reads it re-renders or refetches.
- **`value()` is the value itself**, not a reactive proxy of it.
- **Cleanup.** Inside a `component()` that a slot drops, the timer is cleared and watching stops on unmount; in a Quiver 3.1+ page or layout function, when the page is left. Elsewhere, call `stop()`.
- **Outside the browser.** It needs only `setTimeout`, so it works on a server and in tests.
