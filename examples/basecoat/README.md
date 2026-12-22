# Quiver · Basecoat example

[Basecoat](https://basecoatui.com) as the component library of a Quiver app. Quiver does the routing and the theme; Basecoat's buttons, cards, tabs, selects, dialogs and toasts follow Quiver's five themes, in light and dark. Built with Vite, no CSS framework to set up.

```sh
bun install
bun run dev                          # dev server at /
QUIVER_BASE=/sub/app/ bun run dev    # the same app under /sub/app/
bun run build && bun run preview     # production build
bun run test:e2e                     # dev server at /, production build under /sub/app/
```

## How it fits together

| File | What it does |
|---|---|
| `vite.config.js` | Aliases `basecoat.css` (the prebuilt Mira style, which the package doesn't export) and `basecoat.js` (which has no types) |
| `src/style.css` | One cascade layer order: Quiver's layers sit between Basecoat's reset and its components |
| `src/basecoat/bridge.css` | Sets Basecoat's colour, radius and font variables from Quiver's `--q-*` tokens |
| `src/basecoat/index.js` | Loads Basecoat's JavaScript, keeps its `.dark` class in step with `data-mode`, and exports `toast()` |
| `src/styles/tokens.css`, `src/components/ThemeSwitcher.*` | Quiver's theme and theme-switcher recipes, unchanged |

The AI page is a chat built from Basecoat's own message, bubble, trace, item and input-group components, with Arrow state holding the conversation. Its replies are scripted; replace `ask()` in `src/pages/ai.js` with a call to your own server. The markup is adapted from Basecoat's [AI guides](https://basecoatui.com/ai-elements/chat/), which are based on [shadcn/ui](https://ui.shadcn.com) (MIT, © 2023 shadcn).

Three add-ons show how to extend Basecoat from your own app, on the Add-ons page:

- `status.css`: seven status categories (`data-status="success"`, `error`, `warning`, `active`, `waiting`, `disabled`, `not-started`) for badges, progress bars and timelines
- `timeline.css`: a timeline, with `data-variant="card"`, `"alternate"` and `data-orientation="horizontal"`
- `stepper.css` and `stepper.js`: a stepper, registered with `window.basecoat.register()` like Basecoat's own components

## Things to know

- **Basecoat owns some attributes.** Its JavaScript changes `aria-selected`, `aria-expanded`, `hidden` and `tabindex` on its components. Write them as plain text in a template, never as a reactive `() =>` slot, or Arrow and Basecoat overwrite each other.
- **One of each.** Basecoat brings a reset and toasts, so the theme recipe's `base.css` and the toasts recipe aren't here. The theme's optional `effects.css` and its fonts are left out too: add them with `/add-theme`.
- **Class names.** Basecoat styles plain names such as `card`, `badge`, `btn`, `alert`, `field` and `skeleton`. Adding it to the starter means renaming the starter's own classes of those names.
- **Size.** The CSS is about 38 KB gzipped and Basecoat's JavaScript about 23 KB, whichever components you use.
- **Vite only.** Bun's bundler can't parse Basecoat's prebuilt stylesheet. With `Bun.build`, load that file with a `<link>` instead.
- **Updates.** `basecoat-css` is pinned to an exact version, because the aliases point at files inside the package.
