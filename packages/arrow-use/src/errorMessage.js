// Not a composable: the one helper useFetch and useAsyncState share, so both
// turn whatever was thrown into the same error() string. index.js doesn't
// export it.

/**
 * A readable message for anything a task, a request, `res.json()` or a
 * `transform` threw.
 * @param {unknown} err
 * @param {string} fallback  the message for `null`, `undefined`, `''` or an object without a message
 * @returns {string}
 */
export function errorMessage(err, fallback) {
  if (typeof err === 'string') return err || fallback
  const message = err !== null && typeof err === 'object' ? /** @type {{ message?: unknown }} */ (err).message : undefined
  if (typeof message === 'string' && message) return message
  if (err === null || err === undefined || typeof err === 'object') return fallback
  return String(err)
}
