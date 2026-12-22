import { html } from '@arrow-js/core'
import { url, useRoute } from '@go4cas/quiver'
import { ThemeSelector, ThemeToggle } from '../components/ThemeSwitcher.js'

/** @param {import('@arrow-js/core').ArrowRenderable} content */
export default function DefaultLayout(content) {
  const route = useRoute()
  /** @param {string} path @param {string} label */
  const link = (path, label) =>
    html`<a href="${url(path)}" aria-current="${() => (route.path() === path ? 'page' : false)}">${label}</a>`
  return html`
    <header class="site-header">
      <nav class="tabs" aria-label="Main">
        ${link('/', 'Components')}
        ${link('/ai', 'AI')}
        ${link('/add-ons', 'Add-ons')}
      </nav>
      ${ThemeSelector()}
      ${ThemeToggle()}
    </header>
    <main class="page">${content}</main>
  `
}
