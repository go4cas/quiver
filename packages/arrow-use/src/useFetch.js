import { reactive, onCleanup, watch } from '@arrow-js/core'
import { errorMessage } from './errorMessage.js'

/**
 * @typedef {{ immediate?: boolean, transform?: (raw: any) => any } & RequestInit} UseFetchOptions
 *   `immediate` (default `true`) starts the request at once; `transform` (default none)
 *   synchronously maps the parsed JSON before it reaches `data()` (a returned promise is
 *   stored as is, not awaited). Everything else is passed to `fetch`.
 */

/**
 * @typedef {string | (() => string | null | undefined)} FetchUrl
 *   the URL, or a function returning it (TECH-SPEC U-12). A function is read inside an
 *   Arrow `watch`, so when a `reactive()` value it reads changes and it returns a
 *   different URL, the request in flight is aborted and the new URL is fetched.
 *   While it returns `null`, `undefined` or `''`, nothing is requested.
 */

/**
 * @typedef {object} UseFetchReturn
 * @property {() => any} data  parsed (and transformed) JSON of the last successful response, else `null`
 * @property {() => boolean} loading  `true` while the current request is in flight
 * @property {() => string | null} error  message of the last failure (`'HTTP 404'`, a network error), else `null`
 * @property {() => number | null} status  HTTP status of the last response, else `null`
 * @property {() => Promise<void>} refetch  starts a new request, aborting the one in flight; does nothing after `stop()`
 * @property {() => void} reset  aborts the request in flight and clears every value
 * @property {() => void} stop  aborts the request in flight, stops following a URL function and ignores later `refetch()` calls; idempotent
 * @property {() => boolean} supported  whether a global `fetch` exists, so requests can be made (TECH-SPEC U-13)
 */

/**
 * Reactive JSON fetching. `refetch()` aborts the previous in-flight request, and a
 * superseded request never writes its result. Inside a `component()`, the request
 * is aborted when the component unmounts.
 *
 * Any failure, whatever was thrown, ends up in `error()`; `refetch()` never rejects.
 * An abort, by this composable or by a caller's `signal`, is not an error.
 *
 * Requests use the global `fetch`, so runtimes that have one (Node 18+, Bun, Deno)
 * make real requests too. Without a global `fetch`, nothing is requested and the
 * getters keep their initial values.
 *
 * Pass a function as `url` to follow reactive state: `useFetch(() => '/api/search?q=' + s.q)`
 * fetches again whenever the URL it returns changes, aborting the request in
 * flight. A URL function that throws records the error, like a failed request.
 *
 * @param {FetchUrl} url
 * @param {UseFetchOptions} [options]
 * @returns {UseFetchReturn}
 */
export function useFetch(url, options = {}) {
  const { immediate = true, transform, ...fetchOptions } = options

  // Only primitives live in reactive state; the data itself is kept raw, so
  // data() returns the parsed value, not a reactive proxy of it (TECH-SPEC U-6).
  const state = reactive(
    /** @type {{ loading: boolean, error: string | null, status: number | null, version: number }} */
    ({ loading: false, error: null, status: null, version: 0 }),
  )
  /** @type {any} */
  let data = null
  /** @type {AbortController | null} */
  let controller = null
  let stopped = false
  /** @type {string | null} */
  let currentUrl = null
  /** @type {(() => void) | null} */
  let unwatch = null

  /** @param {any} value */
  function setData(value) {
    data = value
    state.version++
  }

  async function execute() {
    if (stopped || typeof fetch !== 'function' || currentUrl === null) return
    const href = currentUrl
    if (controller) controller.abort()
    const own = new AbortController()
    controller = own

    state.loading = true
    state.error = null

    /** @type {AbortSignal} */
    let signal = own.signal
    try {
      // Combine with a caller-supplied signal so both can abort the request.
      if (fetchOptions.signal) signal = AbortSignal.any([own.signal, fetchOptions.signal])
      const res = await fetch(href, { ...fetchOptions, signal })
      if (controller !== own) return // superseded by a newer refetch, a reset or stop
      state.status = res.status
      if (!res.ok) throw new Error(`HTTP ${res.status}`)
      const raw = await res.json()
      if (controller !== own) return // superseded while parsing
      const value = transform ? transform(raw) : raw
      if (controller !== own) return // the transform reset, stopped or refetched
      setData(value)
    } catch (err) {
      // Cancellation is read from the signal, not from the shape of the thrown
      // value: a caller may abort with any reason (N131).
      if (controller === own && !signal.aborted) state.error = errorMessage(err, 'Request failed')
    } finally {
      // Only the current request may touch loading: a stale aborted request
      // must not clear it while a newer one is still in flight.
      if (controller === own) state.loading = false
    }
  }

  function abort() {
    if (controller) {
      controller.abort()
      controller = null
    }
    state.loading = false
  }

  function reset() {
    abort()
    setData(null)
    state.error = null
    state.status = null
  }

  function stop() {
    stopped = true
    unwatch?.()
    unwatch = null
    abort()
  }

  /**
   * A new URL from the URL function: fetch it, unless it is the same URL.
   * @param {{ url: string | null } | { error: unknown }} next
   * @param {boolean} first  the read at call time, which `immediate` governs
   */
  function follow(next, first) {
    if (stopped) return
    if ('error' in next) {
      abort()
      currentUrl = null
      state.error = errorMessage(next.error, 'URL function failed')
      return
    }
    if (!first && next.url === currentUrl) return
    currentUrl = next.url
    if (currentUrl === null) abort()
    else if (!first || immediate) execute()
  }

  if (typeof url === 'function') {
    // The function runs inside watch(), which tracks the reactive values it
    // reads; follow() runs after it, untracked. Arrow calls the second
    // function again on every write to those values, so follow() compares.
    let first = true
    const [, stopWatch] = watch(() => readUrl(url), (next) => {
      follow(next, first)
      first = false
    })
    unwatch = stopWatch
  } else {
    currentUrl = url
    if (immediate) execute()
  }

  // onCleanup throws outside a component (U-5).
  try { onCleanup(stop) } catch {}

  return {
    data: () => (state.version, data),
    loading: () => state.loading,
    error: () => state.error,
    status: () => state.status,
    refetch: execute,
    reset,
    stop,
    supported: () => typeof fetch === 'function',
  }
}

/**
 * Calls a URL function, turning `null`, `undefined` and `''` into "no URL" and
 * a throw into a value, so the watcher never throws into Arrow.
 * @param {() => string | null | undefined} fn
 * @returns {{ url: string | null } | { error: unknown }}
 */
function readUrl(fn) {
  try {
    return { url: fn() || null }
  } catch (error) {
    return { error }
  }
}
