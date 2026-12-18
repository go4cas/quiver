import { describe, it, expect, vi } from 'vitest'
import { html, nextTick } from '@arrow-js/core'
import { useAsyncState } from '../src/useAsyncState.js'
import { mountInComponent } from './helpers/mount.js'

/** A task whose runs resolve or reject when the test says, recording each signal. */
function controlledTask() {
  /** @type {{ signal: AbortSignal, resolve: (v: any) => void, reject: (e: any) => void }[]} */
  const runs = []
  const task = vi.fn((/** @type {AbortSignal} */ signal) =>
    new Promise((resolve, reject) => runs.push({ signal, resolve, reject })),
  )
  return { task, runs }
}

describe('useAsyncState: running', () => {
  it('starts with initial, runs at once, and publishes the result', async () => {
    const { task, runs } = controlledTask()
    const a = useAsyncState(task, [])
    expect(a.data()).toEqual([])
    expect(a.loading()).toBe(true)
    runs[0].resolve([1, 2])
    await vi.waitFor(() => expect(a.loading()).toBe(false))
    expect(a.data()).toEqual([1, 2])
    expect(a.error()).toBeNull()
  })

  it('accepts a synchronous task', async () => {
    const a = useAsyncState(() => 5, 0, { immediate: false })
    await a.execute()
    expect(a.data()).toBe(5)
  })

  it('with immediate: false, waits for execute()', async () => {
    const task = vi.fn(async () => 1)
    const a = useAsyncState(task, 0, { immediate: false })
    expect(task).not.toHaveBeenCalled()
    expect(a.loading()).toBe(false)
    await a.execute()
    expect(a.data()).toBe(1)
  })

  it('returns the result itself, not a reactive proxy (U-6)', async () => {
    const value = { id: 1 }
    const a = useAsyncState(async () => value, null)
    await vi.waitFor(() => expect(a.loading()).toBe(false))
    expect(a.data()).toBe(value)
  })

  it('re-renders a template slot that reads data()', async () => {
    const a = useAsyncState(async () => 'done', 'waiting')
    const root = document.createElement('div')
    html`<p>${() => a.data()}</p>`(root)
    expect(root.textContent).toBe('waiting')
    await vi.waitFor(async () => {
      await nextTick()
      expect(root.textContent).toBe('done')
    })
  })
})

describe('useAsyncState: supersession', () => {
  it('execute() aborts the previous run, and only the newest result publishes', async () => {
    const { task, runs } = controlledTask()
    const a = useAsyncState(task, null)
    const second = a.execute()
    expect(runs[0].signal.aborted).toBe(true)
    expect(runs[1].signal.aborted).toBe(false)
    runs[1].resolve('new')
    runs[0].resolve('old')
    await second
    expect(a.data()).toBe('new')
    expect(a.loading()).toBe(false)
  })

  it('keeps loading true when a superseded run settles first', async () => {
    const { task, runs } = controlledTask()
    const a = useAsyncState(task, null)
    a.execute()
    runs[0].reject(new Error('aborted'))
    await Promise.resolve()
    await Promise.resolve()
    expect(a.loading()).toBe(true)
    expect(a.error()).toBeNull()
  })

  it('a superseded run that throws writes no error', async () => {
    const { task, runs } = controlledTask()
    const a = useAsyncState(task, null)
    const second = a.execute()
    runs[0].reject(new Error('stale'))
    runs[1].resolve('ok')
    await second
    expect(a.error()).toBeNull()
  })
})

describe('useAsyncState: errors are values (match useFetch)', () => {
  it.each([
    ['an Error', new Error('boom'), 'boom'],
    ['a string', 'nope', 'nope'],
    ['null', null, 'Task failed'],
    ['an object without a message', { code: 1 }, 'Task failed'],
    ['a number', 42, '42'],
  ])('%s becomes error() and execute() resolves', async (_name, thrown, message) => {
    const a = useAsyncState(async () => { throw thrown }, 'kept', { immediate: false })
    await expect(a.execute()).resolves.toBeUndefined()
    expect(a.error()).toBe(message)
    expect(a.data()).toBe('kept')
    expect(a.loading()).toBe(false)
  })

  it('a synchronous throw is caught too', async () => {
    const a = useAsyncState(() => { throw new Error('sync') }, 0, { immediate: false })
    await a.execute()
    expect(a.error()).toBe('sync')
  })

  it('a successful run clears the previous error', async () => {
    let fail = true
    const a = useAsyncState(async () => {
      if (fail) throw new Error('x')
      return 1
    }, 0, { immediate: false })
    await a.execute()
    fail = false
    await a.execute()
    expect(a.error()).toBeNull()
    expect(a.data()).toBe(1)
  })
})

describe('useAsyncState: reset() and stop() (U-5, U-6)', () => {
  it('reset() aborts the run in progress and restores initial', async () => {
    const { task, runs } = controlledTask()
    const a = useAsyncState(task, 'init')
    runs[0].resolve('one')
    await vi.waitFor(() => expect(a.data()).toBe('one'))
    a.execute()
    a.reset()
    expect(runs[1].signal.aborted).toBe(true)
    expect(a.data()).toBe('init')
    expect(a.loading()).toBe(false)
    runs[1].resolve('late')
    await Promise.resolve()
    expect(a.data()).toBe('init')
  })

  it('outside a component: stop() aborts and ignores later execute(); idempotent', async () => {
    const { task, runs } = controlledTask()
    const a = useAsyncState(task, null)
    a.stop()
    a.stop()
    expect(runs[0].signal.aborted).toBe(true)
    expect(a.loading()).toBe(false)
    await a.execute()
    expect(task).toHaveBeenCalledOnce()
  })

  it('inside a component: unmounting aborts the run without calling stop()', async () => {
    const { task, runs } = controlledTask()
    const { result: a, unmount } = mountInComponent(() => useAsyncState(task, null))
    expect(a.loading()).toBe(true)
    await unmount()
    expect(runs[0].signal.aborted).toBe(true)
    expect(a.loading()).toBe(false)
  })
})
