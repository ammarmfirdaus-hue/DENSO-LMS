const MAX_PAGE_SIZE = 100;
const MAX_LIMIT = 500;
const MAX_PAGE = 1_000_000;

// Strictly parses a base-10 positive integer query value within [1, max].
function parsePositiveInteger(value, name, max) {
  if (typeof value !== 'string' || !/^\d+$/.test(value))
    return { error: `${name} harus berupa bilangan bulat positif.` };
  const number = Number(value);
  if (!Number.isSafeInteger(number) || number < 1 || number > max)
    return { error: `${name} berada di luar batas yang diizinkan.` };
  return { value: number };
}

// Opt-in pagination parser; leaves req.pagination.enabled=false when neither page nor limit is provided.
function paginationMiddleware(req, res, next) {
  const hasPage = Object.hasOwn(req.query, 'page');
  const hasLimit = Object.hasOwn(req.query, 'limit');
  if (!hasPage && !hasLimit) {
    req.pagination = { enabled: false, page: 1, limit: MAX_PAGE_SIZE };
    return next();
  }

  const page = hasPage ? parsePositiveInteger(req.query.page, 'page', MAX_PAGE) : { value: 1 };
  const limit = hasLimit ? parsePositiveInteger(req.query.limit, 'limit', MAX_LIMIT) : { value: 10 };
  const error = page.error || limit.error;
  if (error) return res.status(400).json({ error: { code: 'INVALID_PAGINATION', message: error } });
  req.pagination = { enabled: true, page: page.value, limit: limit.value };
  return next();
}

// Builds standard pagination metadata from a SQL total count without loading full result sets into memory.
function buildPaginationMeta(req, totalCount, pageOverride = null) {
  if (!req?.pagination?.enabled) return null;
  const total = Math.max(0, Number(totalCount) || 0);
  const limit = req.pagination.limit;
  const totalPages = Math.max(1, Math.ceil(total / limit));
  const requestedPage = pageOverride ?? req.pagination.page;
  const page = Math.min(Math.max(1, requestedPage), totalPages);
  const startIndex = (page - 1) * limit;
  const returned = Math.max(0, Math.min(limit, total - startIndex));
  return {
    page,
    limit,
    total,
    totalPages,
    from: total ? startIndex + 1 : 0,
    to: total ? startIndex + returned : 0,
    previousPage: page > 1 ? page - 1 : null,
    nextPage: page < totalPages ? page + 1 : null,
    hasMore: page < totalPages,
  };
}

// Slices an in-memory array for the active page, clamping out-of-range page numbers to the last page.
function paginateCollection(req, rows) {
  const safeRows = Array.isArray(rows) ? rows : [];
  if (!req?.pagination?.enabled) return { data: safeRows, pagination: null };
  const pagination = buildPaginationMeta(req, safeRows.length);
  const startIndex = (pagination.page - 1) * pagination.limit;
  return {
    data: safeRows.slice(startIndex, startIndex + pagination.limit),
    pagination,
  };
}

module.exports = { paginationMiddleware, paginateCollection, buildPaginationMeta, MAX_PAGE_SIZE };
