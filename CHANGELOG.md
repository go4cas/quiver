# Changelog

All notable changes to Quiver are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

### Added

- `examples/basecoat`: Basecoat UI as the component library of a Quiver app, with its variables set from the `--q-*` tokens so it follows all five themes in light and dark, plus an AI chat page on Arrow state and three add-on components (status badges, a timeline, a stepper). Runs in `test:e2e` (ports 5187 and 5197) and `pack:try`. No package changes

## [3.3.0] - 2026-12-18

Published as `@go4cas/quiver` 3.3.0 and `arrow-use` 0.2.0 (N291). Query and hash state with same-page navigations (TECH-SPEC §13), three arrow-use additions for search as you type and other async work, and a fix for guards that return the path being navigated to (N250). The 3.2.2 patch planned for that fix ships here instead. No export is removed; `@go4cas/quiver` still has 13. The starter depends on `^3.3.0` and `arrow-use` `^0.2.0`; the examples keep their ranges.

### Added

- Starter (3.3, TECH-SPEC C-90): a Search page, `src/pages/search.js` (menu link "Search"), that filters the team by `?q=`. The box reads its value from `useRoute().query()`, typing writes `?q=` with `go(…, { replace: true })` through `useDebounce`, and the page stays mounted, so the box keeps focus; a reload restores the filter, Back leaves the page instead of undoing keystrokes, and the Search link clears the term. `matchUsers()` in `src/state/userState.js` does the matching. E2E tests in both projects, unit tests for `matchUsers()`, and two screenshot states (`search`, `search-empty`). The Posts and Toasts links move one place down
- `@go4cas/quiver` (3.3, TECH-SPEC §13, C-80…C-83): `useRoute().query()` returns a new `URLSearchParams` for the current URL's query on every call, and `useRoute().hash()` its fragment with the `#` (or `''`). Both are reactive and update when a navigation commits; `hash()` also follows a fragment link the browser handles itself. No new export
- `@go4cas/quiver` (3.3, C-83, N282): `go(path, { replace: true })` replaces the current history entry instead of pushing one (`useRouter().go` too; new `GoOptions` type). A `go()` path that starts with `?` or `#` is relative to the current URL, as in an `href`: `go('?page=2')` stays on the page
- `arrow-use` (0.2.0, N260): `useFetch` accepts a function as its URL (`useFetch(() => (term ? '/api/search?q=' + term : null))`). It is read inside Arrow's `watch`: when a `reactive()` value it reads changes and the URL differs, the request in flight is aborted and the new URL is fetched; `null`, `undefined` or `''` requests nothing, and a function that throws sets `error()`. A string URL works as before
- `arrow-use` (0.2.0, N260): `useDebounce(source, { delay = 300 })` → `{ value(), flush(), stop() }`, a debounced copy of a reactive value, for search as you type
- `arrow-use` (0.2.0, N260): `useAsyncState(task, initial, { immediate = true })` → `{ data(), loading(), error(), execute(), reset(), stop() }`, any async `task(signal)` with `useFetch`'s rules: a new run aborts the previous one's signal, a superseded run never writes, failures become `error()` messages and `execute()` never rejects
- `arrow-use` (0.2.0, N260): `useFetch`, `useStorage` and `useMediaQuery` return `supported()`, whether the browser API they wrap exists, so a fallback value can be told apart from a real one
- TECH-SPEC U-12 (function inputs, read inside `watch`) and U-13 (`supported()`), and §8.2 with the 0.2 signatures. The arrow-use example has a debounced search and a `useAsyncState` task, with e2e tests; the docs have a page for each new composable

### Fixed

- Guards and middleware (N250): a guard that returns the path being navigated to no longer ends the guard chain. Before, the guards after it were skipped, so a global guard or `beforeEach` returning `to` let a navigation past a section's `_middleware.js` (an auth check included), and a same-path redirect that added a query (`/posts?page=1` while going to `/posts`) was let through with the query dropped. Now the later guards run; a return that adds or changes a query or fragment navigates to that URL (one redirect hop) and runs the guards again there. A bare path keeps the URL's own query and fragment, so a guard that sends everyone to `/login` still reaches `/login`, query included

### Changed

