// Basecoat in a Quiver app. Its JavaScript watches the DOM and sets up components
// as Arrow renders them, on every navigation.
import { watch } from '@arrow-js/core'
import 'basecoat.js'
import './stepper.js'
import { themeState } from '../components/ThemeSwitcher.js'

// Quiver's dark switch is data-mode, Basecoat's is the .dark class.
watch(() => { document.documentElement.classList.toggle('dark', themeState.mode() === 'dark') })

/**
 * Shows a Basecoat toast (the toaster is in index.html).
 * @param {{ category?: 'success' | 'error' | 'warning' | 'info', title: string, description?: string }} options
 */
export function toast(options) {
  /** @type {any} */ (document.getElementById('toaster')).toast(options)
}
