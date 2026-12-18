// `bun run docs:demo` (N254): builds the starter into the docs site, at
// <docs base>demo/, so the published docs carry a live demo of it. Run it after
// `bun run docs:build`; the docs workflow deploys both together.
//
// GitHub Pages has no fallback to index.html, so a reload on /quiver/demo/posts
// would get the docs' 404. Each static page route therefore gets a copy of
// index.html in its own folder (users/index.html, posts/index.html, …). Dynamic
// routes such as /users/:id have no copy: the demo's user ids are made fresh
// on every load, so such a link can't outlive a reload anyway.
import { spawnSync } from 'node:child_process'
import { copyFileSync, existsSync, mkdirSync, readdirSync } from 'node:fs'
import { join, relative, sep } from 'node:path'

const ROOT = join(import.meta.dirname, '..')
const STARTER = join(ROOT, 'starter')
const DIST = join(ROOT, 'docs/.vitepress/dist')
const OUT = join(DIST, 'demo')
const BASE = process.env.QUIVER_DEMO_BASE ?? '/quiver/demo/'

if (!existsSync(join(DIST, 'index.html'))) {
  console.error('[demo] docs/.vitepress/dist is missing: run `bun run docs:build` first.')
  process.exit(1)
}

const build = spawnSync('bun', ['x', 'vite', 'build', '--outDir', OUT, '--emptyOutDir'], {
  cwd: STARTER,
  env: { ...process.env, QUIVER_BASE: BASE },
  stdio: 'inherit',
})
if (build.status !== 0) process.exit(build.status ?? 1)

for (const route of staticRoutes(join(STARTER, 'src/pages'))) {
  if (route === '') continue
  mkdirSync(join(OUT, route), { recursive: true })
  copyFileSync(join(OUT, 'index.html'), join(OUT, route, 'index.html'))
}
console.log(`[demo] starter built into docs/.vitepress/dist/demo/ for ${BASE}`)

/**
 * The starter's page routes without parameters, as folder paths ('' is the root).
 * Mirrors the scanner's rules for what is a route: `_`/`.` names are skipped,
 * `index.js` is its folder, `not-found.js` is no route.
 * @param {string} dir
 * @returns {string[]}
 */
function staticRoutes(dir) {
  /** @type {string[]} */
  const routes = []
  /** @param {string} folder */
  const walk = (folder) => {
    for (const entry of readdirSync(folder, { withFileTypes: true })) {
      if (/^[_.]/.test(entry.name) || entry.name.includes('[')) continue
      const path = join(folder, entry.name)
      if (entry.isDirectory()) walk(path)
      else if (entry.name.endsWith('.js') && entry.name !== 'not-found.js') {
        const rel = relative(dir, path).split(sep).join('/').replace(/\.js$/, '')
        routes.push(rel === 'index' ? '' : rel.replace(/\/index$/, ''))
      }
    }
  }
  walk(dir)
  return routes
}
