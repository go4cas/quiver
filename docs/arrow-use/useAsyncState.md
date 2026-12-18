# useAsyncState

Reactive state for any async work: the result, whether it's running, the error. It gives a task the guarantees [`useFetch`](./useFetch) gives a request, so use it for work that isn't one JSON request: an IndexedDB read, several requests combined, a worker, a file. New in `arrow-use` 0.2.0.

```js
import { useAsyncState } from 'arrow-use'
```

```ts
useAsyncState<T>(task: (signal: AbortSignal) => T | Promise<T>, initial: T,
                 options?: UseAsyncStateOptions): UseAsyncStateReturn<T>
```

## Example

```js
import { component, html } from '@arrow-js/core'
import { useAsyncState } from 'arrow-use'

export const Dashboard = component(() => {
  const stats = useAsyncState(async (signal) => {
    const [users, posts] = await Promise.all([
      fetch('/api/users', { signal }).then((r) => r.json()),
      fetch('/api/posts', { signal }).then((r) => r.json()),
    ])
    return { users: users.length, posts: posts.length }
  }, { users: 0, posts: 0 })

  return html`
    ${() => (stats.error() ? html`<p role="alert">${stats.error()}</p>` : html``)}
    <p>${() => stats.data().users} users, ${() => stats.data().posts} posts</p>
    <button aria-disabled="${() => String(stats.loading())}" @click="${() => stats.execute()}">Refresh</button>
  `
})
```

Work on demand, such as saving, with `immediate: false`:

```js
const save = useAsyncState((signal) => db.put('drafts', draft, { signal }), null, { immediate: false })
await save.execute()
if (save.error()) toast.error(save.error())
```

## Options

| Option | Type | Default | |
|---|---|---|---|
| `immediate` | `boolean` | `true` | run the task when `useAsyncState` is called |

## Returns

| Member | Type | |
|---|---|---|
| `data()` | `T` | what the last successful run returned; `initial` before that and after `reset()` |
| `loading()` | `boolean` | `true` while the current run is in progress |
| `error()` | `string \| null` | message of the last failure; `null` once a run succeeds |
| `execute()` | `() => Promise<void>` | starts a new run, aborting the signal of the one in progress; resolves when it settles; never rejects; does nothing after `stop()` |
| `reset()` | `() => void` | aborts the run in progress, sets `data()` back to `initial`, clears `error()` and `loading()` |
| `stop()` | `() => void` | aborts the run in progress (`loading()` becomes `false`) and ignores later `execute()` calls; idempotent |

## Behaviour

- **The task gets an `AbortSignal`.** Pass it on to `fetch` or check `signal.aborted`, so a superseded run stops its work early. A run is aborted by a newer `execute()`, `reset()`, `stop()` or unmounting.
- **Superseded runs never write.** Only the newest run sets `data`, `error` and `loading`, even if an older one settles later or ignores its signal.
- **Errors are values, not exceptions.** `execute()` never rejects; check `error()`. A thrown `Error` gives its message, a thrown string itself, and `null`, `undefined` or an object without a message gives `'Task failed'`. A failed run keeps the previous `data()`.
- **`data()` is the value itself**, not a reactive proxy: templates re-render when a run finishes, but mutating the object yourself doesn't re-render.
- **Cleanup.** Inside a `component()` that a slot drops, the run in progress is aborted on unmount; in a Quiver 3.1+ page or layout function, when the page is left. Elsewhere, call `stop()`.
- **Outside the browser.** Nothing here needs a browser; the task decides what it uses.
