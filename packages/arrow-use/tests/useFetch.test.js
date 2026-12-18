import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { reactive, nextTick } from '@arrow-js/core'
import { useFetch } from '../src/useFetch.js'
import { mountInComponent } from './helpers/mount.js'

// Ported from the 2.x starter's tests/unit/useFetch.test.js, now against bare
// @arrow-js/core with no mocks of Arrow itself, plus stop() and U-5.

function mockFetch(body, { status = 200, delay = 0 } = {}) {
  return vi.fn(() =>
    new Promise((resolve) =>
      setTimeout(
        () => resolve({ ok: status >= 200 && status < 300, status, json: () => Promise.resolve(body) }),
        delay,
      ),
    ),
  )
}

/** A fetch that never resolves and records each request's abort. */
function hangingFetch() {
  const aborted = vi.fn()
  const fn = vi.fn((_url, options) => {
    options?.signal?.addEventListener('abort', aborted)
    return new Promise((_resolve, reject) => {
      options?.signal?.addEventListener('abort', () => {
        const err = new Error('aborted')
        err.name = 'AbortError'
        reject(err)
      })
    })
  })
  return Object.assign(fn, { aborted })
}

beforeEach(() => {
  vi.stubGlobal('fetch', mockFetch({ id: 1, title: 'Hello' }))
})

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('useFetch: initial state', () => {
  it('starts with null data, false loading, null error, null status when immediate is false', () => {
    const f = useFetch('/api/test', { immediate: false })
    expect(f.data()).toBeNull()
    expect(f.loading()).toBe(false)
    expect(f.error()).toBeNull()
    expect(f.status()).toBeNull()
  })
})

describe('useFetch: successful fetch', () => {
  it('sets data and status 200, clears loading and error', async () => {
    const f = useFetch('/api/test')
    expect(f.loading()).toBe(true)
    await vi.waitFor(() => expect(f.loading()).toBe(false))
    expect(f.data()).toEqual({ id: 1, title: 'Hello' })
    expect(f.error()).toBeNull()
    expect(f.status()).toBe(200)
  })

  it('applies transform to the parsed response', async () => {
    vi.stubGlobal('fetch', mockFetch([{ id: 1 }, { id: 2 }]))
    const f = useFetch('/api/items', { transform: (d) => d.map((x) => x.id) })
    await vi.waitFor(() => expect(f.loading()).toBe(false))
    expect(f.data()).toEqual([1, 2])
  })

  it('returns the parsed value itself, not a reactive proxy of it (U-6)', async () => {
    const body = { id: 1 }
    vi.stubGlobal('fetch', mockFetch(body))
    const f = useFetch('/api/test')
    await vi.waitFor(() => expect(f.loading()).toBe(false))
    expect(f.data()).toBe(body)
  })

  it('passes fetch options through, without immediate and transform', async () => {
    const spy = mockFetch({})
    vi.stubGlobal('fetch', spy)
    useFetch('/api/test', { method: 'POST', headers: { a: 'b' }, transform: (x) => x })
    const [url, init] = spy.mock.calls[0]
    expect(url).toBe('/api/test')
    expect(init).toMatchObject({ method: 'POST', headers: { a: 'b' } })
    expect(init).not.toHaveProperty('transform')
    expect(init).not.toHaveProperty('immediate')
    expect(init.signal).toBeInstanceOf(AbortSignal)
  })
})

