# Migrating from 2.x

Quiver 2.x was a starter template: you scaffolded it with `degit go4cas/quiver my-app` and owned everything, framework included, under `src/framework/`. Quiver 3 splits that into a package you install and code you copy:

| 2.x | 3.x |
|---|---|
| `src/framework/` (router, context, meta, `createApp`) | the `@go4cas/quiver` package |
| `src/state/routerState.js`, `src/composables/useRoute.js`, `useRouter.js` | `useRoute()`, `useRouter()` from `@go4cas/quiver`; router state is private |
| `src/composables/useFetch.js` | `useFetch` from the `arrow-use` package |
| `src/composables/useForm.js`, `useToast.js`, `src/state/toastState.js`, `src/utils/hmrState.js` | the `useForm`, `toasts` and `hmrState` recipes, installed into `src/composables/` and `src/components/` |
| `src/components/Link.js`, `ToastContainer.js`, `ThemeSelector.js`, `ThemeToggle.js`, `LoadingCard.js`, `ErrorCard.js` | the `link`, `toasts`, `theme-switcher` and `views` recipes (`LoadingView`, `ErrorView`) |
| `src/layouts/BasicLayout.js`, `MenuLayout.js` | the `layouts` recipe: `src/layouts/default.js`, `src/layouts/menu.js` |
| `src/state/uiState.js` | `themeState` in the `theme-switcher` recipe |
| Tailwind CSS with `@theme` tokens | plain CSS on the `--q-*` token contract (the `theme` recipe) |
| `/add-*` commands in `.claude/commands/` | the Quiver Claude Code plugin |
| `bunx degit go4cas/quiver my-app` | `bunx degit go4cas/quiver/starter my-app` |

The 2.x template stays available at `bunx degit go4cas/quiver#v2.1.0 my-app`.

## Two ways to migrate

**Start fresh and move your code in.** For an app that is mostly pages, stores and components, this is usually quicker: scaffold the 3.x starter, then copy over `src/pages/`, `src/state/` (minus the 2.x built-ins), `src/components/` (minus the ones that became recipes) and your tests, and fix imports as below.

**Upgrade in place.** The steps below, in order. Run `bun run typecheck` after each: most breakages show up as unresolved imports.

## 1. Install the packages

```bash
bun add @go4cas/quiver arrow-use
```

Delete `src/framework/`, `src/state/routerState.js`, `src/composables/useRoute.js`, `src/composables/useRouter.js` and `src/composables/useFetch.js`.

## 2. Copy in the recipes

