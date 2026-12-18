import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { reactive, nextTick, html } from '@arrow-js/core'
import { useDebounce } from '../src/useDebounce.js'
import { mountInComponent } from './helpers/mount.js'

// Fake only the timers, so Arrow's microtask flush (nextTick) still runs.
beforeEach(() => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'Date'] })
})

afterEach(() => {
  vi.useRealTimers()
})

describe('useDebounce', () => {
  it('starts with the source value', () => {
    const s = reactive({ q: 'a' })
    expect(useDebounce(() => s.q).value()).toBe('a')
  })

  it('follows the source once it has been still for delay ms (default 300)', async () => {
    const s = reactive({ q: 'a' })
    const d = useDebounce(() => s.q)
    s.q = 'b'
    await nextTick()
    vi.advanceTimersByTime(299)
    expect(d.value()).toBe('a')
    vi.advanceTimersByTime(1)
    expect(d.value()).toBe('b')
  })

  it('restarts the wait on every change and keeps only the last value', async () => {
    const s = reactive({ q: '' })
    const d = useDebounce(() => s.q, { delay: 100 })
    for (const q of ['h', 'he', 'hel']) {
      s.q = q
      await nextTick()
      vi.advanceTimersByTime(60)
    }
    expect(d.value()).toBe('')
    vi.advanceTimersByTime(40)
    expect(d.value()).toBe('hel')
  })

  it('re-renders a template slot that reads value()', async () => {
    const s = reactive({ q: 'a' })
    const d = useDebounce(() => s.q, { delay: 10 })
    const root = document.createElement('div')
    html`<p>${() => d.value()}</p>`(root)
    s.q = 'b'
    await nextTick()
    vi.advanceTimersByTime(10)
    await nextTick()
    expect(root.textContent).toBe('b')
  })

  it('a change back to the current value before the delay ends leaves value() as it was', async () => {
    const s = reactive({ q: 'a' })
    const d = useDebounce(() => s.q, { delay: 10 })
    const seen = vi.fn()
    html`${() => seen(d.value())}`(document.createElement('div'))
    s.q = 'b'
    await nextTick()
    s.q = 'a'
    await nextTick()
    vi.advanceTimersByTime(10)
    await nextTick()
    expect(d.value()).toBe('a')
    expect(seen).toHaveBeenCalledTimes(1)
  })

  it('returns the source value itself, not a proxy (U-6)', async () => {
    const item = { id: 1 }
    const s = reactive({ n: 0 })
    const d = useDebounce(() => (s.n, item))
    expect(d.value()).toBe(item)
  })

  it('flush() applies a pending change at once', async () => {
    const s = reactive({ q: 'a' })
    const d = useDebounce(() => s.q)
    s.q = 'b'
    await nextTick()
    d.flush()
    expect(d.value()).toBe('b')
    vi.advanceTimersByTime(300)
    expect(d.value()).toBe('b')
  })

  it('flush() with nothing pending does nothing', () => {
    const s = reactive({ q: 'a' })
    const d = useDebounce(() => s.q)
    d.flush()
    expect(d.value()).toBe('a')
  })

  it('outside a component: stop() drops the pending change and stops following; idempotent', async () => {
    const s = reactive({ q: 'a' })
    const d = useDebounce(() => s.q)
    s.q = 'b'
    await nextTick()
    d.stop()
    d.stop()
    vi.advanceTimersByTime(300)
    s.q = 'c'
    await nextTick()
    vi.advanceTimersByTime(300)
    d.flush()
    expect(d.value()).toBe('a')
    expect(vi.getTimerCount()).toBe(0)
  })

  it('inside a component: unmounting clears the timer and stops following', async () => {
    const s = reactive({ q: 'a' })
    const { result: d, unmount } = mountInComponent(() => useDebounce(() => s.q))
    s.q = 'b'
    await nextTick()
    await unmount()
    expect(vi.getTimerCount()).toBe(0)
    s.q = 'c'
    await nextTick()
    expect(vi.getTimerCount()).toBe(0)
    expect(d.value()).toBe('a')
  })
})
