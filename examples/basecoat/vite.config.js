import { createRequire } from 'node:module'
import { dirname, join } from 'node:path'
import { defineConfig } from 'vite'
import quiver from '@go4cas/quiver/vite'

// Basecoat by alias: its prebuilt stylesheets aren't in its package exports, and its
// JavaScript has no types, so the alias also keeps it out of the typecheck
// (src/basecoat/basecoat.d.ts). Another style pack: change `mira` here.
const basecoat = dirname(createRequire(import.meta.url).resolve('basecoat-css/package.json'))

// QUIVER_BASE serves the app under a sub-path: QUIVER_BASE=/sub/app/ bun run dev
export default defineConfig({
  base: process.env.QUIVER_BASE ?? '/',
  resolve: {
    alias: {
      'basecoat.css': join(basecoat, 'dist/basecoat-mira.cdn.min.css'),
      'basecoat.js': join(basecoat, 'dist/js/all.js'),
    },
  },
  plugins: [quiver()],
})
