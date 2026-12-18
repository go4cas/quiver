import { html, component, reactive } from '@arrow-js/core'
import { useFetch, useStorage, useMediaQuery, useEventListener, useDebounce, useAsyncState } from 'arrow-use'

/** @typedef {{ id: number, name: string }} Item */

// A plain Arrow app: no Quiver, no bundler. Every composable is called inside
// the component, so its listeners and requests are released if it unmounts.
const App = component(() => {
  const items = useFetch('data.json', { transform: (/** @type {Item[]} */ list) => list.map((i) => i.name) })
  const clicks = useStorage('arrow-use-example:clicks', 0)
  const dark = useMediaQuery('(prefers-color-scheme: dark)')
  const keys = reactive({ last: 'none' })
  useEventListener(() => window, 'keydown', (event) => {
    keys.last = /** @type {KeyboardEvent} */ (event).key
  })

  // Debounced search: the URL is a function of the debounced term, so useFetch
  // requests once the typing pauses, aborting a request the next term replaces.
  // The demo server ignores the query; the list is filtered here.
  const search = reactive({ term: '' })
  const term = useDebounce(() => search.term.trim().toLowerCase(), { delay: 250 })
  const results = useFetch(() => (term.value() ? `data.json?q=${encodeURIComponent(term.value())}` : null), {
    transform: (/** @type {Item[]} */ list) => list.map((i) => i.name),
  })
  const matches = () =>
    term.value() ? (/** @type {string[] | null} */ (results.data()) ?? []).filter((name) => name.toLowerCase().includes(term.value())) : []

  // Any async work, not just one request: here, two steps with the signal passed on.
  const count = useAsyncState(async (signal) => {
    const res = await fetch('data.json', { signal })
    if (!res.ok) throw new Error(`HTTP ${res.status}`)
    return /** @type {Item[]} */ (await res.json()).length
  }, /** @type {number | null} */ (null), { immediate: false })

  return html`
    <h1>arrow-use example</h1>

    <section aria-labelledby="fetch">
      <h2 id="fetch">useFetch</h2>
      <p>${() => (items.loading() ? 'Loading…' : items.error() ?? `Status ${items.status()}`)}</p>
      <ul>${() => (/** @type {string[] | null} */ (items.data()) ?? []).map((name) => html`<li>${name}</li>`.key(name))}</ul>
      <button @click="${() => items.refetch()}">Reload</button>
    </section>

    <section aria-labelledby="storage">
      <h2 id="storage">useStorage</h2>
      <p data-testid="clicks">Clicks: ${() => clicks.value()}</p>
      <button @click="${() => clicks.set(clicks.value() + 1)}">Add one</button>
      <button @click="${() => clicks.remove()}">Reset</button>
    </section>

    <section aria-labelledby="media">
      <h2 id="media">useMediaQuery</h2>
      <p data-testid="scheme">Colour scheme: ${() => (dark.matches() ? 'dark' : 'light')}</p>
    </section>

    <section aria-labelledby="events">
      <h2 id="events">useEventListener</h2>
      <p data-testid="key">Last key: ${() => keys.last}</p>
    </section>

    <section aria-labelledby="debounce">
      <h2 id="debounce">useDebounce</h2>
      <label>Search composables <input type="search" @input="${(/** @type {Event} */ e) => { search.term = /** @type {HTMLInputElement} */ (e.target).value }}" /></label>
      <p data-testid="term">Searching for: ${() => term.value() || 'nothing'}</p>
      <ul aria-label="Results">${() => matches().map((name) => html`<li>${name}</li>`.key(name))}</ul>
    </section>

    <section aria-labelledby="async">
      <h2 id="async">useAsyncState</h2>
      <p data-testid="count">${() => (count.loading() ? 'Counting…' : count.error() ?? `Composables: ${count.data() ?? '?'}`)}</p>
      <button @click="${() => count.execute()}">Count composables</button>
    </section>
  `
})

html`${App()}`(/** @type {HTMLElement} */ (document.getElementById('app')))
