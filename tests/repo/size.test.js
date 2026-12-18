// Core's size (N251, N254): the docs say "about N KB gzipped" (why-quiver, the
// home page, README). This keeps that true. It builds the browser entry the way
// the December 2026 review measured it: Bun, minified, Arrow external, no app
// code or recipes. Raise the budget only on purpose; when the size moves, the
// docs' number must move with it (within half a KB).
import { describe, it, expect, beforeAll } from 'vitest'
import { spawnSync } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { gzipSync } from 'node:zlib'

const ROOT = join(import.meta.dirname, '..', '..')
const BUDGET = 8 * 1024
const CLAIMS = ['README.md', 'docs/index.md', 'docs/guide/why-quiver.md']

/** @type {number} gzipped bytes of the built entry */
let size = 0

beforeAll(() => {
  const dir = mkdtempSync(join(tmpdir(), 'quiver-size-'))
  try {
    const out = join(dir, 'quiver.js')
    const run = spawnSync('bun', ['build', 'packages/quiver/src/index.js', '--external', '@arrow-js/core', '--minify', '--outfile', out], { cwd: ROOT, encoding: 'utf8' })
    if (run.status !== 0) throw new Error(run.stderr)
    size = gzipSync(readFileSync(out), { level: 9 }).length
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

describe('core size', () => {
  it(`packages/quiver/src/index.js stays under ${BUDGET} bytes gzipped`, () => {
    expect(size).toBeGreaterThan(0)
    expect(size).toBeLessThan(BUDGET)
  })

  it.each(CLAIMS)('%s gives the size within half a KB', (file) => {
    const match = readFileSync(join(ROOT, file), 'utf8').match(/about (\d+(?:\.\d+)?) KB gzipped/)
    expect(match, `${file} should say "about N KB gzipped"`).not.toBeNull()
    const claimed = Number(/** @type {RegExpMatchArray} */ (match)[1]) * 1024
    expect(Math.abs(claimed - size), `${file} says ${match?.[1]} KB; the build is ${(size / 1024).toFixed(1)} KB`).toBeLessThanOrEqual(512)
  })
})
