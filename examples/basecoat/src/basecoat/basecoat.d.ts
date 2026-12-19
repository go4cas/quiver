// Basecoat's JavaScript has no types. index.js imports it through the 'basecoat.js'
// alias (vite.config.js), which TypeScript can't resolve, so this stands in.
declare module 'basecoat.js'
interface Window { basecoat?: any }