describe('useFetch: error states', () => {
  it('sets error for HTTP 404, keeps data null', async () => {
    vi.stubGlobal('fetch', mockFetch({}, { status: 404 }))
    const f = useFetch('/api/missing')
    await vi.waitFor(() => expect(f.loading()).toBe(false))
    expect(f.error()).toBe('HTTP 404')
    expect(f.data()).toBeNull()
    expect(f.status()).toBe(404)
  })

  it('sets error on network failure', async () => {
    vi.stubGlobal('fetch', vi.fn(() => Promise.reject(new Error('Failed to fetch'))))
    const f = useFetch('/api/offline')
    await vi.waitFor(() => expect(f.loading()).toBe(false))
    expect(f.error()).toBe('Failed to fetch')
    expect(f.data()).toBeNull()
  })

  it('clears a previous error on refetch success', async () => {
    vi.stubGlobal('fetch', mockFetch({}, { status: 500 }))
    const f = useFetch('/api/flaky')
    await vi.waitFor(() => expect(f.loading()).toBe(false))
    expect(f.error()).toBe('HTTP 500')

    vi.stubGlobal('fetch', mockFetch({ ok: true }))
    await f.refetch()
    expect(f.error()).toBeNull()
    expect(f.data()).toEqual({ ok: true })
  })
})

describe('useFetch: immediate option', () => {
  it('does not call fetch when immediate is false', () => {
    const spy = mockFetch({})
    vi.stubGlobal('fetch', spy)
    useFetch('/api/test', { immediate: false })
    expect(spy).not.toHaveBeenCalled()
  })

  it('calls fetch when immediate is true (default)', () => {
    const spy = mockFetch({})
    vi.stubGlobal('fetch', spy)
    useFetch('/api/test')
    expect(spy).toHaveBeenCalledOnce()
  })
})

describe('useFetch: refetch, reset, supersession', () => {
  it('refetch re-calls fetch and updates data', async () => {
    const f = useFetch('/api/count')
    await vi.waitFor(() => expect(f.loading()).toBe(false))
    vi.stubGlobal('fetch', mockFetch({ count: 2 }))
    await f.refetch()
    expect(f.data()).toEqual({ count: 2 })
  })

  it('refetch aborts the previous request before it resolves', async () => {
    const slow = hangingFetch()
    vi.stubGlobal('fetch', slow)
    const f = useFetch('/api/slow')
    f.refetch()
    expect(slow.aborted).toHaveBeenCalledOnce()
    expect(slow).toHaveBeenCalledTimes(2)
  })

  it('keeps loading true when an aborted request settles while a newer one is in flight', async () => {
    /** @type {(() => void)[]} */
    const calls = []
    const slowFetch = vi.fn((_url, options) =>
      new Promise((resolve, reject) => {
        const i = calls.length
        calls.push(() => resolve({ ok: true, status: 200, json: () => Promise.resolve({ call: i }) }))
        options?.signal?.addEventListener('abort', () => {
          const err = new Error('aborted')
          err.name = 'AbortError'
          reject(err)
        })
      }),
    )
    vi.stubGlobal('fetch', slowFetch)

    const f = useFetch('/api/slow')
    f.refetch() // aborts request 0; its rejection settles while request 1 is pending
    await new Promise((r) => setTimeout(r, 0))
    expect(f.loading()).toBe(true)

    calls[1]()
    await vi.waitFor(() => expect(f.loading()).toBe(false))
    expect(f.data()).toEqual({ call: 1 })
  })

  it('a superseded response that ignores the abort never writes its result', async () => {
    let n = 0
    vi.stubGlobal('fetch', vi.fn(() => {
      const call = n++
      return new Promise((resolve) =>
        setTimeout(() => resolve({ ok: true, status: 200 + call, json: () => Promise.resolve({ call }) }), call === 0 ? 30 : 0),
      )
    }))
    const f = useFetch('/api/race')
    await f.refetch()
    expect(f.data()).toEqual({ call: 1 })
    await new Promise((r) => setTimeout(r, 50))
    expect(f.data()).toEqual({ call: 1 })
    expect(f.status()).toBe(201)
  })

  it('reset() aborts an in-flight request and clears every value', async () => {
    const f = useFetch('/api/test')
    await vi.waitFor(() => expect(f.loading()).toBe(false))
    const slow = hangingFetch()
    vi.stubGlobal('fetch', slow)
    f.refetch()
    f.reset()
    expect(slow.aborted).toHaveBeenCalledOnce()
    expect(f.loading()).toBe(false)
    expect(f.data()).toBeNull()
    expect(f.status()).toBeNull()
    expect(f.error()).toBeNull()
  })

  it('honours a caller-supplied abort signal', async () => {
    const user = new AbortController()
    vi.stubGlobal('fetch', hangingFetch())
    const f = useFetch('/api/slow', { signal: user.signal })
    expect(f.loading()).toBe(true)
    user.abort()
    await vi.waitFor(() => expect(f.loading()).toBe(false))
    expect(f.error()).toBeNull()
  })
})

