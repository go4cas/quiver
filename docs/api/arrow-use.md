# arrow-use

```js
import { useFetch, useStorage, useMediaQuery, useEventListener, useDebounce, useAsyncState } from 'arrow-use'
```

Six composables for any Arrow.js app. One entry, no subpaths; `sideEffects: false` lets a bundler drop the ones you don't import. Each has its own page with examples: [`useFetch`](/arrow-use/useFetch), [`useStorage`](/arrow-use/useStorage), [`useMediaQuery`](/arrow-use/useMediaQuery), [`useEventListener`](/arrow-use/useEventListener), [`useDebounce`](/arrow-use/useDebounce), [`useAsyncState`](/arrow-use/useAsyncState). The conventions they share are in the [overview](/arrow-use/).

## useFetch

```ts
useFetch(url: FetchUrl, options?: UseFetchOptions): UseFetchReturn
// FetchUrl = string | (() => string | null | undefined)
// UseFetchOptions = { immediate?: boolean, transform?: (raw: any) => any } & RequestInit
// UseFetchReturn = { data(): any, loading(): boolean, error(): string | null, status(): number | null,
//                    refetch(): Promise<void>, reset(): void, stop(): void, supported(): boolean }
```

Fetches JSON into reactive getters. `immediate` defaults to `true`; `transform` maps the parsed JSON; other options go to `fetch`. A function as `url` refetches, aborting the request in flight, whenever the URL it returns changes; `null` requests nothing (0.2.0). [Details](/arrow-use/useFetch).

## useStorage

```ts
useStorage<T>(key: string, initial: T, options?: UseStorageOptions<T>): UseStorageReturn<T>
// UseStorageOptions<T> = { storage?: 'local' | 'session', serializer?: Serializer<T> }
// Serializer<T> = { read(raw: string): T, write(value: T): string }
// UseStorageReturn<T> = { value(): T, set(value: T): void, remove(): void, stop(): void, supported(): boolean }
```

A value in `localStorage` or `sessionStorage`, synced across tabs, with a memory fallback. [Details](/arrow-use/useStorage).

## useMediaQuery

```ts
useMediaQuery(query: string): UseMediaQueryReturn
// UseMediaQueryReturn = { matches(): boolean, stop(): void, supported(): boolean }
```

Whether a media query matches, kept up to date. [Details](/arrow-use/useMediaQuery).

## useEventListener

```ts
useEventListener(target: ListenerTarget, type: string, handler: (event: Event) => void,
                 options?: AddEventListenerOptions): UseEventListenerReturn
// ListenerTarget = EventTarget | (() => EventTarget | null | undefined) | null | undefined
// UseEventListenerReturn = { stop(): void }
```

An event listener removed on `stop()` or unmount. [Details](/arrow-use/useEventListener).

## useDebounce

```ts
useDebounce<T>(source: () => T, options?: UseDebounceOptions): UseDebounceReturn<T>
// UseDebounceOptions = { delay?: number }   // default 300 (ms)
// UseDebounceReturn<T> = { value(): T, flush(): void, stop(): void }
```

A debounced copy of a reactive value: `value()` follows `source()` once it has been still for `delay` ms. New in 0.2.0. [Details](/arrow-use/useDebounce).

## useAsyncState

```ts
useAsyncState<T>(task: (signal: AbortSignal) => T | Promise<T>, initial: T,
                 options?: UseAsyncStateOptions): UseAsyncStateReturn<T>
// UseAsyncStateOptions = { immediate?: boolean }   // default true
// UseAsyncStateReturn<T> = { data(): T, loading(): boolean, error(): string | null,
//                            execute(): Promise<void>, reset(): void, stop(): void }
```

Any async task as reactive state, with `useFetch`'s abort and stale-result rules. New in 0.2.0. [Details](/arrow-use/useAsyncState).

## Types

`FetchUrl`, `UseFetchOptions`, `UseFetchReturn`, `Serializer<T>`, `UseStorageOptions<T>`, `UseStorageReturn<T>`, `UseMediaQueryReturn`, `ListenerTarget`, `UseEventListenerReturn`, `UseDebounceOptions`, `UseDebounceReturn<T>`, `UseAsyncStateOptions` and `UseAsyncStateReturn<T>` are exported as types:

```js
/** @type {import('arrow-use').UseStorageReturn<'light' | 'dark'>} */
```

## Without a browser

| Composable | Behaviour with no `fetch`, storage, `matchMedia` or `window` |
|---|---|
| `useFetch` | no request; `data()` is `null`, `loading()` is `false`, `supported()` is `false` |
| `useStorage` | `value()` is `initial`; `set()` keeps the value in memory; `supported()` is `false` |
| `useMediaQuery` | `matches()` is `false`, `supported()` is `false` |
| `useEventListener` | no listener; `stop()` does nothing |
| `useDebounce` | works as in a browser (it needs only `setTimeout`) |
| `useAsyncState` | works as in a browser; the task decides what it uses |
