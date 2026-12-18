// Query and hash state, go(path, { replace }) and same-page navigations
// (TECH-SPEC §13, C-80…C-89).
import { describe, it, expect, vi, afterEach } from 'vitest'
import { html, nextTick, onCleanup, watch } from '@arrow-js/core'
import { initRouter, go, retry, beforeEach as guard, afterEach as after } from '../src/router.js'
import { createApp, destroy } from '../src/app.js'
import { useRoute, useRouter } from '../src/route.js'
import { useMeta } from '../src/meta.js'
import { installNavigation, setLocation } from './helpers/navigation.js'

/** @param {string} text */
const Page = (text) => () => html`<p>${text}</p>`
/** @param {() => any} page @param {Record<string, unknown>} [meta] */
const mod = (page, meta) => () => ({ default: page, meta })

/** @type {HTMLElement} */
let target

afterEach(() => {
  destroy()
  target?.remove()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
  setLocation('/')
  document.title = ''
})

/**
 * @param {Record<string, any>} routes
 * @param {{ at?: string, base?: string, precommit?: boolean, loading?: () => any }} [options]
 */
async function boot(routes, { at = '/', base, precommit = false, loading } = {}) {
  const nav = installNavigation({ precommit })
  setLocation(at)
  await initRouter({ routes, base })
  target = document.createElement('div')
  document.body.append(target)
  createApp({ target, ...(loading ? { loading } : {}) })
  await nextTick()
  return nav
}

/** A page that counts its renders and cleanups. */
function counted() {
  const calls = { render: 0, cleanup: 0 }
  const page = () => {
    calls.render++
    onCleanup(() => { calls.cleanup++ })
    return html`<p>posts</p>`
  }
  return { calls, page }
}

describe('useRoute().query() and hash() (C-80, C-81, C-82)', () => {
  it('are empty before initRouter()', () => {
    expect([...useRoute().query()]).toEqual([])
    expect(useRoute().hash()).toBe('')
  })

  it('read the initial URL, repeated keys included', async () => {
    await boot({ '/posts': mod(Page('posts')) }, { at: '/posts?tag=a&tag=b&q=hello+world#top' })
    const route = useRoute()
    expect(route.query().getAll('tag')).toEqual(['a', 'b'])
    expect(route.query().get('q')).toBe('hello world')
    expect(route.hash()).toBe('#top')
  })

  it('returns a fresh URLSearchParams on every call, so a mutation does not leak', async () => {
    await boot({ '/posts': mod(Page('posts')) }, { at: '/posts?page=1' })
    const query = useRoute().query()
    query.set('page', '9')
    expect(useRoute().query().get('page')).toBe('1')
    expect(useRoute().query()).not.toBe(useRoute().query())
  })

  it('is reactive: a watcher sees the new query after the navigation commits', async () => {
    const nav = await boot({ '/posts': mod(Page('posts')) }, { at: '/posts' })
    /** @type {(string | null)[]} */
    const seen = []
    watch(() => useRoute().query().get('page'), (page) => { seen.push(page) })
    await go('/posts?page=2#c')
    await nav.idle()
    expect(seen.at(-1)).toBe('2')
    expect(useRoute().hash()).toBe('#c')
  })

  it('is set with the path on a page change and cleared by destroy()', async () => {
    const nav = await boot({ '/': mod(Page('home')), '/posts': mod(Page('posts')) }, { at: '/?x=1' })
    await go('/posts?page=3')
    await nav.idle()
    expect(useRoute().path()).toBe('/posts')
    expect(useRoute().query().get('page')).toBe('3')
    destroy()
    expect(useRoute().query().toString()).toBe('')
    expect(useRoute().hash()).toBe('')
  })
})

describe('go(path, { replace }) (C-83)', () => {
  it('pushes by default and replaces with replace: true', async () => {
    const nav = await boot({ '/': mod(Page('home')), '/a': mod(Page('a')), '/b': mod(Page('b')) })
    await go('/a')
    await go('/b', { replace: true })
    await nav.idle()
    expect(nav.stack()).toEqual({ urls: ['/', '/b'], index: 1 })
    expect(nav.navigate).toHaveBeenLastCalledWith(expect.any(String), expect.objectContaining({ history: 'replace' }))
    await go('/a', { replace: false })
    expect(nav.navigate).toHaveBeenLastCalledWith(expect.any(String), expect.objectContaining({ history: 'auto' }))
  })

  it('throws a TypeError for options that are not an object', async () => {
    await boot({ '/': mod(Page('home')) })
    expect(() => go('/', /** @type {any} */ (true))).toThrow(new TypeError('go(): options must be an object.'))
    expect(() => go('/', /** @type {any} */ (null))).toThrow(TypeError)
  })

  it('useRouter().go takes the options too', async () => {
    const nav = await boot({ '/': mod(Page('home')), '/a': mod(Page('a')) })
    await useRouter().go('/a', { replace: true })
    await nav.idle()
    expect(nav.stack()).toEqual({ urls: ['/a'], index: 0 })
  })
})

