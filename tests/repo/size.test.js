// Core's size (N250, the December 2026 review): the docs say "about 6.4 KB
// gzipped" (why-quiver, the home page, README). This keeps that true. It builds
// the browser entry the way the review measured it: Bun, minified, Arrow external,
// no app code or recipes. Raise the budget only on purpose, and update the docs.
import { describe, it, expect } from 'vitest'
import { spawnSync } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { gzipSync } from 'node:zlib'

const ROOT = join(import.meta.dirname, '..', '..')
const BUDGET = 8 * 1024

describe('core size budget', () => {
  it(`packages/quiver/src/index.js stays under ${BUDGET} bytes gzipped`, () => {
    const dir = mkdtempSync(join(tmpdir(), 'quiver-size-'))
    try {
      const out = join(dir, 'quiver.js')
      const run = spawnSync('bun', ['build', 'packages/quiver/src/index.js', '--external', '@arrow-js/core', '--minify', '--outfile', out], { cwd: ROOT, encoding: 'utf8' })
      expect(run.status, run.stderr).toBe(0)
      const size = gzipSync(readFileSync(out), { level: 9 }).length
      expect(size).toBeLessThan(BUDGET)
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })
})