describe('useFetch: stop() (U-5, U-6)', () => {
  it('outside a component: stop() aborts the request and ignores later refetch()', async () => {
    const slow = hangingFetch()
    vi.stubGlobal('fetch', slow)
    const f = useFetch('/api/slow')
    f.stop()
    expect(slow.aborted).toHaveBeenCalledOnce()
    expect(f.loading()).toBe(false)
    await f.refetch()
    expect(slow).toHaveBeenCalledOnce()
  })

  it('is idempotent and leaves the getters on their last values', async () => {
    const f = useFetch('/api/test')
    await vi.waitFor(() => expect(f.loading()).toBe(false))
    f.stop()
    f.stop()
    expect(f.data()).toEqual({ id: 1, title: 'Hello' })
    expect(f.status()).toBe(200)
  })

  it('inside a component: unmounting aborts the request without calling stop()', async () => {
    const slow = hangingFetch()
    vi.stubGlobal('fetch', slow)
    const { result: f, unmount } = mountInComponent(() => useFetch('/api/slow'))
    expect(f.loading()).toBe(true)
    await unmount()
    expect(slow.aborted).toHaveBeenCalledOnce()
    expect(f.loading()).toBe(false)
  })
})

/** A fetch that never resolves and rejects with the signal's reason, as browsers do. */
function reasonFetch() {
  return vi.fn((_url, options) =>
    new Promise((_resolve, reject) => {
      const signal = options.signal
      if (signal.aborted) reject(signal.reason)
      signal.addEventListener('abort', () => reject(signal.reason))
    }),
  )
}

describe('useFetch: any failure reaches error() (N131)', () => {
  it.each([
    ['null', null, 'Request failed'],
    ['undefined', undefined, 'Request failed'],
    ['a string', 'bad shape', 'bad shape'],
    ['a number', 42, '42'],
    ['a plain object', { code: 1 }, 'Request failed'],
    ['an object with a message', { message: 'nope' }, 'nope'],
    ['an Error', new TypeError('broken'), 'broken'],
  ])('a transform that throws %s', async (_label, thrown, message) => {
    const f = useFetch('/api/test', {
      immediate: false,
      transform: () => {
        throw thrown
      },
    })
    await expect(f.refetch()).resolves.toBeUndefined()
    expect(f.error()).toBe(message)
    expect(f.loading()).toBe(false)
    expect(f.data()).toBeNull()
  })

  it('a fetch that rejects with a non-Error value', async () => {
    vi.stubGlobal('fetch', vi.fn(() => Promise.reject(null)))
    const f = useFetch('/api/test', { immediate: false })
    await expect(f.refetch()).resolves.toBeUndefined()
    expect(f.error()).toBe('Request failed')
  })

  it('a caller abort with a custom reason is not an error, and clears loading', async () => {
    vi.stubGlobal('fetch', reasonFetch())
    const user = new AbortController()
    const f = useFetch('/api/slow', { immediate: false, signal: user.signal })
    const done = f.refetch()
    expect(f.loading()).toBe(true)
    user.abort(new Error('user left'))
    await expect(done).resolves.toBeUndefined()
    expect(f.error()).toBeNull()
    expect(f.loading()).toBe(false)
  })

  it('a caller abort with a non-Error reason is not an error', async () => {
    vi.stubGlobal('fetch', reasonFetch())
    const user = new AbortController()
    const f = useFetch('/api/slow', { immediate: false, signal: user.signal })
    const done = f.refetch()
    user.abort('timeout')
    await done
    expect(f.error()).toBeNull()
    expect(f.loading()).toBe(false)
  })

  it('a caller signal aborted before the request is not an error', async () => {
    vi.stubGlobal('fetch', reasonFetch())
    const f = useFetch('/api/slow', { immediate: false, signal: AbortSignal.abort(42) })
    await f.refetch()
    expect(f.error()).toBeNull()
    expect(f.loading()).toBe(false)
  })

  it('an internal abort (refetch, reset, stop) with the real abort reason is not an error', async () => {
    vi.stubGlobal('fetch', reasonFetch())
    const f = useFetch('/api/slow')
    f.stop()
    await Promise.resolve()
    expect(f.error()).toBeNull()
    expect(f.loading()).toBe(false)
  })
})

