---
layout: home

hero:
  text: Build complete Arrow.js apps. Keep them small.
  tagline: File-based routing, layouts, middleware and reactive utilities for Arrow.js, in plain JavaScript with Vite, Bun or native browser modules. Core is about 7 KB gzipped, with one peer dependency and no required CSS.
  actions:
    - theme: brand
      text: Get Started
      link: /guide/getting-started
    - theme: alt
      text: Live demo
      link: https://go4cas.github.io/quiver/demo/
    - theme: alt
      text: API reference
      link: /api/
    - theme: alt
      text: Examples
      link: /examples

features:
  - title: Drop-in router
    details: "@go4cas/quiver adds routing on the Navigation API, query and hash state, layouts, guards and middleware, afterEach/onError hooks, provide/inject and useMeta to any Arrow.js app. Thirteen exports, about 7 KB gzipped, one peer dependency, no CSS."
    link: /api/core
  - title: Folder conventions, any build
    details: A file in src/pages/ is a route, a file in src/layouts/ is a layout, and src/middleware/, src/views/ and app.config.js do what their names say. The Vite plugin, the Bun plugin and the quiver CLI read them the same way, so the same app works with Vite, Bun.build or no bundler at all.
    link: /guide/app-config
  - title: Base paths
    details: Serve the app under a sub-path. Every path your code sees is base-relative, url() adds the base for hrefs, and links outside the base load normally.
    link: /guide/routing#base-path
  - title: arrow-use composables
    details: useFetch, useStorage, useMediaQuery, useEventListener, useDebounce and useAsyncState for any Arrow app, with or without Quiver. Getters plus stop(), released automatically when the component() that owns them unmounts or the Quiver page that calls them is left.
    link: /arrow-use/
  - title: Copy-in recipes
    details: Theme tokens, toasts, a theme switcher, layouts, loading and error views, Link, useForm and hmrState. You copy them into your components/, layouts/, views/ and styles/ folders and own them; /add-* commands do it for you.
    link: /recipes/
  - title: Starter app
    details: A full app with five themes in plain CSS on a --q-* token contract, unit, e2e and screenshot tests, and AGENTS.md for AI assistants. bunx degit go4cas/quiver/starter my-app.
    link: /guide/getting-started#start-from-the-starter
---

## A page is a file

```js
// src/pages/users/[id].js
import { html } from '@arrow-js/core'
import { useRoute } from '@go4cas/quiver'

export default function User() {
  const route = useRoute()
  return html`<h1>User ${() => route.params().id}</h1>`
}
```

Visiting `/users/42` renders **User 42**. Add a file to `src/layouts/` for shared chrome, a `_middleware.js` to guard a folder, and `arrow-use` for data. The [tutorial](/guide/tutorial) builds a small app this way in five minutes, and the [live demo](https://go4cas.github.io/quiver/demo/) is the [starter](/guide/getting-started#start-from-the-starter), running.

Quiver's router is built on the Navigation API: Chrome and Edge 102+, Safari 26.2+, Firefox 147+, with no fallback ([browser support](/guide/routing#browser-support)).

