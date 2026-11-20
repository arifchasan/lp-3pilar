'use strict';

/**
 * Allows only same-site absolute paths, preventing open-redirect abuse via
 * `next`/`redirectTo` parameters.
 */
function safeRedirect(value, fallback = null) {
  if (typeof value !== 'string') return fallback;
  const candidate = value.trim();
  if (!candidate.startsWith('/')) return fallback;
  if (candidate.startsWith('//') || candidate.startsWith('/\\')) return fallback;
  if (candidate.includes('\n') || candidate.includes('\r')) return fallback;
  return candidate;
}

/** Builds a query string, skipping empty values. */
function buildQuery(params = {}) {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value === undefined || value === null || value === '') continue;
    search.set(key, String(value));
  }
  const query = search.toString();
  return query ? `?${query}` : '';
}

module.exports = { safeRedirect, buildQuery };
