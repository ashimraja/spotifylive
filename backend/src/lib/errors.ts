import type { ErrorRequestHandler, RequestHandler } from 'express';
import type { ApiErrorBody, ApiErrorCode } from '../../shared/api.js';

export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: ApiErrorCode,
    message: string,
    readonly retryAt?: Date,
  ) {
    super(message);
  }
}

export const notFoundHandler: RequestHandler = (_req, _res, next) => {
  next(new ApiError(404, 'not_found', 'There is nothing at this address.'));
};

export const errorHandler: ErrorRequestHandler = (err, _req, res, _next) => {
  const known =
    err instanceof ApiError
      ? err
      : // Express raises these for malformed URLs such as /tracks/%E0
        err?.status === 400
        ? new ApiError(400, 'bad_request', 'The request could not be read.')
        : new ApiError(500, 'internal_error', 'Something went wrong on the server.');
  if (known.status === 500) console.error(err);

  const body: ApiErrorBody = { error: { code: known.code, message: known.message } };
  if (known.retryAt) {
    body.error.retryAt = known.retryAt.toISOString();
    const seconds = Math.max(1, Math.ceil((known.retryAt.getTime() - Date.now()) / 1000));
    res.set('Retry-After', String(seconds));
  }
  // An error must never be stored by the CDN and served to later requests.
  res.set('Cache-Control', 'no-store').status(known.status).json(body);
};
