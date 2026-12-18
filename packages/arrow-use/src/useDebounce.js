import { reactive, onCleanup, watch } from '@arrow-js/core'

/**
 * @typedef {object} UseDebounceOptions
 * @property {number} [delay]  milliseconds the source must stay unchanged before `value()` follows; default `300`
 */

/**
 * @template T
 * @typedef {object} UseDebounceReturn
 * @property {() => T} value  the source's value once it has stopped changing for `delay` ms
 * @property {() => void} flush  applies a pending change now (for an Enter key or a submit)
 * @property {() => void} stop  drops a pending change and stops following the source; idempotent
 */

/**
 * A debounced copy of a reactive value. `source` is read inside an Arrow `watch`
 * (TECH-SPEC U-12), so `value()` follows the `reactive()` values it reads, but only
 * once they have stayed the same for `delay` milliseconds; each change restarts the
 * wait. `value()` starts as `source()`. Inside a `component()`, the timer is cleared
 * and watching stops when the component unmounts.
 *
 * ```js
 * const search = reactive({ term: '' })
 * const term = useDebounce(() => search.term, { delay: 250 })
 * const results = useFetch(() => (term.value() ? `/api/search?q=${encodeURIComponent(term.value())}` : null))
 * ```
 *
 * @template T
 * @param {() => T} source  a function returning the value to follow
 * @param {UseDebounceOptions} [options]
 * @returns {UseDebounceReturn<T>}
 */
export function useDebounce(source, options = {}) {
  const { delay = 300 } = options

  // The value is kept raw and a counter drives reactivity (TECH-SPEC U-6).
  const state = reactive({ version: 0 })
  /** @type {T} */
  let current
  /** @type {{ value: T } | null} */
  let pending = null
  /** @type {ReturnType<typeof setTimeout> | undefined} */
  let timer
  let stopped = false
  let first = true

  function apply() {
    clearTimeout(timer)
    timer = undefined
    if (!pending) return
    const { value } = pending
    pending = null
    if (Object.is(value, current)) return
    current = value
    state.version++
  }

  // Arrow calls the second function again on every write to what source()
  // reads, even a write of the same value; apply() skips those.
  const [, unwatch] = watch(source, (value) => {
    if (first) {
      first = false
      current = value
      return
    }
    if (stopped) return
    pending = { value }
    clearTimeout(timer)
    timer = setTimeout(apply, delay)
  })

  function stop() {
    stopped = true
    unwatch()
    clearTimeout(timer)
    timer = undefined
    pending = null
  }

  // onCleanup throws outside a component (U-5).
  try { onCleanup(stop) } catch {}

  return {
    value: () => (state.version, /** @type {T} */ (current)),
    flush: () => {
      if (!stopped) apply()
    },
    stop,
  }
}
