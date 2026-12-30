const { logAppEvent, inferActionAndResource } = require('../services/app-logger');
const { captureException } = require('../services/sentry');
const { wantsHtml, sendErrorPage } = require('../errors/error-pages');

function notFound(req, res) {
  if (wantsHtml(req))
    return sendErrorPage(res, 404, 'Endpoint yang Anda cari tidak tersedia atau alamat URL tidak valid.');
  res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Endpoint tidak ditemukan.' } });
}

// Maps upload/parse errors to HTTP status codes.
function resolveErrorStatus(error) {
  if (error.code === 'LIMIT_FILE_SIZE' || error.type === 'entity.too.large') return 413;
  if (error instanceof SyntaxError && error.status === 400) return 400;
  return Number.isInteger(error.status) ? error.status : 500;
}

// Resolves a safe user-facing error message without leaking internal 5xx details.
function resolveErrorMessage(error, status) {
  if (error.code === 'LIMIT_FILE_SIZE') return 'Ukuran file melebihi batas upload.';
  if (status === 413) return 'Ukuran request melebihi batas.';
  if (status === 400) {
    const isParseError = error instanceof SyntaxError || error.type === 'entity.parse.failed';
    return isParseError || !error.message ? 'Format JSON/request tidak valid.' : error.message;
  }
  return status >= 500 ? 'Terjadi kesalahan pada server.' : error.message;
}

function logRequestError(error, req, status) {
  const { action, resource, cleanPath } = inferActionAndResource(req?.method || 'GET', req?.originalUrl || '/');
  const user = req?.user?.sub || req?.user?.npk || req?.user?.id;
  if (status >= 500) {
    logAppEvent({
      level: 'ERROR',
      action,
      resource,
      message: `${req?.method || 'REQ'} ${cleanPath} failed: ${error.message || 'Internal error'}`,
      requestId: req?.requestId,
      user,
      error,
    });
    captureException(error, { action, resource, method: req?.method, path: req?.originalUrl });
    return;
  }
  if (status === 400 || status === 413 || status === 422) {
    logAppEvent({
      level: 'WARNING',
      action: 'VALIDATION',
      resource,
      message: `${req?.method || 'REQ'} ${cleanPath} (${status}): ${error.message || 'Validation error'}`,
      requestId: req?.requestId,
      user,
    });
  }
}

// Central error handler: maps known upload/parse errors to HTTP status codes, logs warnings/errors,
// and hides internal stack/message details from 5xx responses.
function errorHandler(error, req, res, _next) {
  const status = resolveErrorStatus(error);
  logRequestError(error, req, status);
  const message = resolveErrorMessage(error, status);
  if (wantsHtml(req)) return sendErrorPage(res, status, message);
  res.status(status).json({
    error: { code: status >= 500 ? 'INTERNAL_ERROR' : 'REQUEST_ERROR', message },
  });
}

module.exports = { notFound, errorHandler };
