const { logAppEvent, inferActionAndResource } = require('../services/app-logger');
const { wantsHtml, sendErrorPage } = require('../errors/error-pages');

function notFound(req, res) {
  if (wantsHtml(req)) return sendErrorPage(res, 404, 'Endpoint yang Anda cari tidak tersedia atau alamat URL tidak valid.');
  res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Endpoint tidak ditemukan.' } });
}

// Central error handler: maps known upload/parse errors to HTTP status codes, logs warnings/errors,
// and hides internal stack/message details from 5xx responses.
function errorHandler(error, req, res, _next) {
  const status = error.code === 'LIMIT_FILE_SIZE' || error.type === 'entity.too.large' ? 413
    : error instanceof SyntaxError && error.status === 400 ? 400
      : (Number.isInteger(error.status) ? error.status : 500);
  const { action, resource, cleanPath } = inferActionAndResource(req?.method || 'GET', req?.originalUrl || '/');
  if (status >= 500) {
    logAppEvent({
      level: 'ERROR',
      action,
      resource,
      message: `${req?.method || 'REQ'} ${cleanPath} failed: ${error.message || 'Internal error'}`,
      requestId: req?.requestId,
      user: req?.user?.sub || req?.user?.npk || req?.user?.id,
      error
    });
  } else if (status === 400 || status === 413 || status === 422) {
    logAppEvent({
      level: 'WARNING',
      action: 'VALIDATION',
      resource,
      message: `${req?.method || 'REQ'} ${cleanPath} (${status}): ${error.message || 'Validation error'}`,
      requestId: req?.requestId,
      user: req?.user?.sub || req?.user?.npk || req?.user?.id
    });
  }
  const isParseError = error instanceof SyntaxError || error.type === 'entity.parse.failed';
  const message = error.code === 'LIMIT_FILE_SIZE'
    ? 'Ukuran file melebihi batas upload.'
    : status === 413
      ? 'Ukuran request melebihi batas.'
      : status === 400
        ? (isParseError || !error.message ? 'Format JSON/request tidak valid.' : error.message)
        : (status >= 500 ? 'Terjadi kesalahan pada server.' : error.message);
  if (wantsHtml(req)) return sendErrorPage(res, status, message);
  res.status(status).json({
    error: { code: status >= 500 ? 'INTERNAL_ERROR' : 'REQUEST_ERROR', message }
  });
}

module.exports = { notFound, errorHandler };