describe('useFetch: ownership is re-checked after transform (N131)', () => {
  it('reset() inside transform keeps the result from publishing', async () => {
    /** @type {any} */
    let f
    f = useFetch('/api/test', {
      immediate: false,
      transform: (raw) => {
        f.reset()
        return raw
      },
    })
    await f.refetch()
    expect(f.data()).toBeNull()
    expect(f.status()).toBeNull()
    expect(f.loading()).toBe(false)
    expect(f.error()).toBeNull()
  })

  it('stop() inside transform keeps the result from publishing', async () => {
    /** @type {any} */
    let f
    f = useFetch('/api/test', {
      immediate: false,
      transform: (raw) => {
        f.stop()
        return raw
      },
    })
    await f.refetch()
    expect(f.data()).toBeNull()
    expect(f.loading()).toBe(false)
  })

  it('a refetch started inside transform supersedes it; only the newer result publishes', async () => {
    let calls = 0
    vi.stubGlobal('fetch', vi.fn(() => Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve({ n: ++calls }) })))
    /** @type {any} */
    let f
    /** @type {Promise<void> | undefined} */
    let inner
    f = useFetch('/api/test', {
      immediate: false,
      transform: (raw) => {
        if (raw.n === 1) inner = f.refetch()
        return raw
      },
    })
    await f.refetch()
    expect(f.data()).toBeNull()
    expect(f.loading()).toBe(true)
    await inner
    expect(f.data()).toEqual({ n: 2 })
    expect(f.loading()).toBe(false)
  })
})

