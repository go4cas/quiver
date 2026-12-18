# Tutorial: an app in five minutes

Build a small Quiver app with Vite: a home page, a page per user, links between them, a shared layout, and data from an API. Each step adds one file. You need [Bun](https://bun.com) 1.4.4+ (or Node.js 22.12+ with npm) and a browser with the [Navigation API](./routing#browser-support).

## 1. Create the app

```bash
mkdir my-app && cd my-app
bun add @go4cas/quiver @arrow-js/core arrow-use
bun add -d vite
```

`@arrow-js/core` is Quiver's only peer dependency: install it yourself, so the app and Quiver share one copy. With npm, use `npm install` and `npm install -D` instead.

Add three files. `vite.config.js` turns on Quiver's plugin, which reads your `src/` folder:

```js
// vite.config.js
import { defineConfig } from 'vite'
import quiver from '@go4cas/quiver/vite'

export default defineConfig({
  plugins: [quiver()],
})
```

`index.html` is the page the app mounts into:

```html
<!-- index.html -->
<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <title>My app</title>
  </head>
  <body>
    <div id="app"></div>
    <script type="module" src="/src/main.js"></script>
  </body>
</html>
```

`src/main.js` starts the app. `quiver:app` is the module the plugin builds from your folders:

```js
// src/main.js
import { createApp } from '@go4cas/quiver'
import app from 'quiver:app'

await createApp(app, { target: '#app' })
```

## 2. Add a home page

Every file in `src/pages/` is a route. `index.js` is `/`:

```js
// src/pages/index.js
import { html } from '@arrow-js/core'
import { url } from '@go4cas/quiver'

export default function Home() {
  return html`
    <h1>Home</h1>
    <ul>
      <li><a href="${url('/users/1')}">User 1</a></li>
      <li><a href="${url('/users/2')}">User 2</a></li>
    </ul>
  `
}
```

Run `bunx vite` and open <http://localhost:5173>. Links are plain `<a>` tags: Quiver catches the click, so there is no `@click` handler to write. `url()` adds the base path if you later serve the app under one ([base paths](./routing#base-path)).

## 3. Add a page per user

A file name in square brackets is a parameter. `src/pages/users/[id].js` serves `/users/1`, `/users/2` and so on:

```js
// src/pages/users/[id].js
import { html } from '@arrow-js/core'
import { useRoute } from '@go4cas/quiver'

export default function User() {
  const route = useRoute()
  return html`<h1>User ${() => route.params().id}</h1>`
}
```

Click **User 1**. The new page appears without a reload, and Back works as usual. Slots that read changing values are functions (`${() => …}`), so Arrow updates them ([Arrow.js rules](./components)).

## 4. Share a layout

A file in `src/layouts/` is a layout, and `default.js` wraps every page that doesn't name another one:

```js
// src/layouts/default.js
import { html } from '@arrow-js/core'
import { url } from '@go4cas/quiver'

export default function DefaultLayout(content) {
  return html`
    <nav><a href="${url('/')}">Home</a></nav>
    <main>${content}</main>
  `
}
```

Both pages now have the same navigation bar. A page picks another layout with `export const meta = { layout: 'menu' }` and a `src/layouts/menu.js` ([layouts](./layouts)).

## 5. Fetch data

`useFetch` from `arrow-use` loads JSON and gives you `loading()`, `error()` and `data()` as reactive getters. Replace the user page:

```js
// src/pages/users/[id].js
import { html } from '@arrow-js/core'
import { useRoute, useMeta } from '@go4cas/quiver'
import { useFetch } from 'arrow-use'

export default function User() {
  const id = useRoute().params().id
  const user = useFetch(`https://jsonplaceholder.typicode.com/users/${id}`)
  useMeta({ title: () => user.data()?.name ?? 'User' })

  return html`
    <h1>${() => user.data()?.name ?? `User ${id}`}</h1>
    <p>${() => (user.loading() ? 'Loading…' : user.error() ? 'Could not load this user.' : user.data()?.email)}</p>
  `
}
```

Each user is a different path, so Quiver renders the page afresh for each one, and the request is aborted if you leave before it finishes. `useMeta` sets the tab's title.

## What you have

```
my-app/
├── index.html
├── vite.config.js
└── src/
    ├── main.js
    ├── layouts/
    │   └── default.js
    └── pages/
        ├── index.js
        └── users/
            └── [id].js
```

Next:

- Guard pages with [middleware](./middleware): a `_middleware.js` in a folder guards every page in it.
- Add a menu, toasts, a theme and forms from the [recipes](/recipes/), copied into your `src/`.
- Keep shared [state](./state) in `src/state/`, and test it as the [testing guide](./testing) shows.
- See it all together in the [starter](./getting-started#start-from-the-starter), or try the [live demo](https://go4cas.github.io/quiver/demo/).
