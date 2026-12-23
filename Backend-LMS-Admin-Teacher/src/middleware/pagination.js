const MAX_PAGE_SIZE = 100;
const MAX_LIMIT = 500;
const MAX_PAGE = 1_000_000;

// Strictly parses a base-10 positive integer query value within [1, max].
function parsePositiveInteger(value, name, max) {
  if (typeof value !== 'string' || !/^\d+$/.test(value)) return { error: `${name} harus berupa bilangan bulat positif.` };
  const number = Number(value);
  if (!Number.isSafeInteger(number) || number < 1 || number > max) return { error: `${name} berada di luar batas yang diizinkan.` };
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

// Slices an in-memory array for the active page, clamping out-of-range page numbers to the last page.
function paginateCollection(req, rows) {
  const safeRows = Array.isArray(rows) ? rows : [];
  if (!req?.pagination?.enabled) return { data: safeRows, pagination: null };
  const total = safeRows.length;
  const totalPages = Math.max(1, Math.ceil(total / req.pagination.limit));
  const page = Math.min(req.pagination.page, totalPages);
  const startIndex = (page - 1) * req.pagination.limit;
  return {
    data: safeRows.slice(startIndex, startIndex + req.pagination.limit),
    pagination: {
      page,
      limit: req.pagination.limit,
      total,
      totalPages,
      from: total ? startIndex + 1 : 0,
      to: total ? Math.min(startIndex + req.pagination.limit, total) : 0,
      previousPage: page > 1 ? page - 1 : null,
      nextPage: page < totalPages ? page + 1 : null
    }
  };
}

module.exports = { paginationMiddleware, paginateCollection, MAX_PAGE_SIZE };
