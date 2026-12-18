import { html, reactive, watch } from '@arrow-js/core'
import { go, useMeta, useRoute } from '@go4cas/quiver'
import { useDebounce } from 'arrow-use'
import { UserCard } from '../components/UserCard.js'
import { matchUsers, userState } from '../state/userState.js'

export const meta = {
  layout: 'menu',
  nav: { label: 'Search', order: 3 },
  title: 'Search',
}

function SearchPage() {
  const route = useRoute()
  // The URL is the source of truth: a reload or a shared link restores the filter.
  const urlTerm = () => route.query().get('q') ?? ''
  const input = reactive({ term: urlTerm() })
  const debounced = useDebounce(() => input.term, { delay: 250 })
  const results = () => matchUsers(userState.users, urlTerm())

  // The last term this page wrote to the URL, so its own navigations don't echo back.
  let written = urlTerm()

  // Typing replaces the history entry (Back leaves the page, not each keystroke).
  // Only the query changes, so Quiver keeps this page mounted and the input keeps focus.
  watch(debounced.value, (term) => {
    if (term === written) return
    written = term
    go(term ? '?q=' + encodeURIComponent(term) : route.path(), { replace: true })
  })

  // A query change from elsewhere (the Search link in the menu, Back) updates the box.
  watch(urlTerm, (q) => {
    if (q === written) return
    written = q
    input.term = q
    const box = document.getElementById('search-term')
    if (box instanceof HTMLInputElement) box.value = q
  })

  useMeta({ title: () => (urlTerm() ? `Search: ${urlTerm()}` : 'Search') })

  return html`
    <div class="page">
      <div>
        <h1 class="page__title">Search</h1>
        <p class="page__lead">Filter the team by name, role or team. The term lives in the URL as <code>?q=</code>.</p>
        <div class="chips">
          <span class="chip q-accent" data-tone="brand">useRoute().query()</span>
          <span class="chip q-accent" data-tone="brand">useDebounce()</span>
          <span class="chip">go(…, { replace })</span>
          <span class="chip">same-page navigation</span>
        </div>
      </div>

      <section class="section">
        <label class="field search">
          <span class="field__label">Search the team</span>
          <input
            id="search-term"
            class="field__input"
            type="search"
            placeholder="Try “support” or “platform”"
            autocomplete="off"
            value="${input.term}"
            @input="${(/** @type {Event} */ e) => { input.term = /** @type {HTMLInputElement} */ (e.target).value }}"
          />
        </label>
        <p class="section__note" data-testid="search-summary" aria-live="polite">
          ${() => {
            const term = urlTerm()
            const count = results().length
            return term
              ? `${count} of ${userState.users.length} members match “${term}”.`
              : `All ${count} members.`
          }}
        </p>
      </section>

      ${() => results().length
        ? html`
            <div class="grid" data-cols="md2-3">
              ${() => results().map((user) => UserCard(user).key(user.id))}
            </div>
          `
        : html`
            <div class="alert q-panel" data-tone="info">
              <p class="alert__title">No matches</p>
              <p class="alert__text">Nobody on the team matches “${() => urlTerm()}”.</p>
            </div>
          `}
    </div>
  `
}

export default SearchPage
