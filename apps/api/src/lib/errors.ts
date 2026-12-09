import type { ErrorBody, ErrorCode } from '@hs-ssom/shared';
import type { Context } from 'hono';
import { HTTPException } from 'hono/http-exception';
import { z } from 'zod';
import type { AppEnv } from './app.ts';

type ErrorStatus = 400 | 403 | 404 | 409 | 410 | 413 | 415 | 429 | 500 | 503;

/** An expected failure. Its message is sent to the client, so it must hold no private data. */
export class AppError extends Error {
  override name = 'AppError';
  readonly status: ErrorStatus;
  readonly code: ErrorCode;

  constructor(status: ErrorStatus, code: ErrorCode, publicMessage: string) {
    super(publicMessage);
    this.status = status;
    this.code = code;
  }
}

/** Same body API Gateway uses; the web app relies only on the status code. */
export function unauthorized(c: Context<AppEnv>) {
  return c.json({ message: 'Unauthorized' }, 401);
}

function errorResponse(c: Context<AppEnv>, status: ErrorStatus, code: ErrorCode, message: string) {
  const body: ErrorBody = { error: { code, message }, correlationId: c.get('correlationId') };
  return c.json(body, status);
}

const HTTP_ERRORS: Partial<Record<number, [ErrorStatus, ErrorCode, string]>> = {
  400: [400, 'invalid_request', 'The request is not valid.'],
  413: [413, 'payload_too_large', 'The request is too large.'],
  415: [415, 'unsupported_media_type', 'Send the request as JSON.'],
};

export function handleError(error: Error, c: Context<AppEnv>) {
  if (error instanceof AppError) {
    return errorResponse(c, error.status, error.code, error.message);
  }
  if (error instanceof z.ZodError) {
    return errorResponse(c, 400, 'invalid_request', 'The request is not valid.');
  }
  if (error instanceof HTTPException) {
    if (error.status === 401) return unauthorized(c);
    const known = HTTP_ERRORS[error.status];
    if (known) return errorResponse(c, ...known);
  }
  // Anything else is a bug or an outage. The client learns nothing about it.
  c.get('logger').error('request.error', { error });
  return errorResponse(c, 500, 'internal_error', 'Something went wrong. Please try again.');
}
