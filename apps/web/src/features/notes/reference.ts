import { ApiError } from './api.ts';

/** Added to an error message, so a failed request can be found in the server's logs. */
export function referenceOf(error: Error): string {
  return error instanceof ApiError && error.correlationId
    ? ` Reference: ${error.correlationId}`
    : '';
}