- Router (3.3, C-84…C-88, N280, N283): a navigation that changes only the query or hash keeps the page. Guards and middleware still run (`from` equals `to`) and `afterEach` fires once, but the page module isn't loaded again, the loading view doesn't show, and the page and its layout stay mounted with their state, `onCleanup` callbacks and `useMeta` watchers. Focus and the scroll position are kept too; the page scrolls to a new fragment, and Back/Forward restore the position. Before, such a navigation remounted the page. A change of path or param, `retry()`, and a page in the error state still load and remount
- Repo (N271): Dependabot no longer proposes `@types/node` major updates. Core type-checks its Node code against the 22.x types, matching its Node 22.12 minimum
- Starter and workspace (N270): `jsdom` `~31.0.1` (was `^31.0.0`) and `vitest` `^5.1.2`. jsdom 31.1 and later fail to start under Bun, which the starter's `bunfig.toml` runs Vitest on, so a fresh starter's `bun run test` failed on every jsdom test; Dependabot skips jsdom minor updates until Bun catches up
- Starter and `examples/vite` (N252): `vite` `^8.4.4`. The starter's Playwright config passes `--bypass-lock` to its two dev servers, because Vite 8.4's process lock otherwise refuses the second one
- Docs (N254): the docs site has a live demo of the starter at <https://go4cas.github.io/quiver/demo/>, built by `bun run docs:demo` and deployed with the docs
- Docs (N255): the home page leads with what you build and a page-as-a-file example, gives core's size and the supported browsers, and links the demo. A new five-minute [tutorial](https://go4cas.github.io/quiver/guide/tutorial) builds a Vite app with a page, a parameter page, a layout and `useFetch`
- Docs (N256): the components guide shows the HTML `popover` attribute for menus and popovers that close on an outside click or Escape, instead of an outside-click listener
- Docs (N251): core's size is given as measured, about 7 KB gzipped without Arrow (3.3.0: 7,059 B), instead of "a few hundred lines"; a repo test keeps it under 8 KB and the quoted figure within half a KB
- Claude Code plugin (N241): version 3.3.0 in `plugin.json` and `marketplace.json`, following core. It went to 3.2.1 after that release (it had stayed at 3.0.0, although its `/add-*` commands changed in 3.2.0 and 3.2.1), so `/plugin update` picks up the current commands; from now on the plugin's version follows core's (RELEASING.md). `/add-page` and `/add-feature` now point to `useRoute().query()`, `useDebounce` and `useAsyncState`
- Docs (3.3.0 docs audit, N290): the migration guide has a "From 3.2 to 3.3" section (query-only navigations keep the page, a guard returning `to` no longer ends the guards, arrow-use 0.2.0, the jsdom hold for starter copies); troubleshooting explains a page that doesn't follow a query-only change; the state guide treats the query as route state; the AI guide's rules and the `/add-page` and `/add-feature` commands point to `useRoute().query()`, `useDebounce` and `useAsyncState`; the routing guide's search example clears the query without leaving a bare `?`
- Starter visual tests (N292): the screenshots are taken with the menu header in normal flow and without its backdrop blur (`tests/visual/screenshot.css`, Playwright's `stylePath`), because the sticky header's text moved by a pixel between CI runs on mobile, failing a different state each time. The app is unchanged
- Docs (N242): `docs/api/client.md` explains why the virtual modules are named `quiver:app` and `quiver:routes` rather than `virtual:…`. The name was reviewed after 3.2.1 and kept (D42); nothing changes for apps

## [3.2.1] - 2026-11-12

Published as `@go4cas/quiver` 3.2.1; `arrow-use` stays 0.1.2 (no change since). Fixes from the external 3.2.0 code review and security audit (R32-01…R32-12, S32-01…S32-06), plus the PascalCase recipe file names (D45). No API changes. The starter, `examples/vite` and `examples/no-build` depend on `^3.2.1`.

### Fixed

- `@go4cas/quiver` (3.2.0 audit S32-01, N211): two section folders that are one section, either differing only in the parameter name (`pages/[id]/`, `pages/[slug]/`) or spelled two ways in Unicode, each with a `_middleware.js`, are now a scan error naming both files. Before, `quiver:app` held the section key twice and only one guard list ran. A convention folder that exists but can't be read (`middleware/`, a folder under `pages/`, `app.config.js`) is now an error instead of an empty folder; an absent one is still fine. A symbolic link to a `.js` file in `layouts/`, `middleware/` or `views/`, or a linked `_middleware.js`, is an error instead of being skipped. Same in the Vite plugin, the Bun plugin and `quiver app`
- `@go4cas/quiver` CLI (S32-03, N212): `quiver app --out` rejects `app.config.js` and a `pages/**/_middleware.js` (usage error, exit 2, with or without `--watch`), like the convention folders before. Both `quiver app` and `quiver routes` now replace an existing output file only when it is empty or starts with `// Generated by Quiver.` (every 3.x manifest does); any other file is left alone with a `[quiver] ` error and exit 1. The temporary file is created exclusively under a random name, so concurrent writers each leave a complete manifest
- `@go4cas/quiver` (R32-05, N210): the build-time `meta` reader finds the real top-level `export const meta =` with a small tokenizer. A commented-out `meta`, or one in a string, template, regular expression or block, no longer supplies the menu link; comments between the declaration's tokens work; a literal followed by more expression (`{ … }.nav ? a : b`, `{ … } || x`) is unreadable instead of read as its first object; `export let`/`var meta` and `export { meta }` are unreadable. The "meta is not a plain literal" warning now looks for `nav`/`layout` in the initializer only, not in the rest of the file
- `@go4cas/quiver` Vite plugin (R32-06, N213): editing a page so that it names an unknown layout prints the warning in the terminal at once, without a reload; a warning that stays is not printed again, on edits or on the reload after a `meta.nav` change; a scan overtaken by a newer one reports nothing. `quiver app --watch` prints each warning once while it stays, too
- Router (R32-01, N201): a navigation a guard cancels no longer loses history. Where the browser has the Navigation API's precommit handlers (Chromium), the guards for a link click, `go()` or a replace run before the navigation commits, so a cancel leaves the URL, every history entry and the current position as they were (after going Back, the Forward entries stay), and a guard redirect commits once, at its target. Elsewhere, and for Back/Forward, the entry commits first and a cancel moves back, as before. In every browser, a cancel now keeps a fragment the browser set itself (`#top`, `location.hash`) instead of going back to the entry before it
- `createApp(app, options)` (R32-02, N202): a startup that fails after its router started, such as an error view that throws while mounting, now stops that router again and empties the target, so a retry on the same target works without `destroy()`. Guards, hooks and keys provided before it are kept, as C-74 says
- `createApp(app, options)` (R32-03, N203): a startup that `destroy()` interrupts rejects with `createApp(): destroy() was called before this app mounted, so it was abandoned.` and no longer removes config keys a newer app provided, even when the values are equal: undoing a `provide()` now checks who wrote the key, not what the value is
- Pages that return a `component()` (R32-04, N204): events passed as the component call's second argument reach it again (`emit` was a no-op), with and without a layout
- Guard redirects (S32-02, N205): a redirect is parsed once, against the document's base URL, and the router checks and navigates to that parsed URL; its path is the one the next guards see
- `initRouter({ middleware })` (R32-08, N206): a hole in a `global` or section guard array is rejected at startup with its index, instead of failing as an undefined guard during navigation
- Link recipe (audit S32-02, N220): the policy now applies to the URL the browser resolves. Link parses the `href` it renders against `document.baseURI`; a path must land on this origin inside the app's base, and an absolute URL's parsed scheme must be `http(s):`, `mailto:` or `tel:`. A target such as `\evil.example` or a tab before `/evil.example`, which passed the old string check and became `//evil.example` at the root base, now renders without an `href`
- Link recipe (audit R32-07, N220): the active state compares canonical segments, the way the router matches (percent-escapes decoded, Unicode NFC), so the generated menu link for `release notes.js` is current at `/release%20notes`; a query or hash in `to` no longer stops a match and external URLs are never active. `aria-current="page"` is set only on an exact match; the new `data-active` attribute (`page` or `section`) marks the current link and the links to sections above it, and the layouts recipe styles `[data-active]`, so the sidebar looks as before. An app styling `[aria-current="page"]` to highlight a parent section should switch to `[data-active]`
- useForm recipe (audit R32-09, N221): `validate` and `onSubmit` get one deep snapshot of the values that shares nothing with `form`, so an edit to a nested field during an async `validate` is neither submitted unvalidated nor lost (it stays for the next submit). Supported values are primitives and plain objects and arrays of them; anything else stops the submit with a message in `form.message`, and `submitting` is released
- Recipe installs (audit R32-11, N222): `recipes/README.md` ("Existing files"), the docs and the `/add-component`, `/add-composable`, `/add-layout` and `/add-theme` commands check every destination a recipe's `files` lists, copy only the missing ones and keep each existing file unless the owner asks to replace it. One existing file such as `src/layouts/menu.js` no longer counts as the whole recipe, so a custom `layouts/default.js` stays while `menu.js`, `layouts.css`, the required recipes, packages and CSS lines are still added

### Security

- CI (audit S32-05, N230): a release tag now runs the full check suite on the tagged commit before anything is staged on npm. The checks moved into a reusable workflow, `.github/workflows/checks.yml`, which `Tests` runs on pull requests and `main` and `Publish` runs on each release tag; the `stage` job needs it to pass. Dry runs still only pack. Check names are now `checks / unit`, `checks / audit`, `checks / e2e`, `checks / browsers`, `checks / pack` and `checks / screenshots`
- Repository settings (S32-05): `.github/settings/` holds the `main` ruleset (pull requests, the six checks), the release-tag ruleset (admins only) and the `npm` environment's tag policy, with the commands to apply them in RELEASING.md
- `bun run audit` (S32-04, N231): an accepted advisory that matches no locked version, or an exception naming a version the advisory doesn't match, now fails with a diagnostic instead of passing. The VitePress dev-server exceptions stay accepted until 2027-02-11
- Docs (S32-06, N232): the app-config and middleware guides say that `app.config.js`, layouts, views and middleware ship to the browser, and show a session checked on the server

### Changed

- Tests (R32-10, N214): the CLI tests use the canonical temp directory (macOS `/var` → `/private/var`) and wait for the child's streams to close before reading its output
- `bun run pack:try` (R32-12, N215): also builds `tests/packed/bun-app`, a small `quiver:app` app, with a real `Bun.build` (`splitting: true`) against the packed tarballs, and checks in Chromium at `/` and `/sub/app/` its layout, the navigation from `meta.nav`, a section guard, lazily loaded page chunks, and that a broken source folder fails the build with the scanner's message. `examples/bun` keeps the manual setup
- Recipes (D45, N200): component recipe files are PascalCase, like the app's own components: `link.js` → `Link.js`, `toasts.js`/`toasts.css` → `Toasts.js`/`Toasts.css`, `theme-switcher.js`/`theme-switcher.css` → `ThemeSwitcher.js`/`ThemeSwitcher.css`, in `recipes/` and where they install (`src/components/`). Recipe names, `/add-*` names and every export are unchanged. An app that already copied a recipe keeps working; to match, rename the files and fix the imports and the `@import` lines in `style.css`
- Starter: `src/components/` holds only PascalCase files (`Counter.js`, `UserCard.js`, `Link.js`, `Toasts.js`, `ThemeSwitcher.js`)
- Docs and both `AGENTS.md`: the file-name convention per folder (components PascalCase; composables and state camelCase; pages, layouts, views and middleware lower-case or kebab-case), in "App structure and config"; a new repo test, `tests/repo/naming.test.js`, checks the starter and the recipes
- Docs (3.2.1 docs audit, N240): the `/add-page` command no longer offers a `'basic'` layout or `createApp({ layouts })` registration, and `/add-layout` in the AI guide and the plugin README no longer says it registers a layout; the routing guide's `meta.layout` comment names `src/layouts/`, and its `Link` line and startup section, the app-structure guide and the Bun API page match 3.2.1 (`data-active`, what a failed `createApp(app, options)` undoes, `quiver:app` under Bun); the examples page no longer calls the no-build manifest hand-written; the workflow guide's final page keeps its `meta.nav`; the migration guide gives the PascalCase recipe file names and a "Recipes copied from 3.2.0" section (`aria-current` to `data-active`); the layouts recipe page lists its real aliases; and `README.md`, `CONTRIBUTING.md`, the starter trees, the troubleshooting Node note and the `link` registry description were brought up to date

## [3.2.0] - 2026-11-12

Published as `@go4cas/quiver` 3.2.0; `arrow-use` stays 0.1.2 (no change since). The conventions layer (D37–D44): an app's folders become one `quiver:app` module, and `createApp(app, options)` starts it. Every 3.1 app keeps working unchanged (N199).

### Added

- `@go4cas/quiver` (3.2, D37, D42): the virtual module `quiver:app`, served by the Vite and Bun plugins and written by a new `quiver app [--src] [--out] [--watch]` CLI command. It holds an app's whole source folder: the routes, `layouts/` (file name = layout name, D38), global `middleware/` and section `pages/**/_middleware.js` (D39), `views/loading.js` and `views/error.js`, the menu links from each page's literal `meta.nav` (D41), and `app.config.js`. A `meta` that can't be read, a misplaced `meta.nav` or an unknown `meta.layout` is a build warning (D43). `quiver:routes` and `quiver routes` are unchanged (TECH-SPEC S-50…S-66)
- `@go4cas/quiver`: a `srcDir` option (default `'src'`) on the Vite and Bun plugins; `dir` now defaults to `<srcDir>/pages`, which is `src/pages` as before
- `@go4cas/quiver`: the types `AppManifest`, `MiddlewareManifest` and `NavItem`, and `quiver:app` in `@go4cas/quiver/client`
- `@go4cas/quiver` (3.2, D39): `initRouter({ middleware })` takes `{ global?, sections? }`. After the `beforeEach` guards, global middleware runs on every navigation, then each section whose pattern is a prefix of the matched route's, outermost first; a section guard runs before the page's chunk loads, and a not-found path runs global middleware only. Each behaves like a `beforeEach` guard (cancel, redirect, `onError` with `phase: 'guard'`), and `destroy()` clears it (TECH-SPEC C-70…C-72)
- `@go4cas/quiver` (3.2, D40): `createApp(app, options)`, an async form that takes the `quiver:app` manifest, provides its `config` keys and `nav`, starts the router with its routes and middleware, and mounts with its layouts and views (`options` can add layouts and override the views). It resolves to the `App`, and a failed call puts back what it provided so it can be retried. The one-argument `createApp(options)` is unchanged, and still has 13 exports (C-73…C-77)
- `@go4cas/quiver`: the type `AppOptions`
- Docs (3.2): guide pages for the app structure and `app.config.js`, middleware, and a "Manual setup" page for the step-by-step startup (C-76); every other guide, the API page, the recipe pages and both `AGENTS.md` now teach `createApp(app, options)` with `quiver:app`, and the migration guide has a "From 3.1 to the 3.2 conventions" section

### Changed

- Recipes (3.2, D44): recipes install by role instead of into `src/quiver/<name>/`. `files` in `recipes/index.json` is now a map from each file to its place under `src/`: `styles/` (theme), `components/` (link, toasts, theme-switcher), `composables/` (useForm, hmrState), `layouts/` and `views/`. Imports between recipes are rewritten to the installed places; `recipes/README.md` and the `/add-*` commands say how. An app that already has recipes in `src/quiver/` keeps working, since Quiver doesn't read that folder
- Recipes (3.2): the `layouts` recipe is now two files with a default export each, `default.js` (the centred card, formerly `BasicLayout`, layout name `basic`) and `menu.js` (`MenuLayout`), and no `layouts` map; the `views` recipe is `loading.js` and `error.js` (formerly `LoadingView`, `ErrorView` in `views.js`). They install into `src/layouts/` and `src/views/`, where `quiver:app` finds them. The menu layout reads `nav` built from each page's `meta.nav`
- Starter (3.2, D37–D44): `main.js` is one `await createApp(app, { target, base })` call with `quiver:app`; `app.config.js` holds `app` and `currentUser`; the sidebar comes from the pages' `meta.nav`; pages that used `layout: 'basic'` use the default layout; `src/quiver/` and `src/layouts/index.js` are gone. It looks and behaves the same (the screenshot baseline is unchanged)
- Examples (3.2): `examples/vite` uses `quiver:app` and `createApp(app, options)`, with its layout in `src/layouts/default.js`; `examples/no-build` uses a committed `src/app.gen.js` written by `quiver app` instead of the hand-written `src/routes.js`. `examples/bun` keeps the manual setup with `quiver:routes`
- Docs (3.2 release audit, N199): the Vite, Bun, client and CLI API pages, the API index, the routing and testing guides, the examples page, both READMEs and the root `AGENTS.md` now name `quiver:app` and `quiver app` beside `quiver:routes`; the Vite page's example uses `createApp(app, options)`; the layouts recipe's sign-out example puts `currentUser` in `app.config.js`
- The starter depends on `@go4cas/quiver` `^3.2.0`, and `examples/vite` and `examples/no-build` too, since they use `quiver:app`; `examples/bun` keeps `^3.0.0`

## [3.1.0] - 2026-11-11

Published as `@go4cas/quiver` 3.1.0 and `arrow-use` 0.1.2 (README only, no code change, N180, N181). Pages and layouts get a cleanup scope, the router is refactored per the audit (R14), and the router's browser suite runs in all three engines.

### Added

- `@go4cas/quiver`: the router's browser suite also runs in Firefox and WebKit, at `/` and under `/sub/app/`, from `bun run test:browsers` and a CI `browsers` job in the pinned Playwright image; it also checks the error `initRouter()` throws without the Navigation API (N155)

### Changed

- `@go4cas/quiver` (3.1): each page renders with its layout inside a cleanup scope, a private component keyed by path. `onCleanup` from `@arrow-js/core`, and every `arrow-use` composable, called in a page or layout function is cleaned up when the page is left (after the next navigation's guards pass), on `retry()` and on `destroy()`, inside a layout too; before, `onCleanup` there threw and composables were never stopped. A `component()` nested inside a page's template still gets no cleanup (Arrow 1.0.6). No new export (N160, N162, N163)
- `@go4cas/quiver` (3.1): a reactive value read in a page or layout body (outside a `() =>` slot) no longer renders the whole page again; only slots update (N161)
- Starter: the Posts page drops its `afterEach` workaround; `useFetch` aborts on its own when you leave the page or call `destroy()`. The starter depends on `@go4cas/quiver` `^3.1.0`, since it relies on that cleanup (N180)
- `@go4cas/quiver`, internal only: the manifest check and the page scanner share one set of route-pattern rules and collision checks (each keeps its own messages), and the router classifies guard results in one place for the initial load and in-app navigations, with each navigation's pending render errors and initial report kept on the navigation itself (audit R14, N170, N171). No API change and one timing difference: a navigation replaced by a newer one while its guards settle no longer acts on their result (cancel, redirect or error); new tests run one rule table against manual and scanned manifests, and the browser suite now covers startup redirects, `retry()` and `destroy()` during a load in all three engines

### Security

- Repo tooling, no package change: a `Publish` workflow can stage releases of `@go4cas/quiver` and `arrow-use` on npm from a release tag through trusted publishing (OIDC, no npm token), with provenance; the maintainer still approves each one on npmjs.com. It is switched on for this repository, so releases are staged from CI from now on; `RELEASING.md` has the setup, the release steps and the by-hand fallback

### Documentation

- Docs match the 3.1 page cleanup: the composables guide and the `useFetch`, `useEventListener`, `useMediaQuery` and arrow-use pages no longer tell you to call `stop()` yourself in a page inside a layout; `destroy()` in the routing guide and the package's `AGENTS.md` runs the page's cleanups and restores the host page's title and description; the `beforeEach` reference says a replaced navigation's guard result is ignored. `README.md` and `CONTRIBUTING.md` list `test:browsers`, `pack:types` and `audit`, and `RELEASING.md` makes CI publishing the default path (N175)
- `arrow-use` 0.1.2: the package README (shown on npm) says composables called in a Quiver 3.1+ page or layout function are cleaned up when the page is left, and its example follows Arrow rule 5. No code or types change (N181)

## [3.0.3] - 2026-11-11

Published as `@go4cas/quiver` 3.0.3 and `arrow-use` 0.1.1. Fixes from the external review and security audit of 3.0.2.

### Fixed

- `@go4cas/quiver`: a guard that cancels while another route is still loading no longer leaves the app stuck on the loading view; the page on screen, its URL and status come back. Guards get that page as `from`, and a superseded navigation calls no further guards (N126)
- `@go4cas/quiver`: cancelling a link click or Back/Forward no longer adds or rewrites a history entry, so Back after a cancelled click goes where it went before (N126)
- `@go4cas/quiver`: `await go()`, `retry()`, `back()` and `forward()` resolve after a guard's redirect target, its guards and hooks, or a cancel's rollback, have finished, instead of when the first navigation is replaced (N127)
- `@go4cas/quiver`: a page without a title or description no longer keeps the previous page's; every committed navigation, the not-found page and the error view get the host page's own back, and so does `destroy()` (N128)
- `@go4cas/quiver`: a guard redirect must be a base-relative path inside the app; an absolute URL (`https:`, `javascript:`, `//host`) or a path outside the base is a guard error instead of a navigation, also on the first load, where it used to make `initRouter()` throw. Quiver ignores an app's own Navigation API `info` that looks like its internal markers (N129)
- Docs: the no-bundler quickstart, the CLI reference and the no-build README name the scoped package when nothing is installed (`bunx --bun --package @go4cas/quiver@3 quiver routes`, `npm exec --package=@go4cas/quiver@3 -- quiver routes`); a bare `bunx quiver` / `npx quiver` fetched npm's unrelated `quiver` package
- Docs: the getting-started quickstarts produce a working app: the common setup has a mount element and a declared layout, the Bun section shows where `index.html` goes and how deep links are served, and the no-build section switches `main.js` to `routes.gen.js`
- Docs: type resolution is documented per entry point (the main entry also works under `node10` since 3.0.1), and the Vite page states the tested Vite range (8) instead of "any Vite"
- Node minimums are stated separately: `@go4cas/quiver` (CLI and plugins) on Node 22.12+, the workspace and the starter (Vitest with jsdom) on Node `^22.22.2 || ^24.15.0 || >=26.0.0`; CI's unit job runs on those minimums
- Example servers (`examples/bun`, `examples/no-build`, the arrow-use example, the recipes' e2e app) listen on `127.0.0.1` only, serve only the folders the page needs, answer malformed paths with 400, and refuse an unsafe `QUIVER_BASE`
- `arrow-use` `useStorage`: creating it no longer writes and removes a `__arrow-use__` probe key, which overwrote and deleted an app's own key of that name. Construction only reads, so a stored value now loads when the storage allows reads but not writes; a failed read, write or remove each falls back to memory on its own (N130)
- `arrow-use` `useFetch`: a non-`Error` thrown value (e.g. a `transform` that throws `null`) no longer makes `refetch()` reject with a `TypeError`; it becomes an `error()` message. An abort through a caller's `signal` with a custom reason is no longer reported as an error. A `transform` that calls `reset()`, `stop()` or `refetch()` no longer publishes its stale result (N131)
- `@go4cas/quiver`: pages whose names hold spaces or other Unicode (`release notes.js`, `café.js`) are reachable. The browser reports `/release%20notes`, and static segments used to be compared byte for byte with the literal key; they are now compared decoded and in Unicode NFC, so literal and percent-encoded keys both match, at the root and under a base, from the Vite plugin, the Bun plugin and `quiver routes`. A file name stored as NFD (older macOS) gives the same NFC route
- `@go4cas/quiver`: `initRouter()` rejects two keys that spell one route two ways (`/café`, `/caf%C3%A9`), and the scanner rejects `%` and `\` in page names, naming the file
- `quiver routes --watch`: a missing or unreadable pages folder prints one `[quiver] ` line and exits 1, instead of a stack trace; a watcher error does the same. Scans no longer overlap, so a burst of changes ends at the manifest for the folder's final state, and the file is replaced atomically through a temporary file. A scan error still leaves the last good manifest in place
- `useForm` recipe: a throwing or rejecting `validate` no longer leaves the form stuck in `submitting`; its message goes to `form.message` and the user can submit again. Each submit clears `submitted` and `message` first, and `validate` and `onSubmit` get the same snapshot of the values
- Starter: leaving the Posts page aborts its requests (from an `afterEach` registered in the page, since a page inside a layout gets no `onCleanup`)
- Core tarball: `prepack` copies each recipe's registry `files` and README, the same copy `recipes:sync` uses, so stray files in a recipe folder can't ship
- `/add-layout`: the scaffold adds the toast import and the `ToastContainer()` mount together, only when the toasts recipe is installed

### Added

- `@go4cas/quiver`: a Playwright suite on the real Navigation API (`packages/quiver/tests/browser/`, ports 5185 and 5195), run by `bun run test:e2e`
- `bun run pack:types` uses the Vite plugin inside Vite's `defineConfig()` and the Bun plugin inside a `Bun.build()` call typed by `@types/bun`, with `skipLibCheck: false`

### Security

- Repo tooling only, no package change: the docs toolchain resolves Vue 3.5.45 (was 3.5.33, GHSA-g2v6-rqmx-r4w6) and a single `source-map-js` 1.2.2 (was also 1.2.1, GHSA-68fv-2mgg-jv7q) through root `overrides`. VitePress 1.6.4's Vite 5.4.21 and esbuild 0.21.5 dev-server advisories are accepted until 2027-02-11 (NOTES N150)
- `bun run audit` and a CI `audit` job fail on any lockfile advisory not listed, unexpired and version-scoped, in `scripts/audit-exceptions.json`
- CI: the Pages deploy permissions are on the deploy job only; actions are pinned to commit SHAs and the Playwright image to its digest; checkouts don't persist credentials; the screenshot re-capture renders with a read-only token and a separate job, which installs and runs nothing, commits the PNGs (NOTES N151)
- `Link` recipe: `to` may be a path or an `http(s):`, `mailto:` or `tel:` URL; any other scheme (`javascript:`, `data:`…) and `//host` render without an `href`
- Starter: the sign-in page says it is a demo with no password check and no session; the layouts recipe documents what a real `signOut` must do (end the server session, clear client user state)

### Documentation

- Cleanup claims for `arrow-use` and pages are qualified for pages inside a layout, with the `afterEach` pattern in troubleshooting

## [3.0.2] - 2026-11-10

### Fixed

- `@go4cas/quiver`: the published types no longer name `NavigationResult`, which TypeScript 5.x's DOM lib doesn't have, so projects on TypeScript 5.x with `skipLibCheck: false` no longer get `TS2304: Cannot find name 'NavigationResult'` from `types/router.d.ts`. No runtime change

### Added

- `bun run pack:types` (CI `pack` job): type-checks both packed tarballs in fresh projects on TypeScript 5.9 and the repo's TypeScript with `skipLibCheck: false`

## [3.0.1] - 2026-11-10

### Fixed

- `@go4cas/quiver`: the `bin` path is written without a leading `./`, so `npm publish` no longer warns that it was invalid and removed
- `@go4cas/quiver/vite`: adding or removing a file the scanner skips (a name or folder starting with `_` or `.`, e.g. `pages/_parts/Card.js`) no longer invalidates `quiver:routes` and reloads the page in dev
- `@go4cas/quiver`: a top-level `"types"` field, so TypeScript projects on `moduleResolution: node10` (which ignores `exports`) find the main entry's types

## [3.0.0] - 2026-11-10

### Removed

- **Breaking:** Tailwind CSS. `tailwindcss`, `@tailwindcss/vite` and the Vite plugin are gone, and no markup uses utility classes. Apps built on the 2.x template that added their own Tailwind classes need Tailwind added back themselves, or the classes rewritten as plain CSS
- The `theme-glass:` / `theme-brutalist:` / `dark:` variants and the `--color-*`, `--radius-*`, `--shadow-*`, `--font-*` Tailwind theme tokens. `--font-ui` (never used) is dropped

### Added

- `"publishConfig": { "access": "public" }` in `@go4cas/quiver`, so the first publish of the scoped package is public without `--access public`
- A plain-CSS token contract of 27 `--q-*` custom properties in `src/styles/tokens.css` (colours, radii, shadows, font stacks), including the new `--q-color-on-brand` and `--q-font-body`, with the `[data-theme]` / `[data-mode]` override blocks
- `src/styles/base.css`, the reset that replaces Tailwind's preflight, and `src/styles/effects.css` for per-theme effects, all in the cascade layers `quiver.tokens`, `quiver.base`, `quiver.components`, `quiver.effects`. Unlayered app CSS beats them without `!important`
- Component CSS beside each component and layout (`q-` classes for the reusable ones), with state as attributes (`aria-current`, `aria-pressed`, `data-type`, `data-state`) and hook classes `q-panel`, `q-sidebar`, `q-header`, `q-accent` for theme effects
- Self-hosted fonts (Audiowide, Orbitron, Space Grotesk, VT323; latin woff2 with their OFL licences) instead of the Google Fonts request
- A visual-parity suite (`bun run test:visual`): every page state in 5 themes × 2 modes, desktop and mobile, 190 screenshots, run by a new `screenshots` CI job in the pinned Playwright image
- A repo test that fails if Tailwind reappears outside the changelog and the theming guide's layer-order note
- Repo tests that fail if core imports from the starter, if `starter/package.json` uses a `workspace:` range, or if core's typecheck config gains ambient types
- `initRouter({ base })`: apps can live under a sub-path. The base comes from the option, else the directory of `<base href>`, else `/`. Every path the app sees or passes (`go()`, guards, hooks, manifest keys, `useRoute().path()`) is base-relative, and navigations outside the base load normally
- `url(path)` for base-aware hrefs (query and hash kept; absolute URLs unchanged)
- `afterEach(fn)` and `onError(fn)` hooks. Guard, load and render errors all reach the error view, which now receives `{ message, error, retry }`
- `destroy()` (also `app.destroy()`) tears down the router, guards, hooks, context, meta watchers and the mounted app, so `initRouter()` + `createApp()` can run again
- Route manifests are validated (each mistake is a `TypeError` naming the key), and routes are sorted deterministically whatever the key order
- The starter runs under a sub-path with `QUIVER_BASE=/sub/app/`, and every e2e test also runs that way (`subpath` Playwright project)
- File-based routing as part of `@go4cas/quiver`: the Vite plugin `@go4cas/quiver/vite` and the Bun plugin `@go4cas/quiver/bun` serve the route manifest for `src/pages/` as the virtual module `quiver:routes` (`import routes, { notFound } from 'quiver:routes'`), and the `quiver routes [--dir] [--out] [--watch]` CLI writes it to `src/routes.gen.js` for any other setup. All three use one scanner with the 2.x file rules. The Bun plugin works with `Bun.build({ splitting: true })`, one chunk per page. In Vite dev, adding or removing a page reloads the browser with the new manifest
- Files and folders in `src/pages/` whose name starts with `_` or `.` are skipped, so pages folders can hold partials
- `@go4cas/quiver/client`: types for `quiver:routes`. Add it to `compilerOptions.types`, as with `vite/client`
- Three example apps, one per build mode, each with an e2e smoke test at `/` and under `/sub/app/` in CI: `examples/vite` (the `quiver()` Vite plugin, dev server and production build), `examples/bun` (`Bun.build` with `@go4cas/quiver/bun` and page splitting) and `examples/no-build` (no bundler: an import map for `@arrow-js/core` and `@go4cas/quiver`, one Arrow copy, a hand-written route manifest). The Bun and no-build examples set the base path with `<base href>` alone
- `arrow-use` 0.1.0, a composables package for any Arrow.js app (no Quiver needed) in `packages/arrow-use/`: `useFetch` (moved from the starter), `useStorage` (`localStorage`/`sessionStorage`, synced across tabs, memory fallback), `useMediaQuery` and `useEventListener`. Each returns getters plus `stop()`, cleans up when its `component()` unmounts, and can be imported outside a browser. Option and return types are exported too (`UseFetchReturn`, `UseStorageReturn<T>`, …). Includes a vanilla Arrow example with an import map and a smoke test
- `useFetch().stop()`: aborts the request in flight and ignores later `refetch()` calls
- Recipes: `recipes/` holds the opinionated pieces as copy-in code you own: `theme` (`tokens.css`, `base.css`, optional `effects.css` and fonts), `link`, `toasts`, `theme-switcher`, `useForm`, `hmrState`, `layouts` and `views`. Each has JS, CSS where it has styles, a README and tests; `recipes/index.json` lists their files, CSS order, dependencies and aliases. They ship inside the `@go4cas/quiver` tarball under `recipes/` (copied in at `prepack`, not in `exports`). `toasts`, `useForm` and `hmrState` import only `@arrow-js/core`, so plain Arrow apps can use them
- The Quiver Claude Code plugin (`plugins/quiver/`, installable with `/plugin marketplace add go4cas/quiver` and `/plugin install quiver@quiver`): the eight `/add-*` commands, now usable in any app. `/add-component`, `/add-layout`, `/add-theme` and `/add-composable` install the matching recipe from `node_modules/@go4cas/quiver/recipes/` (e.g. `/add-component toast` in a plain Arrow app gives it working toasts) and otherwise scaffold new code
- `AGENTS.md` and `llms.txt` ship inside `@go4cas/quiver` for agents working in apps; the starter's `CLAUDE.md` imports both from `node_modules`
- `views` recipe: `LoadingView`, and `ErrorView` with a **Try again** button that calls `retry()` (the starter's 2.x error card ignored it) and a **Go home** link
- `MenuLayout` reads its sidebar links from `provide('nav', [{ to, label }])`, and its logo, footer and sign-out from optional `logo`, `footer` (on `'app'`) and `signOut` (on `'currentUser'`), so apps configure it in `main.js` instead of editing it
- `.d.ts` files for every entry point, generated from the JSDoc at `prepack`: `@go4cas/quiver`, `@go4cas/quiver/vite` and `@go4cas/quiver/bun` (the plugins' types included), and `arrow-use`
- A rewritten documentation site: every guide updated for 3.0, a [2.x → 3.0 migration guide](https://go4cas.github.io/quiver/guide/migration), an optional Tailwind guide (exposing the `--q-*` tokens through a v4 `@theme`), an API reference for `@go4cas/quiver`, `/vite`, `/bun`, `/client`, the `quiver routes` CLI and `arrow-use`, a page per `arrow-use` composable and per recipe, and an examples page. Repo tests check that every export, CLI flag, recipe, composable and example is documented
- `bun run pack:check` checks the file list of both npm tarballs, and `bun run pack:try` runs the examples and the starter, copied out of the repository, against the packed tarballs; a new `pack` CI job runs both

### Changed

- **Breaking:** `useFetch` moved from the starter's `src/composables/useFetch.js` to `arrow-use`: `import { useFetch } from 'arrow-use'`. Its behaviour is unchanged, except that `data()` now returns the parsed JSON itself rather than a reactive proxy of it, so mutating that object no longer re-renders (call `refetch()`, or copy it into your own `reactive()`)
- **Breaking:** the repository is a Bun workspace. The router, `provide`/`inject`, `useMeta`, `useRoute`, `useRouter` and `createApp` moved from `src/framework/`, `src/state/routerState.js` and `src/composables/useRoute.js`/`useRouter.js` into the package `@go4cas/quiver` (`packages/quiver/`, version 3.0.0, not published yet). The demo app moved to `starter/` and imports them from `@go4cas/quiver`. New projects scaffold with `bunx degit go4cas/quiver/starter my-app` once 3.0.0 is on npm; the 2.x template stays at `go4cas/quiver#v2.1.0`
- **Breaking:** `initRouter({ routes, notFound })` takes a route manifest (pattern → loader) instead of globbing `src/pages/` itself; the starter builds it in `src/routes.js`. `createApp({ target, layouts, defaultLayout, loading, error })` takes the mount element and the layouts and loading/error views instead of importing them from the app. Behaviour is unchanged for the starter
- `routerState` is no longer importable; `Link` and `MenuLayout` read the route through `useRoute()`
- Root scripts (`dev`, `build`, `test`, `test:e2e`, `typecheck`, `docs:*`) run across the workspaces with `bun run --filter`; each workspace has its own `jsconfig.json`, and core's has no `vite/client` types
- `ThemeSelector`'s `THEMES` entries are `{ id, label, swatch, swatchDark? }` (hex colours) instead of Tailwind `bg-[…]` class strings
- `bun run test:e2e` runs only the e2e project; `bun run test:visual` runs the screenshot projects
- **Breaking:** the starter's reusable pieces moved into recipe copies under `starter/src/quiver/`: `components/{Link,ToastContainer,ThemeSelector,ThemeToggle,LoadingCard,ErrorCard}.js`, `composables/{useForm,useToast}.js`, `state/{toastState,uiState}.js`, `utils/hmrState.js`, `styles/` and the two layouts. Imports change accordingly (for example `useToast` and `toastState` now come from `src/quiver/toasts/toasts.js`, `useForm` from `src/quiver/useForm/useForm.js`); `LoadingCard`/`ErrorCard` are `LoadingView`/`ErrorView`; the screenshots are unchanged
- **Breaking:** `uiState` is replaced by the theme switcher's `themeState` (`theme()`, `mode()`, `setTheme()`, `setMode()`, `toggleMode()`), built on one shared `useStorage` per key and `useMediaQuery`. The stored `ui-theme`/`ui-mode` values are read as before; the mode now follows the system setting until the user picks one, and nothing is written to storage until then
- Toasts leave when their exit animation ends (`el.getAnimations()`), not after a fixed 200 ms, so they also go at once with reduced motion or without the CSS. `toastState.dismiss()` returns a promise that resolves once the toast is removed
- The `/add-*` commands moved from `.claude/commands/` into the plugin; in this repository `.claude/settings.json` offers the plugin instead
- **Breaking:** `createApp()` mounts straight into `target` with no wrapper `<div>` and replaces the target's existing children. Core's bare loading/error views have no classes. An unknown layout renders the page bare with a warning instead of falling back to `defaultLayout`; a page without `meta.layout` still gets `defaultLayout`
- **Breaking:** startup mistakes throw: `createApp()` before `await initRouter()`, a second `initRouter()`/`createApp()` before `destroy()`, a missing `target`, a current URL outside the base, `go()` before `initRouter()`
- `go()` and guard redirect strings keep their query and hash (2.x dropped them)
- `Link` is a plain anchor (`href` via `url()`) without a click handler, so Cmd/Ctrl/middle-click open a new tab
- Form POST and download navigations are left to the browser instead of being intercepted
- A guard that cancels a navigation now puts back the previous URL with its query and hash, and no longer reloads the page
- A guard redirect to the path already being navigated to proceeds in-app as it does on the first load, so a guard like `() => '/login'` no longer hits the redirect cap on `/login`
- **Breaking:** the starter's `src/routes.js` is gone; `main.js` imports the manifest from `quiver:routes`, served by the `quiver()` plugin in `vite.config.js`, and `@go4cas/quiver/client` in `jsconfig.json` types it
- Route discovery errors that 2.x ignored now fail the scan with a `[quiver]` message naming the files: a `not-found.js` below the pages root (2.x dropped it silently), two files for one route (`users.js` + `users/index.js`), two that differ only in the param name, or an invalid param name
- A script reload (`location.reload()`, including Vite's dev-server full reload) now loads a new document; 2.x and earlier 3.0 work intercepted it as an in-app navigation, so Vite's reload did nothing. The error view's `retry()` still re-runs the route in place
- `quiver routes` refuses an `--out` `.js` file inside `--dir` (exit code 2), which the scan would otherwise pick up as a page of its own manifest; a name starting with `_` there is fine. Under `--watch`, the watcher starts before the first write, so a page added during startup is not missed
- The docs navbar shows the version of `@go4cas/quiver` (it read the root `package.json`, which has none since the workspace split)

### Fixed

- Retro body text now uses VT323 and brutalist body text Space Grotesk; a later `:root` rule overrode both in 2.1
- Per-theme panel and float shadows now apply in mono, glass, retro and brutalist; 2.1's compiled shadow utilities always used the default shadow
- Brand buttons are readable in mono dark (contrast 1.04 → 18.97), retro dark (1.51 → 13.29) and brutalist (1.53 → 13.71)
- The brutalist sidebar border sits only on the edge facing the content, not on all four sides
- After a non-dismissible toast had gone, later toasts no longer rendered, because of an Arrow 1.0.6 slot bug; the toast's dismiss slot now always renders a template

## [2.1.0] - 2026-10-01

### Added

- Status colour tokens: `success`, `error`, `warning`, `info`, each with a `-tint` variant, defined for light and dark mode in `src/style.css`

### Changed

- Toasts, alerts, form errors, status badges and the demo pages use the status tokens instead of hard-coded Tailwind palette classes, so they now follow the active theme. The decorative concept badges on the demo pages use `brand-tint`
- Docs no longer recommend palette utilities for status colour

## [2.0.1] - 2026-09-30

### Changed

- The npm fallback now needs Node.js 22.12+ (was 20.19+), because Vitest 5 dropped Node 20. Node 20 reached end-of-life in April 2026. Bun users are unaffected
- Vitest 4 → 5 (dev dependency)

## [2.0.0] - 2026-09-29

A smaller API and a Bun toolchain. Every removal below is breaking; each has a one-step replacement.

### Migrating from 1.x

| 1.x | 2.0 |
|---|---|
| `createStore((reactive) => reactive({ items: [] }))` | `reactive({ items: [] })` from `@arrow-js/core` |
| `toastState.configure({ duration: 6000 })` | Pass `{ duration: 6000 }` per toast (`useToast().success('Saved', { duration: 6000 })`), or edit the default in `toastState.add()` |
| Toast `position` option | Toasts render bottom-right; change the classes in `ToastContainer.js` to move them |
| `await createApp({ root: '#app', plugins: [p] })` | `p.install()` then `createApp()` |
| `getRouteRecords()` | No replacement (it had no callers) |
| `theme-retro:` / `theme-mono:` classes | Register the variant in `src/style.css`, like `theme-glass:` |
| `useFetch(url, { delay: 1500 })` | `useFetch(url)` |
| `npm install && npm run dev` | `bun install && bun run dev` (npm still works on Node.js 20.19+, without a lockfile) |

### Changed

- **Breaking (toolchain):** Bun 1.4+ is the supported package manager and runtime. `bun.lock` replaces `package-lock.json`; `bunfig.toml` runs scripts and tools on Bun; CI, the docs deploy and Playwright's dev server use Bun; Dependabot tracks the `bun` ecosystem. Scripts stay plain, so `npm install && npm run dev` still works on Node.js 20.19+ (without a lockfile) — this is how the StackBlitz button runs
- `bun.lock` is pinned to `"lockfileVersion": 1`, the newest format Dependabot's Bun updater can read (see the note in `.github/dependabot.yml`)

### Removed

- **Breaking:** `createStore()` — state modules are plain `reactive({...})` objects from `@arrow-js/core`, like `routerState` and `uiState` already were
- **Breaking:** `toastState.configure()`, `toastState.config` and toast positions — toasts render bottom-right; `duration` and `dismissible` remain per-call options (via `useToast()` or `toastState.add()`), and their defaults are edited in `toastState.add()`
- **Breaking:** `createApp()` options `root` and `plugins` — it always mounts `#app`; run setup code before calling it. `createApp()` is now synchronous
- **Breaking:** `getRouteRecords()` from `src/framework/router.js` — it had no callers
- **Breaking:** the unused `theme-retro:` and `theme-mono:` Tailwind variants — the themes remain; register a variant in `src/style.css` when a component needs one
- **Breaking:** the `useFetch` `delay` option — data is exposed as soon as it arrives; use DevTools network throttling to inspect loading states

### Fixed

- The sidebar footer no longer shows a hard-coded, stale `v1.0`

## [1.1.1] - 2026-09-29

### Changed

- Internal simplifications with no behaviour change: `resolveRoute` state writes, redundant root-path special cases in `scoreRoute`/`matchPath`, `hmrState`, the default Vite port setting, a no-op `nextTick()` in the Team page, and a redundant `forcedError` flag in the Posts demo
- Dev dependency lockfile bumps (Vitest 4.1.11, PostCSS 8.5.28, undici 7.30.0) clear all open dev-only Dependabot alerts

### Removed

- `@arrow-js/framework` dependency — `createApp()` mounts the root template with `@arrow-js/core` directly (also drops its nested `jsdom`/`ws` install tree)
- Undocumented `page.layout` fallback — a page's layout comes from `meta.layout` only
- Duplicate `docs/guide/contributing.md`; the docs sidebar links to `CONTRIBUTING.md`
- Separate API reference section (`docs/api/`) — its reference tables are folded into the matching guide pages, so each topic is documented once
- `.github/copilot-instructions.md` — `AGENTS.md` is the single source for every AI tool, Copilot included
- Accidentally committed `.claude/worktrees/` gitlink (now ignored)

### Fixed

- A malformed percent-escape in a URL (e.g. `/users/%zz`) now matches the route with the raw segment instead of rendering the error page
- A toast's auto-dismiss timer is cancelled on manual dismiss, so a stale timer can no longer fire against a removed toast
- A throwing `onSubmit` is caught and surfaced as `form.message` instead of becoming an unhandled promise rejection
- The toast demo page's position `<select>` now follows the template's own reactive-slot and `.key()` rules

## [1.1.0] - 2026-07-05

### Added

- The user detail page demonstrates a reactive document title via `useMeta` (`src/pages/users/[id].js`)

### Removed

- `src/components/index.js` barrel file — import components directly from their source files

### Fixed

- Reactive `useMeta` watchers are now cleared by the router on every navigation, so a reactive title can no longer leak onto the next page

- Rapid navigation can no longer render a stale page: `resolveRoute` now ignores writes from superseded navigations
- A guard cancelling a navigation no longer remounts the current page (and can no longer cause a navigate loop)
- `go()` no longer leaks unhandled `AbortError` rejections when a navigation is preempted or cancelled
- `useForm` ignores repeat submits while an async `validate` is still pending
- Inactive nav links no longer render `aria-current="undefined"` (announced as current by screen readers); the attribute is now omitted entirely

### Changed

- `npm test` now runs the unit suite once; use `npm run test:watch` for watch mode
- CI workflow token is scoped to `contents: read`
- Docs: guard initial-load behaviour, `useFetch` `reset()`/`delay`, and async `validate` are now documented; routing guide notes that client-side guards are UX, not authorization
- Dev dependencies bumped (Vite 8.1.3, Vitest 4.1.9, Playwright 1.61.1, Tailwind 4.3.2) and GitHub Actions updated (checkout v7, setup-node v6, Pages actions) via Dependabot

## [1.0.0] - 2026-07-05

First tagged release.

### Added

- File-based routing built on the Navigation API, with dynamic segments, specificity-aware matching, and `beforeEach` navigation guards
- Layout system with `BasicLayout` and `MenuLayout`
- Reactive global state via `createStore()`, with built-in `userState`, `uiState`, `toastState`, and `routerState` modules
- Composables: `useRoute`, `useRouter`, `useForm`, `useFetch`, `useToast`
- `provide`/`inject` dependency injection and `useMeta` for document metadata
- Four visual themes (Monochrome, Liquid Glass, Retro / Y2K, Neo Brutalism) with dark/light mode
- Vitest unit tests, Playwright end-to-end tests, and a CI workflow that runs both
- AI tooling: `CLAUDE.md`, `AGENTS.md`, Copilot instructions, and Claude Code slash commands
- VitePress documentation site with developer guides and API reference

### Fixed

- Navigation guards now run on the initial page load, so deep links can no longer bypass them
- `useFetch` no longer lets a superseded request clear the loading state of a newer one; caller-supplied abort signals are honoured; `reset()` aborts in-flight requests
- `useForm` awaits async `validate()` functions instead of silently passing validation
- Blocked `localStorage` (embedded iframes, strict privacy modes) no longer crashes the app at startup

[Unreleased]: https://github.com/go4cas/quiver/compare/v3.3.0...HEAD
[3.3.0]: https://github.com/go4cas/quiver/releases/tag/v3.3.0
[3.2.1]: https://github.com/go4cas/quiver/releases/tag/v3.2.1
[3.2.0]: https://github.com/go4cas/quiver/releases/tag/v3.2.0
[3.1.0]: https://github.com/go4cas/quiver/releases/tag/v3.1.0
[3.0.3]: https://github.com/go4cas/quiver/releases/tag/v3.0.3
[3.0.2]: https://github.com/go4cas/quiver/releases/tag/v3.0.2
[3.0.1]: https://github.com/go4cas/quiver/releases/tag/v3.0.1
[3.0.0]: https://github.com/go4cas/quiver/releases/tag/v3.0.0
[2.1.0]: https://github.com/go4cas/quiver/releases/tag/v2.1.0
[2.0.1]: https://github.com/go4cas/quiver/releases/tag/v2.0.1
[2.0.0]: https://github.com/go4cas/quiver/releases/tag/v2.0.0
[1.1.1]: https://github.com/go4cas/quiver/releases/tag/v1.1.1
[1.1.0]: https://github.com/go4cas/quiver/releases/tag/v1.1.0
[1.0.0]: https://github.com/go4cas/quiver/releases/tag/v1.0.0
