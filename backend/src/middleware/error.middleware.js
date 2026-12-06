import { env } from '../config/env.js';
import { AppError } from '../utils/AppError.js';

/**
 * @type {import('express').ErrorRequestHandler}
 * Converts every failure to the shared API envelope without exposing unknown failures.
 */
export function errorHandler(error, _req, res, _next) {
  // Once SSE headers have been sent, JSON would throw ERR_HTTP_HEADERS_SENT
  // and destroy the socket. Finish with a safe event the client can display.
  if (res.headersSent) {
    if (!res.writableEnded && !res.destroyed && String(res.getHeader('Content-Type')).includes('text/event-stream')) {
      console.error('Chat stream interrupted:', error.name);
      res.end(`data: ${JSON.stringify({ error: 'The reply was interrupted. Reload this chat to check saved messages.' })}\n\n`);
      return;
    }
    return _next(error);
  }
  let status = 500;
  let message = 'Internal server error';
  let errors = [];
  if (error instanceof AppError) {
    status = error.statusCode;
    message = error.message;
    errors = error.errors;
  } else if (error.code === 11000) {
    status = 409;
    if (error.keyPattern?.normalizedName) {
      message = 'A project with this name already exists';
      errors = [{ field: 'name', message }];
    } else {
      message = 'An account with this email already exists';
      errors = [{ field: 'email', message }];
    }
  } else if (error.name === 'CastError') {
    status = 400;
    message = 'Invalid value';
    errors = [{ field: error.path, message }];
  } else if (['JsonWebTokenError', 'TokenExpiredError', 'NotBeforeError'].includes(error.name)) {
    status = 401;
    message = 'Invalid or expired token';
  } else if (error.type === 'entity.parse.failed') {
    status = 400;
    message = 'Invalid JSON body';
  } else if (error.type === 'entity.too.large') {
    status = 413;
    message = 'Request body is too large';
  } else {
    console.error('Unhandled request error:', error);
  }
  /** @type {import('../types/api.js').ApiError} */
  const body = { success: false, message, errors };
  if (env.nodeEnv !== 'production') body.stack = error.stack;
  res.status(status).json(body);
}