describe('relative query and fragment paths (Q-C)', () => {
  it("go('?…') keeps the current path, under a base too", async () => {
    const nav = await boot({ '/': mod(Page('home')), '/posts': mod(Page('posts')) }, { at: '/sub/app/posts?page=1#x', base: '/sub/app/' })
    await go('?page=2')
    await nav.idle()
    expect(window.location.pathname + window.location.search + window.location.hash).toBe('/sub/app/posts?page=2')
    expect(useRoute().path()).toBe('/posts')
  })

  it("go('#…') keeps the path and the query, and hash() follows it (C-89)", async () => {
    const nav = await boot({ '/posts': mod(Page('posts')) }, { at: '/posts?page=2' })
    const g = vi.fn()
    guard(g)
    await go('#comments')
    await nav.idle()
    expect(window.location.search + window.location.hash).toBe('?page=2#comments')
    expect(useRoute().hash()).toBe('#comments')
    expect(g).not.toHaveBeenCalled() // a fragment navigation is the browser's (Q-D)
  })
})

describe('same-page navigations (C-84…C-87)', () => {
  it('keep the page mounted: no reload, no loading view, no cleanup; guards and afterEach run once', async () => {
    const { calls, page } = counted()
    const loader = vi.fn(mod(page))
    const loading = vi.fn(() => html`<p>Loading…</p>`)
    const nav = await boot({ '/posts': loader }, { at: '/posts', loading })
    const g = vi.fn()
    guard(g)
    const hook = vi.fn()
    after(hook)
    loading.mockClear()

    await go('/posts?page=2')
    await nav.idle()

    expect(loader).toHaveBeenCalledTimes(1)
    expect(calls).toEqual({ render: 1, cleanup: 0 })
    expect(loading).not.toHaveBeenCalled()
    expect(g).toHaveBeenCalledWith({ from: '/posts', to: '/posts' })
    expect(hook).toHaveBeenCalledTimes(1)
    expect(hook).toHaveBeenCalledWith({ from: '/posts', to: '/posts', status: 'ready' })
    expect(useRoute().query().get('page')).toBe('2')
    expect(target.textContent).toBe('posts')
  })

  it('work the same with precommit handlers, Back and Forward included', async () => {
    const { calls, page } = counted()
    const nav = await boot({ '/posts': mod(page) }, { at: '/posts', precommit: true })
    await go('/posts?page=2')
    await go('/posts?page=3')
    await useRouter().back()
    await nav.idle()
    expect(useRoute().query().get('page')).toBe('2')
    expect(calls).toEqual({ render: 1, cleanup: 0 })
  })

  it('a param change is a new page (T26)', async () => {
    const { calls, page } = counted()
    const nav = await boot({ '/users/:id': mod(page) }, { at: '/users/1' })
    await go('/users/2')
    await nav.idle()
    expect(calls).toEqual({ render: 2, cleanup: 1 })
  })

  it('retry() still remounts (C-46)', async () => {
    const { calls, page } = counted()
    const nav = await boot({ '/posts': mod(page) }, { at: '/posts?page=1' })
    await retry()
    await nav.idle()
    expect(calls).toEqual({ render: 2, cleanup: 1 })
  })

  it('a page in the error state is loaded again', async () => {
    let fail = true
    const loader = vi.fn(async () => {
      if (fail) throw new Error('boom')
      return { default: Page('posts') }
    })
    const nav = await boot({ '/posts': loader }, { at: '/posts' })
    expect(useRoute().status()).toBe('error')
    fail = false
    await go('/posts?page=2')
    await nav.idle()
    expect(useRoute().status()).toBe('ready')
    expect(loader).toHaveBeenCalledTimes(2)
  })

  it('keep useMeta: a static title stays and a function title follows query() (C-85)', async () => {
    const page = () => {
      const route = useRoute()
      useMeta({ title: () => `Posts p${route.query().get('page') ?? 1}`, description: 'All posts' })
      return html`<p>posts</p>`
    }
    const nav = await boot({ '/posts': mod(page) }, { at: '/posts' })
    expect(document.title).toBe('Posts p1')
    await go('/posts?page=4')
    await nav.idle()
    expect(document.title).toBe('Posts p4')
    expect(document.querySelector('meta[name="description"]')?.getAttribute('content')).toBe('All posts')
    document.querySelector('meta[name="description"]')?.remove()
  })

  it('a cancelled query change keeps the old query (C-86)', async () => {
    const nav = await boot({ '/posts': mod(Page('posts')) }, { at: '/posts?page=1' })
    guard(() => (useRoute().query().get('page') === '1' && window.location.search === '?page=9' ? false : undefined))
    await go('/posts?page=9')
    await nav.idle()
    expect(window.location.search).toBe('?page=1')
    expect(useRoute().query().get('page')).toBe('1')
  })

  it('a guard can redirect a same-page navigation to another page (C-86)', async () => {
    const nav = await boot({ '/posts': mod(Page('posts')), '/login': mod(Page('login')) }, { at: '/posts' })
    guard(({ to }) => (to === '/posts' && window.location.search === '?private=1' ? '/login' : undefined))
    await go('/posts?private=1')
    await nav.idle()
    expect(useRoute().path()).toBe('/login')
    expect(target.textContent).toBe('login')
  })

  it('drops a load still in flight for another page and keeps the settled one (C-87)', async () => {
    /** @type {() => void} */
    let release = () => {}
    const slow = async () => {
      await new Promise((resolve) => { release = () => resolve(undefined) })
      return { default: Page('slow') }
    }
    const { calls, page } = counted()
    const nav = await boot({ '/posts': mod(page), '/slow': slow }, { at: '/posts' })
    nav.navigate('/slow')
    for (let i = 0; i < 10; i++) await Promise.resolve()
    expect(useRoute().status()).toBe('loading')
    await go('/posts?page=2')
    release()
    await nav.idle()
    expect(useRoute().path()).toBe('/posts')
    expect(useRoute().status()).toBe('ready')
    expect(useRoute().query().get('page')).toBe('2')
    expect(target.textContent).toBe('posts')
    expect(calls.render).toBe(2) // the loading view dropped the scope; it comes back once
  })
})

