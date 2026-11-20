'use strict';

const DEFAULT_PER_PAGE = 10;
const ALLOWED_PER_PAGE = [5, 10, 25, 50];

/**
 * Normalises page/per_page query parameters. Invalid values fall back to
 * safe defaults instead of erroring, so pagination links never break a page.
 */
function parsePagination(query = {}, { defaultPerPage = DEFAULT_PER_PAGE } = {}) {
  const rawPage = Number.parseInt(query.page, 10);
  const page = Number.isInteger(rawPage) && rawPage > 0 ? rawPage : 1;

  const rawPerPage = Number.parseInt(query.per_page, 10);
  const perPage = ALLOWED_PER_PAGE.includes(rawPerPage) ? rawPerPage : defaultPerPage;

  return { page, perPage, offset: (page - 1) * perPage };
}

function buildPagination({ page, perPage, total }) {
  const totalPages = Math.max(1, Math.ceil(total / perPage));
  const current = Math.min(page, totalPages);
  const windowSize = 2;
  const start = Math.max(1, current - windowSize);
  const end = Math.min(totalPages, current + windowSize);

  const pages = [];
  for (let index = start; index <= end; index += 1) {
    pages.push(index);
  }

  return {
    page: current,
    perPage,
    total,
    totalPages,
    hasPrev: current > 1,
    hasNext: current < totalPages,
    prevPage: Math.max(1, current - 1),
    nextPage: Math.min(totalPages, current + 1),
    pages,
    from: total === 0 ? 0 : (current - 1) * perPage + 1,
    to: Math.min(total, current * perPage),
  };
}

module.exports = { parsePagination, buildPagination, DEFAULT_PER_PAGE, ALLOWED_PER_PAGE };
