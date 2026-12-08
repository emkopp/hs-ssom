// Reads a JSON request body, refusing other media types, large bodies, and bad text.
import type { Context } from 'hono';
import type { AppEnv } from './app.ts';
import { AppError } from './errors.ts';

export async function readJson(c: Context<AppEnv>, maxBytes: number): Promise<unknown> {
  const mediaType = c.req.header('content-type')?.split(';')[0]?.trim().toLowerCase();
  if (mediaType !== 'application/json') {
    throw new AppError(415, 'unsupported_media_type', 'Send the request as JSON.');
  }
  // Measured on the bytes received, not on a length the client claims.
  const bytes = await c.req.arrayBuffer();
  if (bytes.byteLength > maxBytes) {
    throw new AppError(413, 'payload_too_large', 'The request is too large.');
  }
  try {
    // "fatal" refuses bytes that are not UTF-8, instead of quietly replacing them.
    return JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes)) as unknown;
  } catch {
    throw new AppError(400, 'invalid_request', 'The request is not valid.');
  }
}
