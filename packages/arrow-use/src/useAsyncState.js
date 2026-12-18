import { reactive, onCleanup } from '@arrow-js/core'
import { errorMessage } from './errorMessage.js'

/**
 * @typedef {object} UseAsyncStateOptions
 * @property {boolean} [immediate]  run the task when `useAsyncState` is called; default `true`
 */

/**
 * @template T
 * @typedef {object} UseAsyncStateReturn
 * @property {() => T} data  what the last successful run returned, else `initial`
 * @property {() => boolean} loading  `true` while the current run is in progress
 * @property {() => string | null} error  message of the last failure, else `null`
 * @property {() => Promise<void>} execute  starts a new run, aborting the signal of the one in progress; never rejects; does nothing after `stop()`
 * @property {() => void} reset  aborts the run in progress, sets `data()` back to `initial` and clears `error()`
 * @property {() => void} stop  aborts the run in progress and ignores later `execute()` calls; idempotent
 */

/**
 * Reactive state for any async work, with the same guarantees as `useFetch`:
 * a new run aborts the previous one's `signal`, and a superseded run never writes
 * its result. Use it for work that isn't one JSON request: an IndexedDB read,
 * several requests combined, a worker, a file read.
 *
 * Any failure, whatever was thrown, ends up in `error()`; `execute()` never
 * rejects. A run that throws after its signal was aborted writes nothing.
 * Inside a `component()`, the run in progress is aborted when the component
 * unmounts.
 *
 * @template T
 * @param {(signal: AbortSignal) => T | Promise<T>} task  the work; pass `signal` on to `fetch` or check `signal.aborted` to stop early
 * @param {T} initial  `data()` before the first run succeeds, and after `reset()`
 * @param {UseAsyncStateOptions} [options]
 * @returns {UseAsyncStateReturn<T>}
 */
export function useAsyncState(task, initial, options = {}) {
  const { immediate = true } = options

  // The data is kept raw and a counter drives reactivity (TECH-SPEC U-6).
  const state = reactive(
    /** @type {{ loading: boolean, error: string | null, version: number }} */
    ({ loading: false, error: null, version: 0 }),
  )
  let data = initial
  /** @type {AbortController | null} */
  let controller = null
  let stopped = false

  /** @param {T} value */
  function setData(value) {
    data = value
    state.version++
  }

  async function execute() {
    if (stopped) return
    if (controller) controller.abort()
    const own = new AbortController()
    controller = own

    state.loading = true
    state.error = null
    try {
      const value = await task(own.signal)
      if (controller !== own) return // superseded by a newer run, a reset or stop
      setData(value)
    } catch (err) {
      if (controller === own) state.error = errorMessage(err, 'Task failed')
    } finally {
      // Only the current run may touch loading.
      if (controller === own) {
        controller = null
        state.loading = false
      }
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
    setData(initial)
    state.error = null
  }

  function stop() {
    stopped = true
    abort()
  }

  // onCleanup throws outside a component (U-5).
  try { onCleanup(stop) } catch {}
  if (immediate) execute()

  return {
    data: () => (state.version, data),
    loading: () => state.loading,
    error: () => state.error,
    execute,
    reset,
    stop,
  }
}