Install what your app used, with the Claude Code plugin (`/add-layout menu` brings `theme`, `link`, `toasts` and `theme-switcher`; then `/add-component views`, `/add-composable useForm`, `/add-composable hmrState`) or by hand ([installing a recipe](/recipes/#installing-a-recipe)). Then delete the 2.x copies: `src/components/{Link,ToastContainer,ThemeSelector,ThemeToggle,LoadingCard,ErrorCard}.js`, `src/composables/{useForm,useToast}.js`, `src/state/{toastState,uiState}.js`, `src/utils/hmrState.js` and `src/layouts/{BasicLayout,MenuLayout}.js`.

If you changed any of those files, carry your changes over to the installed recipe files. `BasicLayout` is now `src/layouts/default.js`, so pages that named `layout: 'basic'` drop the key, and `MenuLayout` is `src/layouts/menu.js`.

## 3. Rewrite `main.js` and the Vite config

2.x:

```js
import { provide, createApp } from './framework/index.js'
import { initRouter } from './framework/router.js'

provide('app', { name: 'Acme', tagline: 'Internal tools' })
await initRouter()
createApp()
```

3.x:

```js
// src/main.js
import './style.css'
import { createApp } from '@go4cas/quiver'
import app from 'quiver:app'

await createApp(app, { target: '#app', base: import.meta.env.BASE_URL })
```

```js
// src/app.config.js
export default {
  app: { name: 'Acme', tagline: 'Internal tools', logo: '/logo.svg' },
}
```

```js
// vite.config.js
import { defineConfig } from 'vite'
import quiver from '@go4cas/quiver/vite'

export default defineConfig({ plugins: [quiver()] })
```

- The Vite plugin reads `src/` and serves the whole app as `quiver:app`: the routes from `src/pages/` (with the same file rules as 2.x), the layouts in `src/layouts/`, the views in `src/views/` and `app.config.js` ([app structure](./app-config)). Add `"@go4cas/quiver/client"` to `compilerOptions.types` in `jsconfig.json`.
- `createApp()` renders straight into `target` with no wrapper `<div>`, and replaces whatever the target held.
- The values you passed to `provide()` move to `app.config.js`, one key each.
- The sidebar links of the menu layout come from each page's `meta: { nav: { label, order } }` now, instead of being hard-coded in the layout.
- For a step-by-step startup instead (`provide()`, `await initRouter()`, `createApp({ target, layouts })`), see [manual setup](./manual-setup).

## 4. Fix imports

| 2.x import | 3.x import |
|---|---|
| `from '../framework/index.js'`, `'../framework/router.js'` | `from '@go4cas/quiver'` |
| `import { routerState } from '../state/routerState.js'` | `const route = useRoute()`: `route.path()`, `route.params()`, `route.status()`, `route.meta()` |
| `from '../composables/useRoute.js'`, `useRouter.js` | `from '@go4cas/quiver'` |
| `from '../composables/useFetch.js'` | `from 'arrow-use'` |
| `from '../composables/useToast.js'`, `'../state/toastState.js'` | `from '../components/Toasts.js'` |
| `from '../composables/useForm.js'` | unchanged: the recipe installs there |
| `from '../utils/hmrState.js'` | `from '../composables/hmrState.js'` |
| `from '../components/Link.js'` | unchanged: the recipe installs there |
| `uiState.theme = 'glass'`, `uiState.mode = 'dark'` | `themeState.setTheme('glass')`, `themeState.setMode('dark')`; read with `themeState.theme()`, `themeState.mode()` |
| `LoadingCard`, `ErrorCard` | `src/views/loading.js` and `src/views/error.js`, which `createApp` picks up |

## 5. Replace Tailwind classes

3.x has no Tailwind. Markup uses plain classes, styled in a CSS file beside each component on the `--q-*` tokens ([Components](./components#styling-a-component), [Theming](./theming)). Token names map directly: `bg-surface-raised` → `background-color: var(--q-color-surface-raised)`, `rounded-panel` → `border-radius: var(--q-radius-panel)`, `shadow-panel` → `box-shadow: var(--q-shadow-panel)`.

To keep Tailwind instead, add it back yourself and expose the tokens to it ([Using Tailwind](./tailwind)). The recipes stay plain CSS either way.

## 6. Check behaviour changes

Most apps need nothing here, but these changed:

- **`go()` and redirects keep the query and hash.** 2.x dropped them. A guard that returns `'/login?next=/admin'` now lands there with the query.
- **Cancelling a navigation keeps the URL.** A guard returning `false` puts back the previous URL with its query and hash, without reloading the page.
- **Reloads are real reloads.** The router no longer intercepts `location.reload()`, `navigation.reload()`, the browser's reload button or Vite's full reload: they load the document again. Only the error view's `retry()` re-runs the route in place.
- **Errors reach the error view.** Guard, load and render errors all render the `error` view, which receives `{ message, error, retry }`; report them with `onError()`. 2.x's error card ignored retry.
- **Unknown layouts render bare.** A page whose `meta.layout` isn't registered renders without a layout and logs a warning, instead of falling back to the default layout.
- **Startup mistakes throw**: `createApp()` before `await initRouter()`, a second `initRouter()` or `createApp()` without `destroy()`, a missing target, `go()` before `initRouter()`.
- **`useFetch().data()` returns plain JSON**, not a reactive proxy of it. Mutating that object no longer re-renders: call `refetch()`, or copy the data into your own `reactive()`.
- **Theme mode follows the system** until the user picks one, and nothing is written to `localStorage` until then. The stored `ui-theme` and `ui-mode` values from 2.x are read as before.
- **Toasts leave when their exit animation ends**, not after a fixed 200 ms, and `dismiss()` returns a promise.
- **Form POSTs and downloads** are left to the browser.
- **`Link` has no click handler**: it is a plain `<a href>`, so Cmd/Ctrl/middle-click open a new tab. Remove any `@click="${() => go(…)}"` from your own links for the same reason.
- **Files starting with `_` or `.` in `src/pages/` are no longer routes**, and a nested `not-found.js` or two files for one route are a build error instead of being silently dropped.

## 7. Know the cleanup caveat

In 2.x and 3.0, a page inside a layout never got `onCleanup`, on navigation or on `destroy()`. Since 3.1, Quiver renders each page and its layout inside a cleanup scope, so `onCleanup` and `arrow-use` composables called in the page or layout function are cleaned up. Arrow 1.0.6 still runs `onCleanup` only for a component that is itself the value a slot drops, so a `component()` nested inside a page's template gets none: stop what it starts yourself ([troubleshooting](./troubleshooting#cleanup-never-runs)).

## New in 3.0

Things you can adopt once you've migrated:

- [Base paths](./routing#base-path): `initRouter({ base })` and `url()` to serve the app under a sub-path
- [`afterEach` and `onError`](./routing#hooks) for analytics and error reporting
- [`destroy()`](/api/core#destroy) to tear the app down and start it again
- [`useStorage`, `useMediaQuery`, `useEventListener`](/arrow-use/) from `arrow-use`
- [Bun and no-build setups](./getting-started#add-quiver-to-an-app) with the same pages
- [`.d.ts` types](/api/) for TypeScript and JSDoc consumers

## From 3.1 to the 3.2 conventions

3.2 changes nothing a 3.1 app relies on: the startup in `main.js` and `quiver:routes` keep working ([manual setup](./manual-setup)). To move to the folder conventions:

1. **Layouts.** Move each layout to `src/layouts/<name>.js` as the default export, and name the one pages get without `meta.layout` `default.js`. A page that named that layout drops the key. Delete `src/layouts/index.js`.
2. **Views.** Move the loading and error views to `src/views/loading.js` and `src/views/error.js`, as default exports.
3. **Config.** Move each `provide(key, value)` from `main.js` into `src/app.config.js` (`export default { key: value }`). For `'nav'`, either keep the list there or give each page `meta.nav: { label, order }`.
4. **Guards.** A `beforeEach` that guards a group of routes can become `src/pages/<folder>/_middleware.js`, and one that guards everything can become a file in `src/middleware/` ([middleware](./middleware)). `beforeEach` still works.
5. **Recipes.** The recipes now install by role ([recipes](/recipes/#installing-a-recipe)). Move the files out of `src/quiver/`: `theme/*` to `styles/`, `toasts`, `theme-switcher` and `link` to `components/` under PascalCase names (`toasts.js` and `toasts.css` become `Toasts.js` and `Toasts.css`, `theme-switcher.*` becomes `ThemeSwitcher.*`, `link.js` becomes `Link.js`), `useForm` and `hmrState` to `composables/`, and the layouts and views as in steps 1 and 2. Then fix the imports and the `@import` lines in `style.css`. You can also keep `src/quiver/` as it is, since Quiver doesn't read it.
6. **`main.js`.** Replace the startup with `await createApp(app, { target: '#app', base: import.meta.env.BASE_URL })` and `import app from 'quiver:app'`.

### Recipes copied from 3.2.0

Copies keep working, since a recipe in your app never changes on an upgrade. Two things differ from the 3.2.1 recipes:

- **File names.** The component recipes' files are PascalCase, like your own components: `components/link.js` is `Link.js`, `toasts.js` and `toasts.css` are `Toasts.js` and `Toasts.css`, and `theme-switcher.js` and `.css` are `ThemeSwitcher.js` and `.css`. To match, rename yours and fix the imports and the `@import` lines in `style.css`.
- **`Link`'s active state.** `aria-current="page"` is now only on the current page's own link. A link to a section above it (`/users` on `/users/42`) gets `data-active="section"` instead, and the current page's link `data-active="page"`. If your CSS styles `[aria-current="page"]` to highlight a parent section, style `[data-active]` instead (the layouts recipe's `layouts.css` does).

The [CHANGELOG](https://github.com/go4cas/quiver/blob/main/CHANGELOG.md) lists the other recipe fixes, such as `useForm`'s deep snapshot of the values.

## From 3.2 to 3.3

Update both packages: `@go4cas/quiver` `^3.3.0` and `arrow-use` `^0.2.0`. No export is removed or renamed, and nothing in `main.js` or the folder conventions changes. Two behaviours do:

- **A query-only navigation keeps the page.** Going from `/posts?page=1` to `/posts?page=2`, or to a new `#fragment`, runs the guards and `afterEach` but no longer loads and remounts the page: its local state, `onCleanup` callbacks, `useMeta` watchers, focus and scroll position stay. A page that read `location.search` once in its body and counted on the remount to read it again now shows the old value: read [`useRoute().query()`](./routing#query-and-hash) inside a `() =>` slot, a `watch()` or a `useFetch` URL function instead. A change of path or param still remounts.
- **A guard that returns the path being navigated to no longer ends the guards.** Before, `return to` (or a redirect to the same path) skipped the guards and middleware after it, a section's `_middleware.js` included, and dropped a query it added. Now the later guards run, and a query or fragment it adds is navigated to. If a guard returned `to` to skip later checks, return nothing instead; it never skipped them on purpose.

New things to adopt:

- [`useRoute().query()` and `hash()`](./routing#query-and-hash), `go(path, { replace: true })`, and `go('?page=2')` relative to the current page
- From `arrow-use` 0.2.0: a function as [`useFetch`](/arrow-use/useFetch)'s URL, which refetches when it changes, [`useDebounce`](/arrow-use/useDebounce), [`useAsyncState`](/arrow-use/useAsyncState), and `supported()` on `useFetch`, `useStorage` and `useMediaQuery`

An app made from the starter that runs Vitest on Bun (its `bunfig.toml` has `[run] bun = true`) should keep `jsdom` at `~31.0.1`: jsdom 31.1 and later fail to start under Bun's built-in `undici`, and every jsdom test fails ([troubleshooting](./troubleshooting#undiciinterceptors-decompress-is-not-a-function-in-unit-tests)). Starters from 3.3 on declare it that way.