describe('useFetch: a URL function (U-12)', () => {
  it('fetches what the function returns, and again when its reactive input changes', async () => {
    const spy = mockFetch({ ok: 1 })
    vi.stubGlobal('fetch', spy)
    const s = reactive({ q: 'a' })
    const f = useFetch(() => `/api/search?q=${s.q}`)
    expect(spy).toHaveBeenLastCalledWith('/api/search?q=a', expect.anything())
    await vi.waitFor(() => expect(f.loading()).toBe(false))
    s.q = 'b'
    await nextTick()
    expect(spy).toHaveBeenCalledTimes(2)
    expect(spy).toHaveBeenLastCalledWith('/api/search?q=b', expect.anything())
    expect(f.loading()).toBe(true)
    f.stop()
  })

  it('aborts the request in flight when the URL changes; only the newer result publishes', async () => {
    /** @type {Record<string, (body: any) => void>} */
    const pending = {}
    const aborted = vi.fn()
    vi.stubGlobal('fetch', vi.fn((url, options) => {
      options.signal.addEventListener('abort', () => aborted(url))
      return new Promise((resolve) => {
        pending[url] = (body) => resolve({ ok: true, status: 200, json: () => Promise.resolve(body) })
      })
    }))
    const s = reactive({ q: 'a' })
    const f = useFetch(() => `/q/${s.q}`)
    s.q = 'b'
    await nextTick()
    expect(aborted).toHaveBeenCalledWith('/q/a')
    pending['/q/b']('B')
    pending['/q/a']('A')
    await vi.waitFor(() => expect(f.loading()).toBe(false))
    expect(f.data()).toBe('B')
  })

  it('does not refetch when a write leaves the URL the same', async () => {
    const spy = mockFetch({})
    vi.stubGlobal('fetch', spy)
    const s = reactive({ q: 'a', other: 0 })
    const f = useFetch(() => `/q/${s.q}`)
    s.q = 'a'
    await nextTick()
    expect(spy).toHaveBeenCalledOnce()
    f.stop()
  })

  it('requests nothing while the function returns null, undefined or an empty string', async () => {
    const spy = mockFetch({ ok: 1 })
    vi.stubGlobal('fetch', spy)
    const s = reactive({ q: '' })
    const f = useFetch(() => (s.q ? `/q/${s.q}` : null))
    await f.refetch()
    expect(spy).not.toHaveBeenCalled()
    expect(f.loading()).toBe(false)
    s.q = 'x'
    await nextTick()
    expect(spy).toHaveBeenCalledOnce()
    await vi.waitFor(() => expect(f.loading()).toBe(false))
    expect(f.data()).toEqual({ ok: 1 })
    s.q = ''
    await nextTick()
    expect(spy).toHaveBeenCalledOnce()
    expect(f.data()).toEqual({ ok: 1 })
  })

  it('going to no URL aborts the request in flight', async () => {
    const slow = hangingFetch()
    vi.stubGlobal('fetch', slow)
    const s = reactive({ q: 'x' })
    const f = useFetch(() => (s.q ? `/q/${s.q}` : undefined))
    expect(f.loading()).toBe(true)
    s.q = ''
    await nextTick()
    expect(slow.aborted).toHaveBeenCalledOnce()
    expect(f.loading()).toBe(false)
    expect(f.error()).toBeNull()
  })

  it('with immediate: false, waits for refetch() or a URL change', async () => {
    const spy = mockFetch({})
    vi.stubGlobal('fetch', spy)
    const s = reactive({ id: 1 })
    const f = useFetch(() => `/items/${s.id}`, { immediate: false })
    expect(spy).not.toHaveBeenCalled()
    await f.refetch()
    expect(spy).toHaveBeenLastCalledWith('/items/1', expect.anything())
    s.id = 2
    await nextTick()
    expect(spy).toHaveBeenLastCalledWith('/items/2', expect.anything())
    f.stop()
  })

  it('a URL function that throws sets error() and requests nothing', async () => {
    const spy = mockFetch({})
    vi.stubGlobal('fetch', spy)
    const s = reactive({ bad: true })
    const f = useFetch(() => {
      if (s.bad) throw new Error('no id yet')
      return '/ok'
    })
    expect(f.error()).toBe('no id yet')
    expect(spy).not.toHaveBeenCalled()
    s.bad = false
    await nextTick()
    expect(spy).toHaveBeenCalledOnce()
    await vi.waitFor(() => expect(f.loading()).toBe(false))
    expect(f.error()).toBeNull()
  })

  it('stop() stops following the URL', async () => {
    const spy = mockFetch({})
    vi.stubGlobal('fetch', spy)
    const s = reactive({ q: 'a' })
    const f = useFetch(() => `/q/${s.q}`)
    f.stop()
    s.q = 'b'
    await nextTick()
    expect(spy).toHaveBeenCalledOnce()
  })

  it('inside a component: unmounting stops following the URL', async () => {
    const spy = mockFetch({})
    vi.stubGlobal('fetch', spy)
    const s = reactive({ q: 'a' })
    const { unmount } = mountInComponent(() => useFetch(() => `/q/${s.q}`))
    await unmount()
    s.q = 'b'
    await nextTick()
    expect(spy).toHaveBeenCalledOnce()
  })
})

describe('useFetch: supported() (U-13)', () => {
  it('is true when fetch exists', () => {
    expect(useFetch('/x', { immediate: false }).supported()).toBe(true)
  })
})