describe('focus and scroll (C-88)', () => {
  it('a navigation to the path on screen keeps focus and scroll; one to another page keeps the defaults', async () => {
    const nav = await boot({ '/': mod(Page('home')), '/posts': mod(Page('posts')) }, { at: '/posts' })
    await go('/posts?q=a', { replace: true })
    await go('/')
    await nav.idle()
    const [same, other] = nav.intercepts
    expect(same).toMatchObject({ focusReset: 'manual', scroll: 'manual' })
    expect(same.scrolled).not.toHaveBeenCalled()
    expect(other.focusReset).toBeUndefined()
    expect(other.scroll).toBeUndefined()
  })

  it('scrolls when the new URL has a fragment, and Back puts back the saved position', async () => {
    const nav = await boot({ '/posts': mod(Page('posts')) }, { at: '/posts' })
    vi.spyOn(window, 'scrollTo').mockImplementation(() => {})
    await go('/posts?tab=b#details')
    vi.spyOn(window, 'scrollY', 'get').mockReturnValue(120)
    await go('/posts?tab=c')
    vi.spyOn(window, 'scrollY', 'get').mockReturnValue(0)
    await useRouter().back()
    await nav.idle()
    const [hashed, plain, back] = nav.intercepts
    expect(hashed.scrolled).toHaveBeenCalledTimes(1)
    expect(plain.scrolled).not.toHaveBeenCalled()
    // Back puts back the position saved when the entry was left (N283).
    expect(back).toMatchObject({ type: 'traverse', focusReset: 'manual', scroll: 'manual' })
    expect(back.scrolled).not.toHaveBeenCalled()
    expect(window.scrollTo).toHaveBeenLastCalledWith(0, 120)
  })

  it('scrolls when a same-path navigation ends on another page (precommit redirect)', async () => {
    const nav = await boot({ '/posts': mod(Page('posts')), '/login': mod(Page('login')) }, { at: '/posts', precommit: true })
    guard(({ to }) => (to === '/posts' && !document.cookie.includes('ok') && nav.intercepts.length ? '/login' : undefined))
    await go('/posts?x=1')
    await nav.idle()
    expect(useRoute().path()).toBe('/login')
    expect(nav.intercepts[0].scrolled).toHaveBeenCalledTimes(1)
  })
})
